import { mkdirSync, writeFileSync } from 'node:fs';

const output = new URL('../public/audio/', import.meta.url);
const sampleRate = 22050;
const chords = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]];
const frequency = note => 440 * 2 ** ((note - 69) / 12);
const sine = (hz, time) => Math.sin(2 * Math.PI * hz * time);
const envelope = (time, length) => Math.min(1, time / .015, (length - time) / .12);

mkdirSync(output, { recursive: true });
for (const [name, bpm, energy] of [['weekend', 92, .6], ['desk-break', 106, .8], ['incline', 126, 1]]) {
  const beat = 60 / bpm;
  const count = Math.floor(beat * 16 * sampleRate);
  const wave = Buffer.alloc(44 + count * 2);
  wave.write('RIFF');
  wave.writeUInt32LE(wave.length - 8, 4);
  wave.write('WAVEfmt ', 8);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(sampleRate, 24);
  wave.writeUInt32LE(sampleRate * 2, 28);
  wave.writeUInt16LE(2, 32);
  wave.writeUInt16LE(16, 34);
  wave.write('data', 36);
  wave.writeUInt32LE(count * 2, 40);

  for (let index = 0; index < count; index++) {
    const time = index / sampleRate;
    const beatIndex = Math.floor(time / beat);
    const step = time % (beat / 2);
    const pulse = time % beat;
    const chord = chords[Math.floor(beatIndex / 4)];
    const note = chord[[1, 2, 3, 2, 1, 3, 2, 3][Math.floor(time / (beat / 2)) % 8]];
    const pluck = (sine(frequency(note), step) + .23 * sine(2 * frequency(note), step))
      * envelope(step, beat / 2) * Math.exp(-6 * step) * .17;
    const bass = sine(frequency(chord[0]), pulse) * envelope(pulse, beat) * .12;
    const drum = sine(54, pulse) * Math.exp(-34 * pulse) * Math.min(1, pulse / .006) * .16 * energy;
    wave.writeInt16LE(Math.round((pluck + bass + drum) * 32767), 44 + 2 * index);
  }
  writeFileSync(new URL(`review-${name}.wav`, output), wave);
}
