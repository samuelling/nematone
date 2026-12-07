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
