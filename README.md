# Nematone

A plate of worms that sequences itself. *C. elegans* crawl, feed, lay eggs and get hunted by *Pristionchus pacificus*, and everything they do is played as music.

Live at **https://linglab.org/nematone/**

Tap a worm to follow it and hear it up close. Tap bare agar to drop a food lawn. The **Workshop** button opens the mixer, clocks, scale, ecology settings and MIDI out.

## How the plate plays

Each worm is one voice in an ensemble. Nothing is scripted: the arrangement is whatever the animals happen to do.

| What the worm does | What it plays |
| --- | --- |
| Forward / reverse / turn loop | A held note. Reversing bends it into tension (a step up, or a semitone down if it is an escape) and brightens it. Each turn moves the worm one seat along its chord: root, third, fifth, seventh, ninth. |
| Body wave (one bend each way per cycle) | Bass note. Dorsal bend = root, ventral bend = fifth. The wave also animates the held note's timbre. |
| AWC (food odour falling) | Shaker |
| AWA (food odour rising) | Tick |
| Gentle touch (ALM, AVM, PLM) | Hat |
| Nose touch (ASH) | Knock |
| Pharyngeal pumping | Clocks an 8-step random loop per worm that slowly rewrites itself (a shift-register sequencer) |
| Egg-laying active phase (HSN) | A three-note figure on each vulval twitch, and one note for each egg |
| Roaming vs dwelling | Bright vs dark |
| A hunter nearby | The worm's note ducks and wavers |
| Hunter | A drone pulsed by its pharynx; a hit on each bite, a bigger one on a kill |
| Caught in a fungal ring | One long held note that slowly folds and decays |
| Food lawn | Sets the chord. Worms keep the chord of the last lawn they fed on. |
| Position on the plate | Stereo position |

## Two worlds

**Petri dish** — the lab: a flat agar plate with lawns, ring-forming fungus and hunters.

**In the wild** — everything *C. elegans* really lives on, in 3D, with the full life cycle. There are 29 homes to choose from, and the isopod carries the worms from one to the next:

| Group | Homes |
| --- | --- |
| Orchard | Apple, pear, plum, peach, cherry, fig, orange, grape |
| Garden | Tomato, pumpkin, butternut squash, courgette, strawberry, melon, potato |
| Hedgerow stems | Hogweed stem, butterbur stalk, comfrey stem, arum stem |
| Compost & forest floor | Compost heap, mushroom, leaf litter, rotten log |
| Animals | Snail, slug |
| Tropics | Banana, cacao pod, prickly pear, fallen flower |

Each home has its own shape, and the shape matters: stones, seeds and hollows are walls to steer around; a leaf is nearly a flat sheet; a stem is a long corridor. Size sets how many worms it holds and how long it feeds them (a cherry is spent in minutes, a compost heap lasts), and the reverb is sized to the home. Each home also says how well it is documented: wild *C. elegans* is known from it, it is the same kind of rot, or it is reported for tropical relatives. Sizes are not to scale.

The life cycle on every home:

1. A few dauers land. Bacteria bloom as the home rots.
2. The dauers find food and wake, grow, and self-fertilise. The population booms.
3. The reserve runs down and the blooms are grazed away. Crowded, hungry larvae seal themselves into dauers (a non-feeding, stress-proof stage). Starving adults age fast.
4. Dauers climb to the skin, stand on their tails and wave (nictation), waiting for a ride.
5. An isopod walks over the skin toward them; any nictating dauer it brushes climbs aboard. Its fourteen legs bring a beat.
6. It carries them to the next home, and the key moves up a fifth.

In 3D each worm undulates in its own bending plane and can roll that plane during a turn, as worms do in 3D gels (Bilbao et al., 2018). Drag to turn the home, tap a worm to follow it, tap empty space to drop a bloom. Dauers are silent; they rejoin the ensemble when they wake. In the Workshop you can pick any home, choose whether each ride ends on a new kind of home or the same kind, call an isopod, or move on at once.

Adding a home is one entry in `js/habitats.js`: a shape built from ellipsoids and tubes, optional solids, and a few numbers.

Ecology sources: Frézal & Félix, *C. elegans outside the Petri dish*, eLife 2015; Félix & Duveau, BMC Biology 2012; Schulenburg & Félix, *The natural biotic environment of Caenorhabditis elegans*, Genetics 2017; Petersen et al., BMC Ecology 2014.

The 3D world uses [three.js](https://threejs.org) (MIT), bundled in `js/vendor/`.

## Look

Night Print: a darkfield room with a cyanotype plate inside it. Worms are pale photogram silhouettes with a cyan bloom and long-exposure trails; every neuron shares one cyan hue and flares white when it fires; the hunter's ember is the only warm colour.

## Voicings

The mapping above never changes; the voicing picks the instruments that play it. Choose one in the guided start (tap to hear it) or switch live in the Workshop.

| Voicing | Held note | Bass | Percussion | Egg-laying | Hunter | Room |
| --- | --- | --- | --- | --- | --- | --- |
| **Rack** | Wavefolded triangle | Low-pass-gate pluck | Pinged filters, metal hat | Karplus-Strong string, modal resonator | Driven saws, filter zap | Tape echo, plate |
| **Glass** | Soft triangle and saw | Saw pluck | Soft noise and clicks | Kalimba, bells | Brass drone, stab | Long, gentle |
| **Chip** | Pulse waves, no glide | Console triangle | Lo-fi noise channel | Pulse lead, arpeggio | Pulse buzz, pitch sweeps | Dry |
| **Woodshop** | Reed with vibrato | Upright bass (plucked string) | Shaker, woodblock, clave, hand drum | Marimba, kalimba | Bowed strings, slap | Small room |
| **Gamelan** | Beating FM metal (ombak) | Low gong bars | Ceng-ceng, kendang | Saron, gong | Beating gong drone | Hall |
| **Nebula** | Slow FM drone | FM bass | Air and sub thumps | FM bells | Sub drone, swell | Huge, blurred |

Pelog, a five-note gamelan-like scale, is among the scales and suits the Gamelan voicing.

The strip along the bottom is the score as it is written: state changes, bass, senses, eggs, hunters.

## What is real, and what is not

**From the animal**

- The forward → reverse → turn loop, with reversals a few seconds long and omega turns to the ventral side.
- Crawling by a body wave of roughly half a body length, about one cycle every two seconds when roaming.
- Roaming and dwelling as two long-lived states (serotonin from NSM holds a worm on food; PDF sends it roaming).
- Chemotaxis by both known strategies: reversing more often when food odour is falling, and steering gently up the gradient. A burst of turning just after leaving food.
- Nose touch and bites trigger an escape through ASH; gentle touch at the front reverses, at the rear speeds up.
- Pumping around four times a second on food, much slower off it, and suppressed during reversals.
- Reproduction by self-fertilising hermaphrodites: no males needed. Eggs hatch while the plate is under its worm cap.
- Egg-laying as a two-state clock: long quiet phases and short active ones switched on by HSN, more likely with more eggs in the uterus and on food. At the "real" life-clock setting the quiet phase averages 20 minutes.
- *Pristionchus* biting adult *C. elegans* (which then leave the lawn) and killing larvae; worms avoiding the hunter on contact and nearby.
- Ring-forming fungi that snare nematodes, and touch-triggered escape from the rings.
- The neuron names, their rough positions in the body, and what each is known for.

**Invented or simplified**

- Neuron brightness is read off the behavioural state. It is not computed from the connectome, and no model yet can do that faithfully.
- Encounters (touch, bites, traps) are rules with probabilities.
- Hatching, growth and lifespan are compressed by the life clock so a generation fits in a sitting.
- Hunters are immune to the fungus and do not breed, to keep the piece stable.
- Every pitch, scale and timbre choice.

## Natural selection

Wild *C. elegans* are almost entirely self-fertilising, and a food patch is usually settled by a few individuals, so a colony is a handful of clones competing ([Richaud et al. 2018](https://doi.org/10.1534/genetics.117.300564)). Nematone works the same way. Each founder starts a line. An egg inherits its one parent's traits; newcomers (+ Worm, or riders into a new home) bring new lines. Nothing in the code says which trait values are best. A line spreads if it leaves more surviving young.

| Trait | What it does here | Grounding |
| --- | --- | --- |
| Body size | Larger bodies take longer to develop, so spend longer as vulnerable larvae, but lay eggs faster once adult and cost more to run | A classic life-history trade-off; adult size and fecundity vary together among wild strains ([Andersen et al. 2014](https://doi.org/10.1371/journal.pgen.1004156)). The sizes of the effects are assumed |
| Speed | Faster crawling; costs energy by the square of speed | At a nematode's scale drag is viscous, so the power to swim or crawl rises with speed squared. Wild isolates differ in speed ([Barlow et al. 2022](https://doi.org/10.1038/s42003-022-03206-1)) |
| Caution | How much each bite teaches: wary lines learn to avoid a hunter's lawn after fewer bites | Bitten worms do learn ([Pribadi et al. 2023](https://doi.org/10.7554/eLife.83957); [Quach et al. 2025](https://doi.org/10.7554/eLife.98262)); heritable differences in how fast are assumed |
| Roaming | Roamers leave lawns and search wider; dwellers stay and feed more efficiently | Wild strains differ in how readily they leave food ([Bendesky et al. 2011](https://doi.org/10.1038/nature09821)); the sizes of the effects are assumed |

**Food** matters through hunger. A worm with an empty gut stops growing and stops making eggs; hunger does not kill. A larva that hatches with no food stops where it is (L1 arrest) and lives about as long as an adult would ([Baugh 2013](https://doi.org/10.1534/genetics.113.150847)). A larva that is eating weighs crowding, sensed through the pheromone every worm gives off, against food, and when the plate is crowded enough it becomes a dauer: sealed, non-feeding, barely ageing (Golden & Riddle 1984, *Dev Biol* 102:368). A dauer wakes when it finds good food and the crowd has thinned, weighing the two again ([Zhang et al. 2024](https://doi.org/10.1073/pnas.2405391121)). The dish and the wild homes both have dauers.

**The hunters.** *Pristionchus pacificus* comes in two mouth forms, fixed as it develops. Only the wide-mouthed (eurystomatous) form kills; the narrow-mouthed form only grazes ([Wilecki et al. 2015](https://doi.org/10.1242/jeb.118620)). On lab plates 70 to 90% develop the wide mouth, more when they grow up hungry ([Werner et al. 2017](https://doi.org/10.1038/s41598-017-07455-7)); here it is 80%, 92% when food is scarce. Hunters prefer bacteria to prey, so each takes a lawn, grazes it and keeps it until it is grazed out. An adult worm on its lawn rouses it to patrol the edge. It bites on contact and never gives chase ([Quach & Chalasani 2022](https://doi.org/10.1016/j.cub.2022.02.033)).

- **Who gets bitten.** Adults are bitten to defend the food: hardly at all off a lawn, most on a thin one, less on a rich one. Larvae are bitten as prey: most where there is no food, less as it gets plentiful. These shapes are from Quach & Chalasani; the paper gives the values only in a figure, so the numbers are mine.
- **Who dies.** A larva of any stage, L1 to L4, dies of a bite about 45% of the time; adults are protected by a thicker cuticle and almost never die ([Wilecki et al. 2015](https://doi.org/10.1242/jeb.118620) measured about 35% of bites killing L1s, with no change through L4; Quach & Chalasani found larvae usually die of one bite). Dauers are bitten but not eaten.
- **What an adult does about it.** A bitten adult escapes; about two bites in three drive it off the lawn, and it goes back a few minutes later. Hours of bites teach it: it starts feeding from the rim with only its head in the lawn, lays more of its eggs off the lawn (about 20% normally, about 70% once it has learned), and goes warily into any lawn it meets. The memory fades over about a day ([Pribadi et al. 2023](https://doi.org/10.7554/eLife.83957); [Quach et al. 2025](https://doi.org/10.7554/eLife.98262)). It does not avoid a hunter it has never been bitten by; that too is from the papers.

**Hunters breed too.** *P. pacificus* is also a self-fertilising hermaphrodite, and a less fertile one: in culture each lays about 270 eggs, yielding about 115 young, first reproduces at about 65 hours and lives about 22 days ([Gilarte et al. 2015](https://doi.org/10.1371/journal.pone.0134105)). Here adult hunters lay eggs at about 0.4 of the worms' rate when fed, mostly on bacteria, since a lawn feeds them better than prey does. Their eggs hatch a little later, because *Pristionchus* hatches a stage later. Juveniles only graze; each settles its mouth form as it matures, more often wide when it grew up hungry or among many adult hunters ([Werner et al. 2018](https://doi.org/10.1016/j.isci.2018.11.027)). Young hunters crowded for the lawns there are turn dauer and crawl away, which holds a plate at about two hunters per lawn. Hunters never attack their own young: *P. pacificus* recognises its own line and does not eat it ([Lightfoot et al. 2019](https://doi.org/10.1126/science.aav9856)), and every hunter here is one line. Old hunters die. "+ Hunter" brings an adult in from outside; the Invisible Hands `hunters` control, while a remote hand holds it, still sets the count directly and so overrides breeding.

**The life clock.** A real generation takes about three and a half days; here it takes minutes, while worms still crawl at their real pace. So a lifetime holds far fewer encounters than a real one. To make up for that, one contact on screen stands for several real ones, more the faster the life clock runs. This cannot fully make up for it at 20×, where the hunters still count for less; plate speed scales everything together and has no such distortion.

**Workshop → Evolution** shows each trait's colony average and spread since founding, how many founding lines survive, and two settings:

- **Food**: scarce, plenty, rich.
- **New mutations**: None (the realistic setting: over a few dozen generations real change comes from which lines win), or Slow / Fast, which add variation at every birth far quicker than real mutation so traits keep moving.

What the model actually does. I tested each trait head to head: two versions of one trait (turned up and turned down) in equal numbers, 12 plates of 24 worms, 90 minutes at the default life clock. The numbers are the turned-up version's share of the colony at the end; 50% means no selection, and the uncertainty is about ±8 to 10 points.

| Trait (turned up) | Plenty, no hunters | Plenty, 2 hunters | Scarce, no hunters | Scarce, 2 hunters |
| --- | --- | --- | --- | --- |
| Large body | 29% | 19% | 37% | 16% |
| Fast | 55% | 13% | 39% | 21% |
| Wary | 47% | 39% | 54% | 46% |
| Roamer | 40% | 35% | 31% | 36% |

- Hunters select hard against speed and against large bodies. Every larval stage can now be killed, so what counts is how long a line spends as larvae; big bodies develop more slowly. Fast worms burn more and meet more patrolled edges.
- Without hunters, speed is neutral when food is plentiful and costly when it is scarce.
- Dwellers beat roamers throughout.
- Caution makes no measurable difference: what a wary worm saves in bites it loses in feeding from the rim.
- Colonies of 10 or so are dominated by chance. That is true of real ones too.


What is still not nature's:

- **The ceiling.** A real worm lays about 300 eggs. The dish shows a dozen or two worms, so most eggs here are never allowed to hatch ("Most worms" sets that ceiling). Crowding now sends larvae into dauer well before the ceiling, but the ceiling still culls most eggs at random. That is roughly neutral between lines, as real overcrowding mostly is, but it is a device.
- **Rates in figures.** Bite probabilities per encounter, how long a bitten worm waits before going back, and how fast learning builds are my readings of the papers' descriptions, not their figure values.
- **Trait effect sizes** are assumed throughout.
- **Food is a miniature.** Lawns regrow and are topped up; a real plate is eaten out once.

*Pristionchus* shares rotting fruit, stems and compost with *Caenorhabditis* ([Félix et al. 2018](https://doi.org/10.1371/journal.pone.0200851)), so hunters turn up in those homes. They are not known from snails or slugs, where *C. elegans* is a gut passenger ([Petersen et al. 2015](https://doi.org/10.1186/s12898-015-0050-z)), so the snail and slug homes have none.

## Invisible Hands

Nematone speaks [Invisible Hands](https://linglab.org/invisiblehands/), so another app (MEGA·CV, the console, any of the others) can turn its controls over the internet, and can use the plate as a modulation source. Nothing connects until you join a room: open the **Hands** badge at the top right, or Workshop → Invisible Hands, or load the page with `?room=<code>`. Controls that can be moved remotely carry the small hand mark.

Every value on the wire is 0..1. The ids below are fixed; saved patches in other apps depend on them.

| Control | id | What 0..1 means |
| --- | --- | --- |
| Plate speed | `speed` | 0.25× to 4×, exponential (0.5 = 1×) |
| Life clock | `lifeClock` | 1× to 20× life speed, exponential |
| Tempo | `tempo` | 60 to 150 bpm |
| Voicing | `voicing` | six equal steps: Rack, Glass, Chip, Woodshop, Gamelan, Nebula |
| Scale | `scale` | five equal steps: Tidepool, Daybreak, Ember, Lantern, Pelog |
| Layer levels | `level-pad` `level-bass` `level-perc` `level-pump` `level-egg` `level-pred` | 0 to 1 (the master volume is not offered) |
| Echo | `echo` | tape-echo feedback, 0.5 = the voicing's own setting |
| Space | `space` | reverb amount, 0.5 = the voicing's own setting |
| Hunters | `hunters` | 0 to 4 *Pristionchus*, arriving or leaving one at a time |
| Food supply | `food` | scarce to rich, exponential (0.5 is about plenty) |
| Zoom | `zoom` | dish: 1× to 3×; wild: far to close |
| Spin | `spin` | wild only: orbit speed and direction, 0.5 = still |
| Drop food | `feed` | trigger: a lawn or bloom somewhere new |
| Add a worm | `worm` | trigger |
| Visitor | `visitor` | trigger: a ring-trap fungus in the dish, the isopod in the wild |
| Follow the next worm | `follow` | trigger: steps the close-up through the worms, then lets go |
| Next home | `moveOn` | trigger, wild only: everyone seals up and rides on |

Triggers fire when the value rises past 0.5. Switching worlds, picking a home, new plate and the clear buttons are left out on purpose: a stray LFO should not be able to wipe the colony.

| Output | id | |
| --- | --- | --- |
| Population | `population` | live worms against the ceiling |
| Food left | `food` | lawns standing in the dish; the home's reserve in the wild (a slow ramp down over each home) |
| Threat | `threat` | the most frightened worm |
| Hunt | `hunt` | the keenest hunter |
| Worms reversing | `reversing` | fraction backing up: jumps on touch and attack |
| Worms dwelling | `dwelling` | fraction grazing rather than roaming |
| Body wave | `wave` | one worm's undulation (the one in the close-up, else the first): a living LFO that stalls, reverses and speeds up |
| Egg-laying | `laying` | high while any worm is in an active egg-laying bout |
| Bite | `bite` | jumps to 1 on a bite and decays in about half a second |
| Dauers | `dauers` | fraction of the colony sealed up |
| Evolved traits | `trait-size` `trait-speed` `trait-caution` `trait-roam` | the colony's average for each inherited trait; 0.5 is the average wild type. Very slow CVs |

To try it: open `https://linglab.org/nematone/?room=<code>` and `https://linglab.org/invisiblehands/console/?room=<code>` with the same code. For a local relay, add `&relay=ws://localhost:8787`. The library is vendored unchanged at `js/vendor/invisible-hands.js`.

## Invisible Dongles

The Workshop's **Dongles** section lets instruments from other apps play the worms ([Invisible Dongles](https://linglab.org/invisibledongles/)). Chord voices, body-wave bass, egg-laying and the hunters' bites can each hand their notes to one of the sealed instrument dongles: the glass harp, Acoustic, Frisky or Orbitakt. These are the same notes MIDI out sends on channels 1 to 4. The chord voices hold one note per worm (counted, so two worms on the same note keep it held until both move on), so a sustaining instrument keeps a glass singing for each worm. A dongle plays into its part's own bus through a fixed trim (`DG_TRIM` in `js/audio.js`), so the part's level, echo and reverb still apply. Hunters still drone with their own sound; only the bites move. An effect chain (crest, pitch, robot voice, scratch, any order) sits after the master compressor.

The dongles load from `/invisibledongles/` on the same site (`?dongles=<base>` points elsewhere), sealed only; only their manifests load at first, and each sound engine loads when it is first used. If the site can't be reached in five seconds the section hides and the plate sounds as before. Choices are saved with the rest of the settings; `?dg-pad=glass&dg-bass=frisky&fx=crest` sets them in a link. Every dongle knob is on Invisible Hands (`glass-…`, `frisky-…`, `crest-…` and so on).

## MIDI out

Workshop → MIDI out. Channel 1 chord voices (held), 2 bass, 3 egg-laying, 4 hunters, 10 percussion (GM notes 37, 38, 42, 70, 76).

## Run it locally

No build step. Serve the folder and open it:

```
python3 -m http.server 8000
```

- `js/sim.js` the dish ecosystem and the worm (no DOM; runs in Node)
- `js/habitats.js` the catalogue of wild homes and their shapes (runs in Node)
- `js/sim3d.js` the wild: 3D worms and the life cycle on any home (runs in Node)
- `js/render3d.js` the wild in 3D
- `js/audio.js` the instruments and the mapping
- `js/render.js` the picture
- `js/main.js` the guided start, workshop and glue

## Balancing

Every instrument in every voicing was measured at the same nominal gain in a headless browser and given a trim (`TRIM` in `js/audio.js`) so that switching voicings keeps the overall level roughly steady.
