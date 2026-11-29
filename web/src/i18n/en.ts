// English text of the site. This file is the master copy: el.ts must have the same keys
// (TypeScript checks it). The page text of index.html and about.html stays in those files;
// its Greek version is in html.el.ts.
// Nothing here ever says a mushroom can be eaten.

const MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August",
  "September", "October", "November", "December"];
const s = (n: number) => (n === 1 ? "" : "s");
const AMANITA_SIGNS = "a skirt-like ring on the stem, white gills, and a cup (sac) at the base. The cup can be hidden in the soil: clear the soil to check. These are signs of deadly Amanitas.";
const cap1 = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const NOT_CHECKED = "From public sources, <b>not checked by an expert</b>. Never use it to decide what to eat.";

export interface FieldNotes {
  look: [string, string][];   // [part, what to look for]
  where: string[];
  danger: string[];           // "leave it alone if…" signs
  check: string[];            // things still to confirm (behind the info button)
}
/** Text that comes from the pipeline inside species.json. English uses the file's own text (null). */
export interface SpeciesText { /** The name shown big, when it is not the Latin name (Greek build). */ title?: string; common: string; local: string; trees_text: string; altitude_text: string; season_text: string; notes: string[]; }

export const en = {
  locale: "en-GB",
  monthLetter: ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"],
  monthShort: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  monthLong: MONTH_LONG,
  /** "in November" */
  inMonth: (m: number) => `in ${MONTH_LONG[m - 1]}`,
  /** A number with a fixed count of decimals. */
  num: (v: number, digits = 1) => v.toFixed(digits),

  /** The button that opens the other language (written in THAT language, so its readers find it). */
  lang: { otherCode: "el", otherName: "Ελληνικά", otherShort: "ΕΛ", otherLabel: "Ελληνικά: η σελίδα στα ελληνικά",
    otherTip: "Ελληνικά: ανοίγει τη σελίδα στα ελληνικά. Η προειδοποίηση εμφανίζεται ξανά." },

  safety: {
    line: "Conditions only. Never eat a wild mushroom based on this map, an app or an AI.",
    numbers: `Poisoning: call <a href="tel:112">112</a> · Poison Centre <a href="tel:1401">1401</a>`,
    emTitle: "Mushroom poisoning?",
    emSub: "Act now. Do not wait for symptoms.",
    call112: "Call 112", ambulance: "Ambulance",
    call1401: "Cyprus Poison Centre: 1401",
    emList: [
      "<b>Do not wait for symptoms.</b> Death cap poisons show no symptoms for <b>6–12 hours</b>. Some Cyprus species act after about <b>48 hours</b>.",
      "<b>Bring the mushroom</b> (or what is left of it) to the hospital.",
      "<b>Cooking does not remove the poison.</b>",
    ],
    close: "Close",
    fullTitle: "This is not a game",
    fullSub: "Some wild mushrooms in Cyprus can kill. They can look just like others.",
    fullList: [
      "<b>Never eat a mushroom based on pictures or guesses.</b> Not from this site, an app or an AI.",
      "<b>Always have an experienced person check it,</b> in person. Trust them before any screen.",
      "<b>Learn first. Do not just go and guess.</b> Go out with people who know mushrooms.",
      "<b>Good conditions grow deadly mushrooms too.</b> A high score says nothing about what a mushroom is. This site is not enough to decide.",
    ],
    agree: "I understand and agree",
    hobby: "ShroomyMap is a hobby project in beta. It can be wrong.",
    shortTitle: "Not a game",
    shortLine: "<b>Never eat a mushroom based on pictures or guesses.</b> Always have an experienced person check it.",
    shortOk: "OK, I agree",
    readFull: "Read the full warning",
  },

  main: {
    betaTip: "Beta: a work in progress. Things may change or be wrong.",
    delayed: (run: string) => `Data delayed · last update ${run}`,
    delayedTip: "Today's weather update has not arrived yet. The map shows today from the last good update. It usually updates each morning at about 6:30 am Cyprus time.",
    geoTip: "Show where you are on the map (needs location permission). Your position stays on your phone.",
    slow: "Still loading… a slow connection can take a minute.",
    failed: "The map could not load. Check your internet connection, then reload the page.",
    notScored: "Not scored here.",
    hover: (word: string, score: number | string) => `${word} · ${score}/100. Click for details.`,
    closedLabel: "CLOSED",
    creditLine: "© OpenStreetMap · Credits",
    creditTip: "Map data © OpenStreetMap contributors (ODbL). Tap for every source and licence.",
    /** Nature reserve names on the map, keyed by the name in reserves.geojson. English: as in the file. */
    reserveNames: {} as Record<string, string>,
    /** Language of the place names on the base map (a language code the map tiles carry). */
    mapLang: "en",
  },

  card: {
    trees: { 1: "Calabrian pine (likely)", 2: "Troodos black pine (likely)", 3: "Golden oak (likely)",
      4: "Other trees (likely)", 5: "Tripylos cedar zone (closed)",
      6: "Burned forest (recent fire)", 7: "Burned forest (fire since 2018)" } as Record<number, string>,
    forest: "Forest",
    bands: { 1: "low", 2: "mid", 3: "high (above 1,200 m)" } as Record<number, string>,
    band: (b: string) => `${b} band`,
    rakesTip: "Cyprus law: rakes and tools are banned in the forest (up to 1 year in prison, up to €5,000 fine, or both). No fires in or within 2 km of forests.",
    noRakes: "<b>No rakes.</b> Pick by hand or knife. Put the leaf litter back.",
    words: { veryGood: "Very good", good: "Good", fair: "Fair", poor: "Poor" },
    clockLabel: "Mushroom clock:",
    // STAGING, forest x weather score: the card's breakdown and the clock line.
    whyFxW: "Why this score: the forest tells us where, the weather tells us when. A long bar = good right now.",
    whereHead: "Where: the forest",
    whenHead: "When: the weather",
    partLabel: {
      forest: "Trees: how many, and how mixed", temperature: "Temperature, last 7 days",
      season_altitude: "Season for the height", first_rain: "First good autumn rain",
    } as Record<string, string>,
    partTip: {
      forest: "From our own tree map of Cyprus (2025). More trees, and pine mixed with oak or other trees, score higher than thin or pure pine forest.",
      temperature: "Average temperature of the last 7 days, corrected for height. Best 4–10 °C. No points at 1 °C or 16 °C. Frost days take points off.",
      season_altitude: "Is it the right month for this height? High Troodos starts in September, middle heights in October, low hills in November. The season runs to April.",
      first_rain: "The season's first rain of 15 mm or more in 3 days, counted from 1 September. The forest starts to switch on 1 week later and is fully on from 2 weeks to about 11 weeks after it. Then it fades over a month.",
    } as Record<string, string>,
    forestVal: (cover: number, notPine: number) => `${cover}% under trees · ${notPine}% of the trees not pine`,
    firstVal: (day: string, ago: number) => `15 mm+ by ${day} · ${ago >= 14 ? `${Math.floor(ago / 7)} weeks ago` : `${ago} day${s(ago)} ago`}`,
    firstNone: "None yet since 1 September",
    alsoInfo: (r30: number, soil: number) => `Not in the score, for information: rain in the last 30 days ${r30} mm · soil wetter than ${soil}% of days in recent seasons.`,
    firstRainHere: (day: string) => `First good autumn rain here: ${day}. Mushrooms usually follow 1–3 weeks later.`,
    firstRainNone: (mm: number) => `No good autumn rain here yet (${mm} mm or more in 3 days). Mushrooms usually follow 1–3 weeks after it.`,
    firstRainTip: (mm: number) => `The season's first rain of ${mm} mm or more in 3 days, counted from 1 September, worked out for this square from the weather model.`,
    tempAvg: (t: string) => `${t} °C average`,
    frost: (n: number) => ` · frost on ${n} day${n >= 2 ? "s" : ""}`,
    loadingParts: "Loading the score parts…",
    noParts: "No score parts are stored for this square.",
    barLabel: (label: string, pct: number) => `${label}: ${pct} out of 100`,
    fineTip: "Close up, each 50 m patch starts from its 250 m square's score. Shadier than the square = higher, sunnier = lower. The size of that step is an educated guess, not a measured rule. Rain, temperature and soil are the same for the whole area.",
    fineNote: (patch: number, square: number) => `This 50 m patch: <b>${patch}</b>. Its 250 m square: <b>${square}</b>. The step for shade is an educated guess.`,
    fineFail: "This is the number of the whole 250 m square. The patch's own number could not be worked out.",
    notScored: "Not scored",
    working: "Working out this patch…",
    ratingTip: "How good the growing conditions are in this square today. Tap to see why.",
    ratingSub: (v: number) => `growing conditions today · ${v}/100`,
    whyWhole: " These bars are for the whole 250 m square.",
    inSeasonHere: (m: number) => `In season here in ${MONTH_LONG[m - 1]}`,
    openCardTip: "Open the mushroom card: photos, what to look for, where, when, and its deadly lookalikes.",
    fitNote: "Their trees, altitude and month fit this square. It does not mean they are here.",
    noneInSeason: (m: number) => `None of our target mushrooms is in season for these trees and this altitude in ${MONTH_LONG[m - 1]}.`,
    road: (track: string, road: string) => `forest track ${track} · road ${road}`,
    loading: "loading…",
    treesTip: "The biggest tree group in this square, from our own tree map (2025); height tells black pine from Calabrian pine. Not a tree survey.",
    treesLabel: "Trees:",
    altTip: "Height above sea level. Higher forest is cooler and its season starts earlier.",
    altLabel: "Altitude:",
    nearTip: "Straight-line distance to the nearest forest track and drivable road, from OpenStreetMap. Not a driving route.",
    nearLabel: "Nearest:",
    driveTip: "Opens Google Maps with driving directions to the middle of this 250 m square. Free, no sign-in. Forest tracks may be rough.",
    drive: "Drive there",
    rough: "tracks may be rough",
    shareText: "250 m forest square (ShroomyMap: growing conditions only)",
    shareTip: "Send a Google Maps pin of the middle of this 250 m square to a friend. On a computer it copies the link.",
    share: "Share location",
    mapsNote: "Both use the middle of this 250 m square. It may be away from roads and tracks.",
    noDirections: "No directions for this square: it is in or next to a nature reserve.",
    whatPatch: "50 m patch · today",
    whatSquare: "250 m forest square · today",
    closeCard: "Close this card", closeCardTip: "Close this card.",
    failed: "Some details could not load. Check your connection and tap the square again.",
    shareTitle: "Location",
    copied: "Link copied ✓",
    copyBelow: "Copy the link below",
    mapsLink: "Google Maps link",
  },

  panel: {
    layers: {
      rain: { label: "Rain", tip: "Rain on each day.", avg: (v: number) => `${v.toFixed(1)} mm` },
      temp: { label: "Temperature", tip: "Average air temperature on each day.", avg: (v: number) => `${v.toFixed(1)} °C` },
      soil: { label: "Soil", tip: "How wet the top 7 cm of soil is on each day.", avg: (v: number) => `${Math.round(v)}% water` },
      year: { label: "Year", tip: "Growing conditions over the last 12 months, every 2 weeks: the same score as today's map, with the weather of each day.",
        avg: (v: number) => `${Math.round(v)}/100` },
    },
    yearTitle: "Replay: growing conditions, last 12 months",
    yearStart: "12 months ago",
    weeksAgo: (n: number) => `· ${n} weeks ago`,
    yearNote: "Every 2 weeks: the same score as today's map, worked out from saved weather.",
    pause: "❚❚ Pause", play: "▶ Play",
    pauseLabel: "Pause the rain replay", playLabel: "Play the rain replay",
    today: "· today",
    daysAgo: (n: number) => `· ${n} day${s(n)} ago`,
    islandAvg: (v: string) => `Island average ${v}`,
    backTip: "Back to today's growing conditions.",
    back: "Back to today's map",
    replayFailed: "The replay could not load. Check your connection and try again.",
    replayLoading: "Loading the replay…",
    segLabel: "What the replay shows",
    replayTitle: "Replay: the last 30 days",
    scrubLabel: "Day of the rain replay",
    scrubTip: "Each bar is one day. Taller bar = more that day, over the whole island. Drag anywhere here to move through the days.",
    endAgo: (n: number) => `${n} days ago`, drag: "Drag to move", endToday: "Today",
    replayNote: "Daily values every 3 km, from a weather model whose own squares are about 9 km wide.",
    todayB: "Today",
    replayBtn: "Weather replay",
    replayBtnTip: "Watch the last 30 days move over the island, day by day: rain, temperature and soil wetness.",
    cardsBtn: "Mushroom cards",
    cardsBtnTip: "Photos, season, trees and the deadly lookalikes for each mushroom.",
    hint: "<b>Double tap</b> the map to zoom in. <b>Tap a square</b> to see its conditions.",
    // STAGING: the Tree map view
    trees: {
      btn: "Tree map", btnTip: "Our own tree map of Cyprus: where pine, oak and other trees grow, in 250 m squares.",
      title: "Tree map: our own map (2025)",
      intro: "The likely mix of trees in every 250 m square, read from satellite images of 2025. <b>Green = pine</b>, <b>gold = oak</b>, <b>violet = other trees</b>.",
      segLabel: "Which trees to show",
      all: "All", pine: "Pine", oak: "Oak", other: "Other",
      groupTip: { mix: "All trees together: each square's colour is its mix of pine, oak and other trees. Denser forest is more solid.",
        p: "Pine only, where it is 5% or more of the trees. Full green from 30%, darker = more.", o: "Oak only (golden oak and other oaks), where it is 5% or more of the trees. Full gold from 30%, darker = more.",
        x: "Other trees only (olive, carob, plane, alder, cypress, juniper, cedar…), where they are 5% or more. Full violet from 30%, darker = more." } as Record<string, string>,
      coverLabel: "Density", coverVal: (v: number) => `${v}%`,
      coverTip: "How much of the ground is under trees. Slide right to hide thinner woods: 10% shows almost every wooded square, 50% only dense forest.",
      opLabel: "Colour strength", opTip: "Make the colours lighter to see the map, roads and villages underneath.",
      forestOnly: "Only the map's forest squares", forestTip: "Show only the forest squares that get a growing-conditions score.",
      tapHint: "Tap a square to see its trees.",
      cover: (c: number) => `${c}% under trees`,
      shares: (p: number, o: number, x: number) => `pine ${p}% · oak ${o}% · other ${x}%`,
      infoAria: (p: number, o: number, x: number) => `Trees in this square: pine ${p}%, oak ${o}%, other ${x}%`,
      notForest: "Not one of the map's forest squares (no growing-conditions score here).",
      note: "A best guess from satellite images, not a tree survey. Oak under pine is often missed.",
    },
    troodos: (day: string) => `<b>First good autumn rain in Troodos:</b> ${day}. Mushrooms usually follow 1–3 weeks later.`,
    troodosNone: (mm: number) => `<b>No good autumn rain in Troodos yet</b> (${mm} mm or more in 3 days). Mushrooms usually follow 1–3 weeks after it.`,
    troodosTip: (mm: number) => `The usual date of the season's first rain of ${mm} mm or more in 3 days, over the Troodos forest above 1,000 m, counted from 1 September.`,
  },

  legend: {
    rain: { title: "Rain", left: "0.5 mm", right: "30+ mm",
      tip: "Rain on the day shown in the replay. Pale = a little, dark blue = a lot." },
    temp: { title: "Temperature", left: "0 °C", right: "30 °C",
      tip: "Average air temperature on the day shown in the replay. Blue = cold, pale = mild, red = warm." },
    soil: { title: "Soil wetness", left: "Dry", right: "Wet",
      tip: "How much water the top 7 cm of soil holds on the day shown, from the weather model. Sand = dry, dark blue = wet. Soils differ, so compare a place with itself over time." },
    year: { title: "Growing conditions", left: "Poor", right: "Very good",
      tip: "The colour of each forest square on the day shown: the same score and colours as today's map. Not a sign that mushrooms were there." },
    trees: { title: "Tree map (2025)", pine: "Pine", oak: "Oak", other: "Other",
      single: (g: string) => `${g}: share of the trees`, none: "0%", all: "100%",
      tip: "Our own tree map: the likely mix of trees in each 250 m square, from satellite images of 2025. A best guess, not a tree survey." },
    fine: { title: "Growing conditions", left: "Poor", right: "Very good",
      tip: "Close up, each 50 m patch has its own colour and number: its 250 m square's conditions today, moved up where the patch is shadier than its square and down where it is sunnier. The size of that step is an educated guess. Rain, temperature and soil are the same for the whole area. Not a sign that mushrooms are there. Hatched grey = nature reserve, closed to picking." },
    cond: { title: "Growing conditions", left: "Poor", right: "Very good",
      tip: "Colour of each 250 m forest square: how good the growing conditions are today, from poor (dark green) to very good (orange-red). Not a sign that mushrooms are there. Hatched grey = nature reserve, closed to picking." },
    fineNote: "50 m patches · shade counted in",
    reserve: "Reserve: <b>closed</b>",
    aria: (title: string, left: string, right: string, shade: boolean, replay: boolean) =>
      `Colour key: ${title}, from ${left} to ${right}.${shade ? " Zoom out to see the conditions." : ""}${replay ? "" : " Hatched grey: nature reserve, closed."}`,
  },

  fullmap: {
    exit: "Exit full map", exitLabel: "Exit full map (Esc)",
    full: "Full map", fullLabel: "Full map: the whole island, nothing else",
    tip: "Show the whole island on the full screen, flat and north up, without the panels. "
      + "Good for screenshots. Press Esc or \"Exit full map\" to come back.",
  },

  about: {
    beingChecked: " · licence being checked",
    protomapsName: "Protomaps basemap",
    protomapsCredit: "Map tiles from the Protomaps build of OpenStreetMap. © OpenStreetMap contributors (ODbL).",
    /** Notes on how a source is used, keyed by the English text in meta.json. English: as in the file. */
    use: {} as Record<string, string>,
    /** Credit lines that are plain sentences (not a legal credit), keyed by the English text. */
    credit: {} as Record<string, string>,
    /** Licence notes that are plain sentences (not licence names), keyed by the English text. */
    licence: {} as Record<string, string>,
  },

  species: {
    /** Text from species.json, by species code. English: the file's own text. */
    text: null as Record<string, SpeciesText> | null,
    /** Lookalikes from species.json, by Latin name. English: the file's own text. */
    lookText: null as Record<string, { common: string; note: string }> | null,
    /** Link labels from species.json: "GBIF records in Cyprus: X" and so on. */
    linkLabel: (label: string) => label,
    sourceLabel: {
      forests: "Cyprus Department of Forests: Funga / Mushrooms",
      leaflet: "Cyprus Department of Forests leaflet: Mushrooms in Cyprus (English version; the local names are in the Greek version)",
      kykpee: "KYKPEE: Μανιτάρια της Κύπρου (2015)",
      pedoulas: "Pedoulas: Οδηγός για τα μανιτάρια της Κύπρου",
      dialogos: "Dialogos: Μανιτάρια, ένας θησαυρός της κυπριακής φύσης (2017)",
      w_lde: "Wikipedia: Lactarius deliciosus",
      w_lsa: "Wikipedia: Lactarius sanguifluus",
      w_rde: "Wikipedia: Russula delica",
      w_tca: "Wikipedia: Tricholoma caligatum",
      w_slu: "Wikipedia: Suillus (slippery Jacks)",
      w_arb: "Wikipedia: Morchella arbutiphila (described from Cyprus)",
      w_dis: "Wikipedia: Morchella disparilis (described from Cyprus)",
      w_false: "Wikipedia: False morel",
      w_dcap: "Wikipedia: Death cap (Amanita phalloides)",
      fn_lde: "First Nature: Lactarius deliciosus",
      fn_tor: "First Nature: Lactarius torminosus",
      fn_chr: "First Nature: Lactarius chrysorrheus",
      fn_col: "First Nature: Suillus collinitus",
      w_sgr: "Wikipedia: Suillus granulatus",
      w_slt: "Wikipedia: Suillus luteus",
      exub: "Miller lab (2017): first report of Morchella exuberans in eastern North America, citing Loizides et al. 2016 for burned Calabrian pine in Cyprus",
      ncbi: "NCBI StatPearls: Gyromitra toxicity",
      agrotis: "Agrotis magazine 481 (2021), E. Hadjisterkotis, Agricultural Research Institute: telling Cyprus mushrooms from their poisonous lookalikes, part 2 (Greek, PDF)",
    } as Record<string, string>,
    amanitaSigns: AMANITA_SIGNS,
    field: {
      lde: {
        look: [
          ["Cap", "Carrot-orange, often with darker orange rings. The edge is rolled in when young; funnel-shaped when old."],
          ["Gills", "Orange and crowded, running a little down the stem."],
          ["Stem", "Short, orange and hollow, often with small darker orange pits."],
          ["Milk", "Cut it: orange, carrot-coloured milk comes out."],
          ["Bruises", "Gills and flesh turn green where touched or bruised."],
        ],
        where: [
          "Mainly under pines: Calabrian pine and Troodos black pine.",
          "Also with golden oak, kermes oak, strawberry tree, mastic and terebinth.",
          "Under pine needles and fallen golden-oak leaves.",
          "Damp, sheltered slopes and valleys, rather than windy, sunny ones.",
        ],
        danger: [
          "White milk, or milk that turns yellow. The yellowdrop milk cap's milk turns sulphur yellow in seconds.",
          "A pinker cap with a woolly, shaggy edge: the woolly milk cap (mallitsis). It is poisonous and grows in Cyprus.",
        ],
        check: ["The woolly milk cap (Lactarius torminosus) is not yet in our list of 10 lookalikes."],
      },
      lsa: {
        look: [
          ["Cap", "4–7.5 cm, orange to pinkish-buff, sticky, sinking in the middle. Grey-green patches where bruised."],
          ["Gills", "Pale wine-red."],
          ["Stem", "Short, pale pinkish-buff."],
          ["Milk", "Blood-red to purple straight away (not orange first), slowly turning greenish."],
        ],
        where: [
          "Under pines; in Europe often on chalky soil.",
          "In southern Europe it fruits from September to November, and into December in the far south.",
        ],
        danger: [
          "White milk, or milk that turns yellow: a different milk cap.",
          "A pinker cap with a woolly, shaggy edge: the woolly milk cap, which is poisonous.",
        ],
        check: ["Local name: from Wikipedia (\"the bloody one\"). It is not in the Department of Forests leaflet."],
      },
      rde: {
        look: [
          ["Cap", "White, often with ochre-brown stains. Funnel-shaped and rough, often with soil and leaves stuck on it. Can be half buried."],
          ["Gills", "White to cream, close together, running down the stem."],
          ["Stem", "Short, thick and firm. White."],
          ["Flesh", "White. Does not change colour when cut."],
          ["Smell", "Fruity when young; can smell fishy when old."],
        ],
        where: [
          "Pine, broadleaf and mixed woods. Common in the eastern Mediterranean.",
          "In Cyprus: pine forests and shrubland in autumn, earlier than the red pine mushroom.",
          "Often comes up in warm spells.",
        ],
        danger: [`A white mushroom with ${AMANITA_SIGNS}`],
        check: [],
      },
      tca: {
        look: [
          ["Cap", "Pale, covered in chestnut to dark-brown scales. The edge is rolled in, with cottony bits."],
          ["Gills", "Whitish to cream, crowded. Brown spots with age."],
          ["Stem", "A cottony ring. Below it, dark brown bands of scales, like a boot."],
          ["Smell", "Strong and spicy, like nutmeg or allspice."],
          ["Names", "Also called maratheftiko in Cyprus."],
        ],
        where: [
          "Calabrian pine and Troodos black pine forests.",
          "Elsewhere in the Mediterranean also with evergreen oaks, strawberry trees and terebinth.",
          "Autumn and winter, on the coast and in the mountains.",
        ],
        danger: [`${cap1(AMANITA_SIGNS)}`],
        check: [],
      },
      mor: {
        look: [
          ["Cap", "A honeycomb of pits and ridges. Cyprus morels are often cone-shaped, olive-brown to grey."],
          ["Inside", "Cut it in half from top to bottom: true morels are always hollow inside."],
        ],
        where: [
          "Spring. Recently burned areas, forests, meadows and uncultivated land.",
          "Burned Calabrian pine forest, in the years after a fire.",
          "With strawberry trees on the Troodos rocks; lower down also with cypress and hawthorn.",
        ],
        danger: [
          "Brain-like wrinkles instead of pits, or a cotton-filled or chambered inside: a false morel. False morels stay poisonous even after cooking.",
        ],
        check: [
          "Cyprus has several morel species, two of them first described from Cyprus in 2016 (Morchella arbutiphila and M. disparilis). This card covers all morels (the genus Morchella).",
          "False morels (Gyromitra) are not in our list of 10 lookalikes. We found no Cyprus record of them.",
        ],
      },
      slu: {
        look: [
          ["Cap", "Brown, slimy and shiny. The skin peels off."],
          ["Underneath", "A sponge of small pores, not gills. Yellow, then olive."],
          ["Stem", "Pale yellow, with small brown dots. The two slippery Jacks listed for Cyprus have no ring. One other kind (Suillus luteus) has a ring: white on top, dark brown to violet underneath."],
        ],
        where: [
          "Under pines, including planted pines, on poor soil.",
          "Often in groups, after rain.",
        ],
        danger: ["Gills instead of pores: it is not this mushroom."],
        check: [
          "The Cyprus Department of Forests lists Suillus collinitus (no ring, pink stem base) and S. granulatus, but not S. luteus. The local name sfoungaras is from the Department of Forests leaflet, where it names Suillus granulatus.",
        ],
      },
    } as Record<string, FieldNotes>,
    sev: { deadly: "Deadly", toxic: "Toxic" },
    seasonAria: (season: string, month: string) => `Season ${season}. This month is ${month}.`,
    guide: "Mushroom guide",
    lookRowAria: (latin: string, sev: string) => `${latin}, ${sev.toLowerCase()}. Open the photo, with its credit.`,
    lookRowTip: "Tap to see the photo larger, with its author and licence.",
    rowTip: "Open: what to look for, its deadly lookalikes, where and when.",
    inSeason: "In season",
    dangerBtn: "Deadly and toxic lookalikes", learnFirst: "Learn these first.",
    inSeasonIn: (m: number) => `In season in ${MONTH_LONG[m - 1]}`,
    notInSeasonIn: (m: number) => `Not in season in ${MONTH_LONG[m - 1]}`,
    looksIntro: "Watch for these. They can look like the mushrooms on this map. <b>Some can kill.</b>",
    leaveIf: "Leave it alone if you see",
    carAria: (latin: string) => `Photos of ${latin}. Swipe for more.`,
    photoAria: (i: number, n: number, name: string) => `Photo ${i} of ${n}: ${name}. Open larger, with the photo credit.`,
    photoTip: "Tap to see it larger, with the photo's author and licence.",
    /** The line under the Latin name: common name, then the local name (HTML, already escaped). */
    subLine: (common: string, local: string) => `${common}. Local name <b>${local}</b>`,
    spellTip: "Spelling still to confirm with the Cyprus Mycological Association.",
    jump: (n: number) => `<b>${n} deadly lookalikes</b> to watch for. See them at the bottom.`,
    whatToLook: "What to look for",
    notChecked: NOT_CHECKED,
    whereToLook: "Where to look",
    onOurMap: "On our map:",
    when: "When",
    inSeasonNow: (season: string) => `<b>In season now</b> (${season}).`,
    notInSeasonNow: (m: number, season: string, next: number) => `<b>Not in season in ${MONTH_LONG[m - 1]}.</b> Season ${season}: starts in ${MONTH_LONG[next - 1]}.`,
    dangerH: "Danger: lookalikes",
    leaveIfColon: "Leave it alone if you see:",
    watchThese: (n: number, deadly: number) => `Watch for these ${n}. ${deadly} can kill. Tap one to see it larger.`,
    more: "Sources, photo credits and notes",
    backAll: "Back to all mushrooms", backAllTip: "Back to all mushrooms.",
    looksTitle: "Lookalikes", looksSub: "Deadly and toxic",
    listTitle: "Mushrooms", listSub: "Tap one to learn it",
    infoAria: "Sources and credits",
    infoTip: "Sources, photo credits, public records in Cyprus and notes.",
    close: "Close", closeTip: "Close and go back to the map.",
    photoOf: (i: number, n: number) => `Photo ${i} of ${n}`,
    closePhoto: "Close the photo",
    photoAlt: (name: string) => `Photo of ${name}`,
    prev: "Previous photo", next: "Next photo",
    photoBy: "Photo:",
    openInat: "Open on iNaturalist ↗",
    lookCredits: "Photo credits for the lookalikes",
    recTip: (m: string, n: number) => `${m}: ${n} public record${s(n)} in Cyprus.`,
    recTitle: "Public records in Cyprus",
    recLine: (gbif: number, inat: number) => `<b>${gbif}</b> ${gbif === 1 ? "record" : "records"} on GBIF, and <b>${inat}</b>
        expert-checked ${inat === 1 ? "sighting" : "sightings"} on iNaturalist.`,
    recChart: "Public records in Cyprus by month",
    recNote: `Cyprus mushrooms are recorded very little, so these numbers are too small to show a season
        or to say where the species grows. You can help by adding your own sightings to iNaturalist.`,
    infoTitle: "Sources, credits and notes",
    linksNote: "Links open other websites in a new tab.",
    confirmLocal: (local: string) => `The local name ${local}.`,
    confirmLooks: "Which lookalikes matter most for this mushroom. Until then, all are shown.",
    confirmNotes: "The field notes on this page (researched November 2026).",
    confirmH: "Still to confirm with the Cyprus Mycological Association",
    notesFrom: "Where the field notes come from",
    briefNote: "Season, trees and altitude on the map come from the project brief.",
    howH: "How the map uses it",
    how: (trees: string, alt: string, season: string) => `Habitat: ${trees}. ${alt}. Scored only in ${season}.
          Everything else (rain, temperature, soil, shade) is the same as the general map.`,
    photosH: "Photos",
    photosNote: "From iNaturalist. Each photo keeps its author and licence.",
    learnMore: "Learn more",
    whereFromH: "Where this comes from",
    whereFrom: `Seasons, trees and altitudes on the map come from the project brief. The field notes on each mushroom page
        come from the sources listed on that page. Photos come from iNaturalist; tap any photo to see its author and licence.`,
    confirmAll: (n: number) => `The local name gematas, the field notes, and which lookalikes matter most for each mushroom. The other local
        names are from the Cyprus Department of Forests leaflet.
        Until then, all ${n} lookalikes are shown on every mushroom.`,
    collectH: "Collecting in Cyprus",
    collect: ["Allowed in state forests, but not in nature reserves.",
      "No rakes or tools that dig. Do not damage the fungus in the ground.",
      "Leave young mushrooms."],
    allCredits: "Every photo credit, on the About page",
    viewerLabel: "Photo and credit",
  },
};

export type Strings = typeof en;
