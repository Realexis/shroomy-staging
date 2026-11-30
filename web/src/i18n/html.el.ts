// Greek text of the two pages (index.html and about.html). Each pair is [English piece as it
// stands in the page, Greek text]. vite.config.ts swaps them when the site is built with
// VITE_LANG=el (spaces and line breaks do not matter). If a piece is no longer in the page,
// the build stops and names it, so the English page and this file cannot drift apart.
// Words follow docs/GLOSSARY-el.md. NOT yet checked by a native speaker.
type Pairs = [en: string, el: string][];

const both: Pairs = [
  ["Conditions only. Never eat a wild mushroom based on this map, an app or an AI.",
    "Μόνο συνθήκες. Ποτέ μην φάτε άγριο μανιτάρι με βάση τις πληροφορίες αυτής της σελίδας."],
  ['aria-label="Poisoning emergency: 112 and 1401"', 'aria-label="Έκτακτη ανάγκη δηλητηρίασης: 112 και 1401"'],
];

const index: Pairs = [
  [`content="Today's growing conditions for wild mushrooms in Cyprus forests. Conditions only. Never eat a wild mushroom based on this map, an app or an AI."`,
    'content="Οι σημερινές συνθήκες ανάπτυξης για τα άγρια μανιτάρια στα δάση της Κύπρου. Μόνο συνθήκες. Ποτέ μην φάτε άγριο μανιτάρι με βάση τις πληροφορίες αυτής της σελίδας."'],
  [`content="Today's growing conditions for wild mushrooms in Cyprus forests. Conditions only."`,
    'content="Οι σημερινές συνθήκες ανάπτυξης για τα άγρια μανιτάρια στα δάση της Κύπρου. Μόνο συνθήκες."'],
  ["<title>ShroomyMap · mushroom growing conditions in Cyprus</title>", "<title>ShroomyMap · συνθήκες ανάπτυξης μανιταριών στην Κύπρο</title>"],
  ['aria-label="ShroomyMap, home" data-tip="Reload the map."', 'aria-label="ShroomyMap, αρχική" data-tip="Φόρτωση του χάρτη ξανά."'],
  ['data-tip="What this map shows, where the data comes from, and its limits.">About</a>',
    'data-tip="Τι δείχνει αυτός ο χάρτης, από πού προέρχονται τα δεδομένα και ποια είναι τα όριά του.">Σχετικά</a>'],
  ['data-tip="Mushroom poisoning help: call 112 (ambulance) or the Cyprus Poison Centre 1401. Do not wait for symptoms."',
    'data-tip="Βοήθεια για δηλητηρίαση από μανιτάρια: καλέστε το 112 (ασθενοφόρο) ή το Κέντρο Δηλητηριάσεων Κύπρου 1401. Μην περιμένετε συμπτώματα."'],
  [`aria-label="Map of today's growing conditions in Cyprus"`, 'aria-label="Χάρτης των σημερινών συνθηκών ανάπτυξης στην Κύπρο"'],
  ["Loading the forest map…", "Φορτώνει ο χάρτης του δάσους…"],
  ['aria-label="Today and the tapped square"', 'aria-label="Σήμερα και το τετράγωνο που πατήσατε"'],
];

const about: Pairs = [
  ["<title>About · ShroomyMap</title>", "<title>Σχετικά · ShroomyMap</title>"],
  ["← Back", "← Πίσω"],
  ['aria-label="ShroomyMap, back to the map"', 'aria-label="ShroomyMap, πίσω στον χάρτη"'],
  ["<h1>About this map</h1>", "<h1>Σχετικά με αυτόν τον χάρτη</h1>"],
  ["<strong>Beta.</strong> ShroomyMap is a work in progress. Some numbers are still being checked.",
    "<strong>Beta.</strong> Το ShroomyMap είναι έργο σε εξέλιξη. Ορισμένοι αριθμοί ελέγχονται ακόμη."],

  // About rewrite (Real, 30 Nov 2026).
  ["<h2>What it shows</h2>", "<h2>Τι δείχνει</h2>"],
  ["<b>Growing conditions</b> in the forests of Cyprus, <b>today</b>. Each 250 m forest square is coloured from poor to very good.",
    "Τις <b>συνθήκες ανάπτυξης</b> στα δάση της Κύπρου, <b>σήμερα</b>. Κάθε δασικό τετράγωνο 250 m χρωματίζεται από κακές έως πολύ καλές συνθήκες."],
  ["It <b>never</b> shows where mushrooms are, what a mushroom is, or whether it can be eaten.",
    "<b>Ποτέ</b> δεν δείχνει πού υπάρχουν μανιτάρια, ποιο είδος είναι ένα μανιτάρι ή αν μπορεί να φαγωθεί."],
  ["Tap a square to see why it scored what it did. Nature reserves are <b>closed</b> to picking: they're grey with lines and always score 0.",
    "Πατήστε ένα τετράγωνο για να δείτε γιατί πήρε αυτή τη βαθμολογία. Τα φυσικά αποθέματα είναι <b>κλειστά</b> για συλλογή: είναι γκρι με γραμμές και έχουν πάντα βαθμολογία 0."],

  ["<p>Close up, shady slopes and valleys score a bit higher.</p>",
    "<p>Σε μεγέθυνση, οι σκιερές πλαγιές και οι κοιλάδες παίρνουν λίγο ψηλότερη βαθμολογία.</p>"],

  ["<h2>How it works</h2>", "<h2>Πώς δουλεύει</h2>"],
  ["<p><b>The forest tells us where. The weather tells us when.</b></p>", "<p><b>Το δάσος μάς λέει πού. Ο καιρός μάς λέει πότε.</b></p>"],
  ["<b>Where:</b> dense forest where pine is mixed with other trees, at the right height for the month.",
    "<b>Πού:</b> πυκνό δάσος όπου τα πεύκα είναι ανάμεικτα με άλλα δέντρα, στο σωστό υψόμετρο για τον μήνα."],
  ["<b>When:</b> the first good autumn rain (15 mm or more in 3 days) switches the season on. Mushrooms usually follow 1–3 weeks later, and the season lasts about 3 months.",
    "<b>Πότε:</b> η πρώτη καλή φθινοπωρινή βροχή (15 mm ή περισσότερο σε 3 μέρες) ανοίγει τη σεζόν. Τα μανιτάρια βγαίνουν συνήθως 1–3 εβδομάδες αργότερα, και η σεζόν κρατά περίπου 3 μήνες."],
  ["We tested this against real finds from past years, and it beat our old score.",
    "Το δοκιμάσαμε σε πραγματικά ευρήματα από προηγούμενα χρόνια, και τα πήγε καλύτερα από την παλιά μας βαθμολογία."],

  ["<h2>Our own tree map</h2>", "<h2>Ο δικός μας χάρτης δέντρων</h2>"],
  ["We made <b>our own tree map of Cyprus</b> from a year of satellite images. It reads the <b>likely tree mix</b> from how the forest changes through the seasons.",
    "Φτιάξαμε <b>τον δικό μας χάρτη δέντρων της Κύπρου</b> από δορυφορικές εικόνες ενός ολόκληρου χρόνου. «Διαβάζει» το <b>πιθανό μείγμα δέντρων</b> από τον τρόπο που αλλάζει το δάσος μέσα στις εποχές."],
  ["It's a best guess. It gets the main tree group right about 8 times in 10 and pine almost always, but it can't tell oak apart from other broadleaf trees.",
    "Είναι η καλύτερη δυνατή εκτίμηση. Βρίσκει σωστά την κύρια ομάδα δέντρων περίπου 8 φορές στις 10 και τα πεύκα σχεδόν πάντα, αλλά δεν μπορεί να ξεχωρίσει τις βελανιδιές από τα άλλα πλατύφυλλα δέντρα."],

  ["<h2>The honest limits</h2>", "<h2>Τα όρια, με ειλικρίνεια</h2>"],
  ["<b>Conditions only.</b> A good square can still be empty.",
    "<b>Μόνο συνθήκες.</b> Ένα καλό τετράγωνο μπορεί να είναι άδειο."],
  ["<b>Finds follow people.</b> Our test finds sit near paths and villages, so the tests are a guide, not proof.",
    "<b>Τα ευρήματα ακολουθούν τον κόσμο.</b> Τα ευρήματα των δοκιμών μας βρίσκονται κοντά σε μονοπάτια και χωριά, γι' αυτό οι δοκιμές είναι οδηγός, όχι απόδειξη."],
  ["<b>Rain is coarse.</b> The weather model works in about 9 km squares, so mountain rain can differ a few km away.",
    "<b>Η βροχή δεν είναι λεπτομερής.</b> Το μοντέλο καιρού δουλεύει με τετράγωνα περίπου 9 km, γι' αυτό η βροχή στα βουνά μπορεί να διαφέρει λίγα χιλιόμετρα πιο πέρα."],
  ["<b>Trees change.</b> New fires or clearings can make the tree map out of date.",
    "<b>Τα δέντρα αλλάζουν.</b> Μετά από νέες πυρκαγιές ή αποψιλώσεις, ο χάρτης δέντρων μπορεί να μην είναι πια ενημερωμένος."],
  ["Use the map to choose <b>where and when to look</b>. Never to decide <b>what to pick</b>.",
    "Χρησιμοποιήστε τον χάρτη για να διαλέξετε <b>πού και πότε να ψάξετε</b>. Ποτέ για να αποφασίσετε <b>τι θα μαζέψετε</b>."],

  ["<h2>Where the data comes from</h2>", "<h2>Από πού προέρχονται τα δεδομένα</h2>"],
  ["<b>Weather:</b> Open-Meteo, a free weather service.", "<b>Καιρός:</b> Open-Meteo, μια δωρεάν υπηρεσία καιρού."],
  [`<b>Forest squares, tree mix and tree cover:</b> our own tree map (2025), made from Copernicus Sentinel-2
        satellite images, Copernicus land maps of 2024, Meta and WRI tree-height maps, and public GBIF tree records.`,
    "<b>Δασικά τετράγωνα, μείγμα και κάλυψη δέντρων:</b> ο δικός μας χάρτης δέντρων (2025), φτιαγμένος από δορυφορικές εικόνες Copernicus Sentinel-2, χάρτες κάλυψης γης Copernicus του 2024, χάρτες ύψους δέντρων των Meta και WRI, και δημόσιες καταγραφές δέντρων του GBIF."],
  ["<b>Heights and slopes:</b> the Copernicus height map of Europe.", "<b>Υψόμετρα και πλαγιές:</b> ο υψομετρικός χάρτης της Ευρώπης του Copernicus."],
  ["<b>Burned forest:</b> EFFIS satellite fire maps, since 2018.", "<b>Καμένο δάσος:</b> δορυφορικοί χάρτες πυρκαγιών EFFIS, από το 2018."],
  ["<b>Nature reserves:</b> the European list of protected areas (EEA).", "<b>Φυσικά αποθέματα:</b> ο ευρωπαϊκός κατάλογος προστατευόμενων περιοχών (EEA)."],
  ["<b>Roads, tracks and the base map:</b> OpenStreetMap.", "<b>Δρόμοι, δασικοί δρόμοι και ο χάρτης υποβάθρου:</b> OpenStreetMap."],
  ["<b>Mushroom photos:</b> iNaturalist. Each photo shows its author and licence.",
    "<b>Φωτογραφίες μανιταριών:</b> iNaturalist. Κάθε φωτογραφία δείχνει τον δημιουργό και την άδειά της."],
  ["<b>Public records on the mushroom cards:</b> GBIF and iNaturalist (counts and links only).",
    "<b>Δημόσιες καταγραφές στις κάρτες μανιταριών:</b> GBIF και iNaturalist (μόνο αριθμοί και σύνδεσμοι)."],
  ["Weather update used:", "Ενημέρωση καιρού που χρησιμοποιήθηκε:"],

  ["<h2>The law in the forest</h2>", "<h2>Ο νόμος στο δάσος</h2>"],
  ["Picking is allowed in state forests without a permit, <b>but not in nature reserves</b>.",
    "Η συλλογή μανιταριών από τα Κρατικά Δάση επιτρέπεται χωρίς άδεια, <b>όχι όμως στα φυσικά αποθέματα</b>."],
  ["<b>Rakes and tools are banned:</b> up to 1 year in prison, up to €5,000 fine, or both.",
    "<b>Οι τσουγκράνες και άλλα εργαλεία που σκαλίζουν το έδαφος απαγορεύονται:</b> φυλάκιση μέχρι ένα έτος ή χρηματική ποινή μέχρι €5.000 ή και οι δύο ποινές."],
  ["<b>No fires</b> in forests or within 2 km of them.", "<b>Όχι φωτιές</b> μέσα στα δάση ή σε απόσταση 2 km από αυτά."],
  ["<p>Pick by hand or knife. Put the leaf litter back.</p>",
    "<p>Συλλέγουμε με το χέρι ή με μαχαίρι. Βάζουμε τη φυλλάδα (τα πεσμένα φύλλα και τις πευκοβελόνες) πίσω στη θέση της.</p>"],

  ["<h2>Poisoning</h2>", "<h2>Δηλητηρίαση</h2>"],
  [`Call <a href="tel:112"><b>112</b></a> (ambulance) or the Cyprus Poison Centre <a href="tel:1401"><b>1401</b></a>.
      <b>Do not wait for symptoms.</b> Bring the mushroom to the hospital.`,
    'Καλέστε το <a href="tel:112"><b>112</b></a> (ασθενοφόρο) ή το Κέντρο Δηλητηριάσεων Κύπρου <a href="tel:1401"><b>1401</b></a>. <b>Μην περιμένετε συμπτώματα.</b> Πάρτε μαζί σας το μανιτάρι στο νοσοκομείο.'],

  ["<h2>Counting visits</h2>", "<h2>Μέτρηση επισκέψεων</h2>"],
  ["ShroomyMap counts visits, so we can see which parts people use. It is a beta, and this helps us fix it.",
    "Το ShroomyMap μετρά τις επισκέψεις, για να βλέπουμε ποια κομμάτια του χρησιμοποιούνται. Είναι beta, και αυτό μας βοηθά να το διορθώνουμε."],
  ["<b>No cookies.</b> Nothing is stored on your phone.", "<b>Χωρίς cookies.</b> Τίποτα δεν αποθηκεύεται στο τηλέφωνό σας."],
  ["<b>Never the place you look at.</b> Not the square you tap, not your location.",
    "<b>Ποτέ το μέρος που κοιτάζετε.</b> Ούτε το τετράγωνο που πατάτε, ούτε η θέση σας."],
  ["<b>What is counted:</b> the page, the button you tap, your screen size, and the website you came from.",
    "<b>Τι μετριέται:</b> η σελίδα, το κουμπί που πατάτε, το μέγεθος της οθόνης σας και η ιστοσελίδα από την οποία ήρθατε."],
  ["<b>Do Not Track is respected.</b> If your browser asks not to be counted, nothing is sent.",
    "<b>Το «Do Not Track» γίνεται σεβαστό.</b> Αν το πρόγραμμα περιήγησής σας ζητά να μη μετριέστε, δεν στέλνεται τίποτα."],
  [`The counter is <a href="https://www.goatcounter.com" target="_blank" rel="noopener">GoatCounter</a>. It does not keep your IP address.`,
    'Ο μετρητής είναι το <a href="https://www.goatcounter.com" target="_blank" rel="noopener">GoatCounter</a>. Δεν κρατά τη διεύθυνση IP σας.'],

  ['<h2 id="full-credits">Full credits and licences</h2>', '<h2 id="full-credits">Όλες οι πηγές και οι άδειες</h2>'],
  ["<summary>Show the exact credit for each source</summary>", "<summary>Δείτε την ακριβή αναφορά για κάθε πηγή</summary>"],
  ['<div id="credits"><p>Loading…</p></div>', '<div id="credits"><p>Φορτώνει…</p></div>'],
  ["<summary>Show every mushroom photo credit</summary>", "<summary>Δείτε τα στοιχεία κάθε φωτογραφίας μανιταριού</summary>"],
  ["We only use photos with a CC0, CC BY, CC BY-SA or CC BY-NC licence.", "Χρησιμοποιούμε μόνο φωτογραφίες με άδεια CC0, CC BY, CC BY-SA ή CC BY-NC."],
  ['<ul id="photo-credits" class="credits"><li>Loading…</li></ul>', '<ul id="photo-credits" class="credits"><li>Φορτώνει…</li></ul>'],
];

export const HTML_EL = { both, index, about };
