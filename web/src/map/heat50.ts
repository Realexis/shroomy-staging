// Shroomy Lab: the 50 m heat map (Real, 14 Nov 2026).
// Close up, each 50 m patch has its own number: its 250 m square's score, moved up or down by
// how much shadier or sunnier the patch is than its square. An educated GUESS (config/lab.yaml),
// not from the brief. The map picture is made with the same rule (scripts/lab-heat50.py), so the
// number on the card always matches the colour that was tapped.
import { PMTiles } from "pmtiles";
import { SCORE_STOPS } from "./layers";

export interface Heat50 { weather_run: string; shade_strength: number; }

/** score250: the square's score (0-100). sh50: the patch's shade (0-100).
 *  sh250: the square's shade part (0-100). Rounds half up, like the script. */
export function heat50(score250: number, sh50: number, sh250: number, strength: number): number {
  const v = score250 * (1 + (strength * (sh50 - sh250)) / 100);
  return Math.max(0, Math.min(100, Math.floor(v + 0.5)));
}

// ---------------------------------------------------------------- STAGING: the tapped patch, read from the map itself
// The 50 m map is a picture (heat50.pmtiles, PNG tiles, zoom 11-13). Each patch's colour comes from its number on the
// map's own scale (SCORE_STOPS, rounded like scripts/lab-heat50.py), and every number 0-100 has its own colour. So a tap
// reads the pixel under the finger (zoom 13, about 19 m per pixel) and turns the colour back into the number.
// No separate shade file is needed. WebGL keeps the colours exactly (a 2D canvas can round see-through pixels).
let archive: PMTiles | null = null;
let gl: WebGLRenderingContext | null = null;
const LUT: [number, number, number][] = Array.from({ length: 101 }, (_, v) => {
  let k = 0;
  while (k < SCORE_STOPS.length - 2 && v > SCORE_STOPS[k + 1][0]) k++;
  const [a, ca] = SCORE_STOPS[k], [b, cb] = SCORE_STOPS[k + 1];
  const t = (v - a) / (b - a);
  const ch = (c: string, i: number) => parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16);
  return [0, 1, 2].map((i) => Math.round(ch(ca, i) + (ch(cb, i) - ch(ca, i)) * t)) as [number, number, number];
});

function pixel(bmp: ImageBitmap, x: number, y: number): Uint8Array {
  if (!gl) gl = document.createElement("canvas").getContext("webgl", { premultipliedAlpha: false });
  const out = new Uint8Array(4);
  if (gl) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out);
    gl.deleteFramebuffer(fb); gl.deleteTexture(tex);
    return out;
  }
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext("2d")!; g.drawImage(bmp, 0, 0);
  out.set(g.getImageData(x, y, 1, 1).data);
  return out;
}

/** The 50 m patch's number under this point, from the 50 m map (null = no patch here). */
export async function readPatch(url: string, lng: number, lat: number): Promise<number | null> {
  archive ??= new PMTiles(url);
  const z = 13, n = 2 ** z;
  const fx = ((lng + 180) / 360) * n;
  const fy = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
  const tx = Math.floor(fx), ty = Math.floor(fy);
  const tile = await archive.getZxy(z, tx, ty);
  if (!tile?.data) return null;
  const bmp = await createImageBitmap(new Blob([tile.data], { type: "image/png" }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const px = Math.min(bmp.width - 1, Math.floor((fx - tx) * bmp.width));
  const py = Math.min(bmp.height - 1, Math.floor((fy - ty) * bmp.height));
  const [r, g, b, a] = pixel(bmp, px, py);
  bmp.close();
  if (a === 0) return null;
  let best = -1, bd = Infinity;
  LUT.forEach(([lr, lg, lb], v) => { const d = (r - lr) ** 2 + (g - lg) ** 2 + (b - lb) ** 2; if (d < bd) { bd = d; best = v; } });
  return best;
}
