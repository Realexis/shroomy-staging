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
  ["← Back to the map", "← Πίσω στον χάρτη"],
  ['aria-label="ShroomyMap, back to the map"', 'aria-label="ShroomyMap, πίσω στον χάρτη"'],
  ["<h1>About this map</h1>", "<h1>Σχετικά με αυτόν τον χάρτη</h1>"],
  ["<strong>Beta.</strong> ShroomyMap is a work in progress. Things may change, and some numbers are still being checked.",
    "<strong>Beta.</strong> Το ShroomyMap είναι έργο σε εξέλιξη. Κάποια πράγματα μπορεί να αλλάξουν, και ορισμένοι αριθμοί ελέγχονται ακόμη."],

  ["<h2>What it shows</h2>", "<h2>Τι δείχνει</h2>"],
  [`The map shows <b>growing conditions</b> in the forests of Cyprus, <b>today</b>.
      It colours each forest square of 250 m from poor to very good.`,
    "Ο χάρτης δείχνει τις <b>συνθήκες ανάπτυξης</b> στα δάση της Κύπρου, <b>σήμερα</b>. Χρωματίζει κάθε δασικό τετράγωνο 250 m ανάλογα με τις συνθήκες, από κακές έως πολύ καλές."],
  [`It <b>never</b> shows where mushrooms are. It never tells you what a mushroom is.
      It never says a mushroom can be eaten.`,
    "<b>Ποτέ</b> δεν δείχνει πού υπάρχουν μανιτάρια. Ποτέ δεν σας λέει ποιο είδος είναι ένα μανιτάρι. Ποτέ δεν λέει ότι ένα μανιτάρι μπορεί να φαγωθεί."],
  [`Double tap to zoom in. Close up, the forest shows <b>shade in 50 m squares</b>: cool slopes,
      valley bottoms and little autumn sun. Tap a square to see its growing conditions.`,
    "Πατήστε δύο φορές για μεγέθυνση. Σε μεγέθυνση, το δάσος δείχνει τη <b>σκιά σε τετράγωνα 50 m</b>: δροσερές πλαγιές, πυθμένες κοιλάδων και λίγος φθινοπωρινός ήλιος. Πατήστε ένα τετράγωνο για να δείτε τις συνθήκες ανάπτυξής του."],
  ["Nature reserves are <b>closed</b> to picking. They are grey with lines and always score 0.",
    "Τα φυσικά αποθέματα είναι <b>κλειστά</b> για συλλογή. Είναι γκρι με γραμμές και έχουν πάντα βαθμολογία 0."],

  ["<h2>How the map works</h2>", "<h2>Πώς δουλεύει ο χάρτης</h2>"],
  ["<p><b>The forest tells us where. The weather tells us when.</b></p>", "<p><b>Το δάσος μάς λέει πού. Ο καιρός μάς λέει πότε.</b></p>"],
  [`<b>Where: the forest.</b> Squares with plenty of trees, and with pine <b>mixed</b> with oak or other trees,
        score higher than thin or pure pine forest. Mild days count here too (best about 4–10 °C),
        so the right height for the time of year lights up.`,
    "<b>Πού: το δάσος.</b> Τα τετράγωνα με πολλά δέντρα, και με πεύκα <b>ανάμεικτα</b> με βελανιδιές ή άλλα δέντρα, παίρνουν ψηλότερη βαθμολογία από ένα αραιό δάσος ή ένα δάσος μόνο με πεύκα. Εδώ μετρούν και οι ήπιες μέρες (ιδανικά περίπου 4–10 °C), έτσι ξεχωρίζει το σωστό υψόμετρο για την εποχή."],
  [`<b>When: the weather.</b> The season starts with the <b>first good autumn rain</b>: 15 mm or more in 3 days,
        counted from 1 September. About 1 to 2 weeks later the forest switches on. It stays on for about
        2½ months, then fades over a month. The month and the height count too.`,
    "<b>Πότε: ο καιρός.</b> Η σεζόν αρχίζει με την <b>πρώτη καλή φθινοπωρινή βροχή</b>: 15 mm ή περισσότερο σε 3 μέρες, από την 1η Σεπτεμβρίου. Περίπου 1 έως 2 εβδομάδες μετά, το δάσος «ανάβει». Μένει έτσι για περίπου 2½ μήνες και μετά σβήνει σιγά σιγά μέσα σε έναν μήνα. Μετρούν επίσης ο μήνας και το υψόμετρο."],
  ["In short: <b>mixed forest at the right height, switched on by the first good autumn rain.</b>",
    "Με λίγα λόγια: <b>ανάμεικτο δάσος στο σωστό υψόμετρο, που «ανάβει» με την πρώτη καλή φθινοπωρινή βροχή.</b>"],
  [`We tested this on past finds from 2022 to 2026 before using it. It picked the right places and weeks
      more often than our old score. Rain, soil and shade are still shown on each square, but they no longer
      change the score. Tap the rating word on a square to see every part.`,
    "Δοκιμάσαμε αυτόν τον τρόπο σε παλιά ευρήματα από το 2022 έως το 2026 πριν τον χρησιμοποιήσουμε. Βρήκε τα σωστά μέρη και τις σωστές εβδομάδες πιο συχνά από την παλιά μας βαθμολογία. Η βροχή, το έδαφος και η σκιά φαίνονται ακόμη σε κάθε τετράγωνο, αλλά δεν αλλάζουν πια τη βαθμολογία. Πατήστε τη λέξη της βαθμολογίας σε ένα τετράγωνο για να δείτε κάθε μέρος."],
  ["The <b>mushroom clock</b> gives the date of the first good autumn rain. Mushrooms usually follow 1–3 weeks later.",
    "Το <b>ρολόι των μανιταριών</b> δίνει την ημερομηνία της πρώτης καλής φθινοπωρινής βροχής. Τα μανιτάρια βγαίνουν συνήθως 1–3 εβδομάδες αργότερα."],

  ["<h2>Our own tree map</h2>", "<h2>Ο δικός μας χάρτης δέντρων</h2>"],
  [`We made <b>our own tree map of Cyprus</b>. It looks at every 10 m of the island in satellite images
      taken all through 2025. Pine, oak and other trees change in their own way through the seasons, so the
      map can read the <b>likely mix of trees</b> in each forest: pine, oak and other broadleaf.`,
    "Φτιάξαμε <b>τον δικό μας χάρτη δέντρων της Κύπρου</b>. Εξετάζει κάθε 10 m του νησιού σε δορυφορικές εικόνες από όλο το 2025. Τα πεύκα, οι βελανιδιές και τα άλλα δέντρα αλλάζουν με τον δικό τους τρόπο μέσα στις εποχές, έτσι ο χάρτης μπορεί να «διαβάσει» το <b>πιθανό μείγμα δέντρων</b> σε κάθε δάσος: πεύκα, βελανιδιές και άλλα πλατύφυλλα."],
  [`It is a best guess, not a tree survey. Checked against official habitat maps, it gets the main tree group
      right about 8 times in 10, and pine forest almost always. Golden oak growing under pine is hard to see
      from space, so oak is often missed.`,
    "Είναι η καλύτερη δυνατή εκτίμηση, όχι απογραφή δέντρων. Σε σύγκριση με τους επίσημους χάρτες οικοτόπων, βρίσκει σωστά την κύρια ομάδα δέντρων περίπου 8 φορές στις 10, και το πευκοδάσος σχεδόν πάντα. Η λατζιά που μεγαλώνει κάτω από τα πεύκα φαίνεται δύσκολα από το διάστημα, γι' αυτό οι βελανιδιές συχνά δεν εντοπίζονται."],
  [`Which squares count as forest still comes from the Copernicus forest map of 2018. Our tree map tells us
      what grows in them.`,
    "Το ποια τετράγωνα είναι δάσος το παίρνουμε ακόμη από τον δασικό χάρτη του Copernicus του 2018. Ο δικός μας χάρτης δέντρων μάς λέει τι φυτρώνει μέσα τους."],

  ["<h2>Where the data comes from</h2>", "<h2>Από πού προέρχονται τα δεδομένα</h2>"],
  ["<b>Weather:</b> Open-Meteo, a free weather service.", "<b>Καιρός:</b> Open-Meteo, μια δωρεάν υπηρεσία καιρού."],
  [`<b>Tree mix and tree cover:</b> our own tree map (2025), made from Copernicus Sentinel-2 satellite images,
        Copernicus land maps of 2024, Meta and WRI tree-height maps, and public GBIF tree records.`,
    "<b>Μείγμα και κάλυψη δέντρων:</b> ο δικός μας χάρτης δέντρων (2025), φτιαγμένος από δορυφορικές εικόνες Copernicus Sentinel-2, χάρτες κάλυψης γης Copernicus του 2024, χάρτες ύψους δέντρων των Meta και WRI, και δημόσιες καταγραφές δέντρων του GBIF."],
  ["<b>Forest squares:</b> the Copernicus forest map of Europe, from 2018.", "<b>Δασικά τετράγωνα:</b> ο δασικός χάρτης της Ευρώπης του Copernicus, του 2018."],
  ["<b>Heights and slopes:</b> the Copernicus height map of Europe.", "<b>Υψόμετρα και πλαγιές:</b> ο υψομετρικός χάρτης της Ευρώπης του Copernicus."],
  ["<b>Golden oak zone:</b> the rock map of the Geological Survey Department of Cyprus.",
    "<b>Ζώνη της λατζιάς:</b> ο γεωλογικός χάρτης του Τμήματος Γεωλογικής Επισκόπησης της Κύπρου."],
  ["<b>Burned forest:</b> EFFIS satellite fire maps, since 2018.", "<b>Καμένο δάσος:</b> δορυφορικοί χάρτες πυρκαγιών EFFIS, από το 2018."],
  ["<b>Nature reserves:</b> the European list of protected areas (EEA).", "<b>Φυσικά αποθέματα:</b> ο ευρωπαϊκός κατάλογος προστατευόμενων περιοχών (EEA)."],
  ["<b>Roads, tracks and the base map:</b> OpenStreetMap.", "<b>Δρόμοι, δασικοί δρόμοι και ο χάρτης υποβάθρου:</b> OpenStreetMap."],
  ["<b>Mushroom photos:</b> iNaturalist. Each photo shows its author and licence.",
    "<b>Φωτογραφίες μανιταριών:</b> iNaturalist. Κάθε φωτογραφία δείχνει τον δημιουργό και την άδειά της."],
  ["<b>Public records on the mushroom cards:</b> GBIF and iNaturalist (counts and links only).",
    "<b>Δημόσιες καταγραφές στις κάρτες μανιταριών:</b> GBIF και iNaturalist (μόνο αριθμοί και σύνδεσμοι)."],
  ["Weather update used:", "Ενημέρωση καιρού που χρησιμοποιήθηκε:"],

  ["<h2>The honest limits</h2>", "<h2>Τα όρια, με ειλικρίνεια</h2>"],
  [`<b>The weather is coarse.</b> The weather model works in squares about 9 km wide. We read it every 3 km,
        so squares next to each other on the weather replay often show the same weather. Rain in the mountains can be very different a few kilometres away.`,
    "<b>Ο καιρός δεν είναι λεπτομερής.</b> Το μοντέλο καιρού δουλεύει με τετράγωνα πλάτους περίπου 9 km. Εμείς το διαβάζουμε ανά 3 km, γι' αυτό γειτονικά τετράγωνα στην αναδρομή καιρού συχνά δείχνουν τον ίδιο καιρό. Η βροχή στα βουνά μπορεί να είναι πολύ διαφορετική λίγα χιλιόμετρα πιο πέρα."],
  [`<b>It shows conditions only.</b> A good square can still be empty.
        Good conditions do not mean mushrooms are there.`,
    "<b>Δείχνει μόνο συνθήκες.</b> Ένα καλό τετράγωνο μπορεί να είναι άδειο. Οι καλές συνθήκες δεν σημαίνουν ότι υπάρχουν μανιτάρια εκεί."],
  [`<b>Finds follow where people walk.</b> The past finds we tested with sit near paths, villages and
        the high Troodos, where people go. So the tests are a guide, not proof.`,
    "<b>Τα ευρήματα ακολουθούν τα μέρη όπου περπατά ο κόσμος.</b> Τα παλιά ευρήματα με τα οποία κάναμε τις δοκιμές βρίσκονται κοντά σε μονοπάτια, χωριά και στο ψηλό Τρόοδος, εκεί όπου πηγαίνει ο κόσμος. Γι' αυτό οι δοκιμές είναι οδηγός, όχι απόδειξη."],
  [`<b>The tree map is a best guess.</b> It often misses oak under pine, and new fires or clearings
        can make it out of date.`,
    "<b>Ο χάρτης δέντρων είναι εκτίμηση.</b> Συχνά δεν βλέπει τις βελανιδιές κάτω από τα πεύκα, και μετά από νέες πυρκαγιές ή αποψιλώσεις μπορεί να μην είναι πια ενημερωμένος."],
  ["Use the map to choose <b>where and when to look</b>. Never to decide <b>what to pick</b>.",
    "Χρησιμοποιήστε τον χάρτη για να διαλέξετε <b>πού και πότε να ψάξετε</b>. Ποτέ για να αποφασίσετε <b>τι θα μαζέψετε</b>."],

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

  ["<h2>Full credits and licences</h2>", "<h2>Όλες οι πηγές και οι άδειες</h2>"],
  ["<summary>Show the exact credit for each source</summary>", "<summary>Δείτε την ακριβή αναφορά για κάθε πηγή</summary>"],
  ['<div id="credits"><p>Loading…</p></div>', '<div id="credits"><p>Φορτώνει…</p></div>'],
  ["<summary>Show every mushroom photo credit</summary>", "<summary>Δείτε τα στοιχεία κάθε φωτογραφίας μανιταριού</summary>"],
  ["We only use photos with a CC0, CC BY, CC BY-SA or CC BY-NC licence.", "Χρησιμοποιούμε μόνο φωτογραφίες με άδεια CC0, CC BY, CC BY-SA ή CC BY-NC."],
  ['<ul id="photo-credits" class="credits"><li>Loading…</li></ul>', '<ul id="photo-credits" class="credits"><li>Φορτώνει…</li></ul>'],
];

export const HTML_EL = { both, index, about };
