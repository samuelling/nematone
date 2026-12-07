# Nematone

A plate of worms that sequences itself. *C. elegans* crawl, feed, lay eggs and get hunted by *Pristionchus pacificus*, and everything they do is played as music.

Live at **https://linglab.org/nematone/**

Tap a worm to follow it and hear it up close. Tap bare agar to drop a food lawn. The **Workshop** button opens the mixer, clocks, scale, ecology settings and MIDI out.

## How the plate plays

Each worm is one voice in an ensemble. Nothing is scripted: the arrangement is whatever the animals happen to do.

| What the worm does | What you hear |
| --- | --- |
| Forward / reverse / turn loop | A held note. Reversing bends it into tension (a step up, or a semitone down if it is an escape). Each turn moves the worm one seat along its chord: root, third, fifth, seventh, ninth. |
| Body wave (one bend each way per cycle) | Bass pluck. Dorsal bend = root, ventral bend = fifth. |
| AWC (food odour falling) | Shaker |
| AWA (food odour rising) | Woodblock |
| Gentle touch (ALM, AVM, PLM) | Hi-hat |
| Nose touch or bite (ASH) | Rim click, or a snare for a bite |
| Pharyngeal pumping | High grains, dense on food, sparse off it |
| Egg-laying active phase (HSN) | Kalimba figure on each vulval twitch, a bell for each egg |
| Roaming vs dwelling | Filter open vs closed |
| A hunter nearby | The worm's note ducks and wavers |
| Hunter | Low drone pulsed by its pharynx; brass stab on a bite |
| Caught in a fungal ring | One long held note that slowly decays |
| Food lawn | Sets the chord. Worms keep the chord of the last lawn they fed on. |
| Position on the plate | Stereo position |

The strip along the bottom is the score as it is written: state changes, bass, senses, eggs, hunters.

## What is real, and what is not

**From the animal**

- The forward → reverse → turn loop, with reversals a few seconds long and omega turns to the ventral side.
- Crawling by a body wave of roughly half a body length, about one cycle every two seconds when roaming.
- Roaming and dwelling as two long-lived states (serotonin from NSM holds a worm on food; PDF sends it roaming).
- Chemotaxis by both known strategies: reversing more often when food odour is falling, and steering gently up the gradient. A burst of turning just after leaving food.
- Nose touch and bites trigger an escape through ASH; gentle touch at the front reverses, at the rear speeds up.
- Pumping around four times a second on food, much slower off it, and suppressed during reversals.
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

Workshop → MIDI out. Channel 1 chord voices (held), 2 bass, 3 kalimba and bells, 4 hunter brass, 10 percussion (GM notes 37, 38, 42, 70, 76).

## Run it locally

No build step. Serve the folder and open it:

```
python3 -m http.server 8000
```

- `js/sim.js` the ecosystem (no DOM; runs in Node)
- `js/audio.js` the instruments and the mapping
- `js/render.js` the picture
- `js/main.js` the guided start, workshop and glue
