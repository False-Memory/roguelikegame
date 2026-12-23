# Item icons

The illustrations are 96 × 96 lossless WebP textures. The [contact sheet](item-icons-contact-sheet.webp) shows the base and wider arsenal, boons, and gear at the same scale.

| Catalog group | Icons |
| --- | ---: |
| Weapons | 38 |
| Passives | 27 |
| Inscriptions | 10 |
| Unions | 38 |
| Boons | 3 |
| Gear slot fallbacks | 4 |
| Named base gear | 16 |
| Named unique gear | 8 |

Use `ItemIcons.catalog(id)` for an art, union, or boon ID from `FightData`. Use `ItemIcons.gear(item)` with the saved gear dictionary. Gear tries the slot’s unique ID first, then the saved base name within the slot, then the slot fallback texture. Both methods return `Texture2D` or `null`, so the caller can retain its glyph for unknown entries. Tier and rarity can be drawn as UI overlays.

```gdscript
var card_art: Texture2D = ItemIcons.catalog("sword")
var equipped_art: Texture2D = ItemIcons.gear({"slot": "robe", "unique": "phoenix"})
```

`GODOT=/path/to/godot-4.8 node tests/godot/run.cjs items` checks that every live catalog entry resolves to its own texture, all icons have the expected dimensions, and unknown IDs fall back as documented. The test also checks for unused files in both icon folders. The WebP textures are discovered through Godot's resource loader, including in exports.

## Artwork prompts

The artwork was generated with built-in ImageGen as ten sheets, then cropped into individual textures. These are the prompts in source sheet order.

### Sheet 1

Use case: stylized-concept. Generate ONE square seamless-layout sprite atlas containing exactly 4 columns by 4 rows (16 separate game inventory portraits), equal square cells at 25% intervals, zero margins or gutters and no borders. Sworn to the End wuxia, ink-painted dark charcoal-indigo square grounds, bold individually readable painted silhouettes, antique brass, jade and cinnabar, cream glints, subtle paper grain. No text, numbers, lettering, watermark or UI. Each motif centered in its own cell with at least 12% inset on every side, absolutely no crossover. Exact order left to right: row 1 jade jian sword; open pale silk folding fan with pink petals; long gold sun staff; two crossed daggers. Row 2 dark wooden guqin zither; pointed calligraphy brush with viscous ink; heavy ring-backed dao with brass rings; blue ghost sword with wispy aura. Row 3 swirling red silk ribbon; boot striking cracked mountain rock; two mirrored hooded shadow figures; domed jade handbell. Row 4 three airborne throwing knives; open palm emitting violet lightning; amber double wine gourd on fire; red tasselled dragon spear.

### Sheet 2

Use case: stylized-concept. ONE square sprite atlas, exact 4 by 4 regular grid, 16 equal square cells at 25% intervals, zero margins, gutters or visible borders. Sworn to the End wuxia inventory icon art. Ink-painted dark charcoal-indigo grounds with individually bold silhouettes, antique brass, jade, cinnabar, cream glints, subtle paper grain. No text, numbers, watermark or UI. Each motif centered with at least 12% inset on every side and absolutely no crossover. Exact order left to right. Row 1: gold paper talisman with cinnabar marks; iron meteor ball and chain; white tiger fang on red cord; brass fist framed by thunder. Row 2: three swords falling point-down through rain; dew bead on green herb; white mist curling around jade orb; craggy mountain with a silhouette in rooted stance. Row 3: swallow diving with long ribbons; unrolled scholar's bamboo book; octagonal purple spirit seal pendant; dark iron lamellar shirt. Row 4: blood-red lotus in black pool; golden eagle eye with brow feathers; jade round shield with concentric qi rings; silk spool with a needle.

### Sheet 3

Use case: stylized-concept. ONE square sprite atlas, exact 4 by 4 regular grid, 16 equal square cells at 25% intervals, zero margins, gutters or visible borders. Sworn to the End wuxia inventory icon art. Ink-painted dark charcoal-indigo grounds with individually bold silhouettes, antique brass, jade, cinnabar, cream glints, subtle paper grain. No text, numbers, watermark or UI. Each motif centered with at least 12% inset on every side and absolutely no crossover. Exact order left to right. Row 1: dancer's red shoes with rhythmic arcs; gold pagoda bell inside golden armor halo; crimson assassin crosshair on black mask; vermillion flame scroll. Row 2: pale blue frost scroll with snowflake; violet lightning scroll; jade serpent coiled on dark scroll; ivory wind spiral on turquoise scroll. Row 3: jade needle and taut bright thread; pink plum-blossom paper parasol; iron lantern shining warm sunlight; three dark hooked shrike thorns. Row 4: three glowing amber sound rings above string; pale blue hemispheric dome with extinguished arrow; smooth water and single round meditation stone; open cinnabar brush ring.

### Sheet 4

Use case: stylized-concept. ONE square sprite atlas, exact 4 by 4 regular grid, 16 equal square cells at 25% intervals, zero margins, gutters or visible borders. Sworn to the End wuxia inventory icon art. Ink-painted dark charcoal-indigo grounds with individually bold silhouettes, antique brass, jade, cinnabar, cream glints, subtle paper grain. No text, numbers, watermark or UI. Each motif centered with at least 12% inset on every side and absolutely no crossover. Exact order left to right. Row 1: court verdict scroll with red seal; black carved inkstone with full ink well; stone ram head charging and kicking dust; raised dao catching a glint at its edge. Row 2: ochre escort pennant on pole; flexed steel nine-section whip; pointed rope dart on bundled tan rope; three white crane feathers in a volley. Row 3: two round spinning gold cymbals; bronze incense censer trailing smoke; two hooked Chinese swords crossed; square green mountain stamp. Row 4: diamond-shaped red paper kite; red barrel war drum with beaters; ice blue needles with plum blossoms; jade tortoise with misty breath.

### Sheet 5

Use case: stylized-concept. ONE square sprite atlas, exact 4 by 4 regular grid, 16 equal square cells at 25% intervals, zero margins, gutters or visible borders. Sworn to the End wuxia inventory icon art. Ink-painted dark charcoal-indigo grounds with individually bold silhouettes, antique brass, jade, cinnabar, cream glints, subtle paper grain. No text, numbers, watermark or UI. Each motif centered with at least 12% inset on every side and absolutely no crossover. Exact order left to right. Row 1: ancient pine roots in stone; ox head silhouette with a flexed red muscle knot; wolf jaws and crescent moon; red acupuncture energy channels on torso mannequin. Row 2: white crane stepping through water; stepping stones tracing a winding path; deep red hand scroll with blood droplets; ochre bound book split by rocky earth. Row 3: indigo folded scripture with silver moon crescent; green scripture with pale ghost flame; black embroidered manuscript veiled in purple shadow; ginseng root with red berries. Row 4: silk jade-green drawstring pouch with coins; faceted glowing blue spirit stone; square red knotted paper equipment charm; folded blue martial robe.

### Sheet 6

Use case: stylized-concept. ONE square sprite atlas, exact 4 by 4 regular grid, 16 equal square cells at 25% intervals, zero margins, gutters or visible borders. Sworn to the End wuxia inventory icon art. Ink-painted dark charcoal-indigo grounds with individually bold silhouettes, antique brass, jade, cinnabar, cream glints, subtle paper grain. No text, numbers, watermark or UI. Each motif centered with at least 12% inset on every side and absolutely no crossover. Exact order left to right. Row 1: pair of black cloth martial boots; circular jade pendant on braided red necklace; massive bronze bell wrapped in forked lightning; blue flame blossoming from floating talisman. Row 2: halberd sweeping ivory crescent through cracked stone; iron hammers and throwing blades in circular vortex; spiral of many swords over dark jade; vermilion phoenix with a curled train of fire. Row 3: vertical shaft of yellow sunlight over gold disk; black dagger in front of a red solar eclipse; crossed needles with luminous geometric woven threads; two pink and crimson parasols amid falling plum petals. Row 4: armored figure carrying a wall of sunshine; dark thorn brambles exploding into knives; jade mountain over blue river with suspended music rings; blue dome filled with reflected concentric echoes.

### Sheet 7

Use case: stylized-concept. ONE square sprite atlas, exact 4 by 4 regular grid, 16 equal square cells at 25% intervals, zero margins, gutters or visible borders. Sworn to the End wuxia inventory icon art. Ink-painted dark charcoal-indigo grounds with individually bold silhouettes, antique brass, jade, cinnabar, cream glints, subtle paper grain. No text, numbers, watermark or UI. Each motif centered with at least 12% inset on every side and absolutely no crossover. Exact order left to right. Row 1: wide black ink wave trapped in brush circle; court ledger opens in sweeping black and scarlet; nine-ring dao charging through golden blade crescents; ringed dao barring a stone pass gate. Row 2: golden braided cord loops around emerald dragon silhouette; flock of white cranes sweeping up to blue sky; temple bells and cymbals surrounded by thunder; gray ashes and wispy incense around a square seal. Row 3: twin hook swords spinning with blades whirling; blue frozen forked lightning bolt; white crane wing behind downward sword; bright spirit blade rising beside flying jade kite. Row 4: silk fan dancing with coral paper kite; red ribbon winding around a segmented chain; golden staff striking red temple drum; mountain peaks breaking from a great square green seal.

### Sheet 8

Use case: stylized-concept. ONE square sprite atlas, exact 4 by 4 regular grid, 16 equal square cells at 25% intervals, zero margins, gutters or visible borders. Sworn to the End wuxia inventory icon art. Ink-painted dark charcoal-indigo grounds with individually bold silhouettes, antique brass, jade, cinnabar, cream glints, subtle paper grain. No text, numbers, watermark or UI. Each motif centered with at least 12% inset on every side and absolutely no crossover. Exact order left to right. Row 1: paired hook swords flanked by black dagger silhouettes; purple shadow figure with swarm of throwing knives; brown guqin crossed in front of a golden drum; small bronze cymbals framed by bright expanding chord rings. Row 2: ink brush painting a red paper talisman; black ink circle around green stone stamp; nine brass rings and a dao crossing red war drum; dragon spear as a charging dragon head. Row 3: empty dark charcoal square; empty dark charcoal square; empty dark charcoal square; empty dark charcoal square. Row 4: empty dark charcoal square; empty dark charcoal square; empty dark charcoal square; empty dark charcoal square.

### Sheet 9

Use case: stylized-concept. ONE sprite atlas of EXACT 4 columns by 2 rows, landscape canvas precisely 2:1, eight equal square cells at regular intervals, no gutters, borders or margins. Sworn to the End wuxia inventory gear. Ink-painted dark charcoal-indigo grounds, clearly readable painted silhouettes, brass, jade, cinnabar, ivory glints, subtle paper grain. No text, numbers, lettering, watermark or UI. Each motif centered inside its cell with at least 12% inset on every side. Exact order LEFT TO RIGHT: top row 1 jade dragon-whisker tassel with pale-green cords; 2 dark bronze heart-shaped charm radiating hot embers; 3 luxurious vermilion layered robe with a curved phoenix feather motif; 4 black and teal tortoiseshell vestment with brass trim. Bottom row 1 pair of indigo martial boots above white cloud swirls; 2 pair of plum boots with white feather wing shapes around the heels; 3 golden toad pendant with hole and red hanging cord; 4 ornate pale silver crescent locket with blue moonstone.

### Sheet 10

Use case: stylized-concept. A square 4 × 4 wuxia inventory atlas based on the painted charcoal-indigo ground and antique accents of the Phoenix Robe illustration. Keep every item within its cell and omit text and borders. Row 1 shows a red silk tassel, a patinated bronze charm, an orange tiger-face talisman and a pink lotus token. Row 2 shows a coarse oatmeal hemp robe, a gold-embroidered indigo silk robe, a bronze scale vest and a saffron monk’s habit. Row 3 shows woven straw sandals, blue-gray cloth boots, pale cyan wind boots and tawny deer-hide boots. Row 4 shows a carved emerald jade pendant, an ivory bone amulet, dark red wooden prayer beads and a hinged silver moon locket.
