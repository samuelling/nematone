// Optional MIDI out, so the plate can sequence hardware.
//   ch 1  chord voices (held notes, one per worm)
//   ch 2  body-wave bass
//   ch 3  kalimba and bells (egg-laying)
//   ch 4  hunter brass
//   ch 10 sensory percussion (GM drum notes)

export class MidiOut {
  constructor() {
    this.access = null;
    this.port = null;
  }

  get supported() { return !!navigator.requestMIDIAccess; }

  async enable() {
    if (!this.supported) return [];
    if (!this.access) this.access = await navigator.requestMIDIAccess();
    return this.outputs();
  }

  outputs() {
    return this.access ? [...this.access.outputs.values()] : [];
  }

  select(id) {
    this.allOff();
    this.port = this.outputs().find((o) => o.id === id) || null;
  }

  on(ch, note, vel) {
    if (this.port) this.port.send([0x90 | (ch - 1), note & 127, Math.round(vel * 127)]);
  }

  off(ch, note) {
    if (this.port) this.port.send([0x80 | (ch - 1), note & 127, 0]);
  }

  note(ch, note, vel, dur, delayMs = 0) {
    if (!this.port) return;
    const t = performance.now() + Math.max(0, delayMs);
    this.port.send([0x90 | (ch - 1), note & 127, Math.round(vel * 127)], t);
    this.port.send([0x80 | (ch - 1), note & 127, 0], t + dur * 1000);
  }

  allOff() {
    if (!this.port) return;
    for (let ch = 0; ch < 16; ch++) this.port.send([0xb0 | ch, 123, 0]);
  }
}
