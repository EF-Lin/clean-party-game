export const arrangements = {
  study: { title: "聖誕研究室", detail: "搖擺節奏、像素琴聲與鈴鐺", bpm: 112 },
  explore: { title: "地質探勘", detail: "輕快撥弦、口琴音色與手鼓", bpm: 132 },
  farewell: { title: "退休片尾", detail: "慢板鋼琴，留一點夜風", bpm: 76 },
} as const;

export type Arrangement = keyof typeof arrangements;
type Voice = "chip" | "bell" | "pluck" | "reed" | "piano" | "bass" | "drum";
type MelodyNote = readonly [beat: number, pitch: number, length: number];

// 八小節共用同一段旋律。音高使用 MIDI 編號，時間以拍為單位。
const melody: readonly MelodyNote[] = [
  [0,67,.7],[1,69,.4],[1.5,72,.4],[2,74,.8],[3,72,.7],
  [4,69,.7],[5,65,.45],[5.5,67,.4],[6,69,1.65],
  [8,67,.7],[9,69,.4],[9.5,72,.4],[10,74,.8],[11,76,.7],
  [12,74,.7],[13,72,.45],[13.5,69,.45],[14,67,1.65],
  [16,69,.7],[17,72,.4],[17.5,76,.45],[18,77,.85],[19,76,.75],
  [20,74,.7],[21,72,.45],[21.5,69,.45],[22,67,1.65],
  [24,65,.8],[25,67,.8],[26,69,.42],[26.5,72,.42],[27,74,.8],
  [28,72,3.5],
];
const chords = [
  [48,55,59,64], [45,52,55,60], [50,57,60,65], [43,53,57,62],
  [45,52,55,60], [40,55,59,62], [43,53,57,62], [48,55,59,64],
] as const;

type Sound = { start: number; pitch: number; length: number; gain: number; voice: Voice };
const voices: Record<Voice, { wave: OscillatorType; attack: number; tail: number; overtone?: number }> = {
  chip: {wave:"square", attack:.008, tail:.054},
  bell: {wave:"sine", attack:.01, tail:.5, overtone:2.74},
  pluck: {wave:"triangle", attack:.008, tail:.15, overtone:2},
  reed: {wave:"triangle", attack:.035, tail:.085, overtone:3},
  piano: {wave:"sine", attack:.008, tail:.42, overtone:2},
  bass: {wave:"sine", attack:.016, tail:.12},
  drum: {wave:"sine", attack:.006, tail:.11},
};

function score(arrangement: Arrangement): Sound[] {
  const seconds = 60 / arrangements[arrangement].bpm;
  const notes: Sound[] = [];
  const add = (at: number, pitch: number, length: number, gain: number, voice: Voice) => {
    const swing = arrangement === "study" && at % 1 === .5 ? .16 : 0;
    notes.push({start:(at+swing)*seconds, pitch, length:length*seconds, gain, voice});
  };
  for (const [at, pitch, length] of melody) {
    if (arrangement === "study") {
      add(at, pitch, length*.82, .037, "chip");
      if (at % 2 === 0) add(at, pitch+12, .23, .030, "bell");
    } else if (arrangement === "explore") {
      add(at, pitch, length*.9, .086, "reed");
    } else {
      add(at, pitch, length, .097, "piano");
      if (at % 2 === 0) add(at+.04, pitch-12, length*.8, .027, "piano");
    }
  }
  chords.forEach(([bass, ...chord], bar) => {
    const at = bar*4;
    if (arrangement === "study") {
      [bass,bass+7,bass+12,bass+7].forEach((pitch, i) => add(at+i, pitch, .65, .082, "bass"));
      [1,2.5,3.5].forEach(beat => chord.forEach(pitch => add(at+beat, pitch, .28, .029, "pluck")));
    } else if (arrangement === "explore") {
      [0,2].forEach(beat => add(at+beat, bass, .73, .080, "bass"));
      [0,.5,1.5,2,2.5,3.5].forEach((beat, i) => add(at+beat, chord[i%3], .44, .069, "pluck"));
      [0,1,2.5,3].forEach((beat, i) => add(at+beat, i%2 ? 48 : 36, .09, i%2 ? .045 : .076, "drum"));
    } else {
      [bass-12,...chord].forEach((pitch, i) => add(at+i*.55, pitch, 2.5-i*.36, i ? .036 : .074, "piano"));
    }
  });
  return notes;
}

/** 取樣點直接排在音訊時間軸上，避免畫面掉格拉亂節拍。 */
export function renderTheme(
  context: BaseAudioContext,
  output: AudioNode,
  arrangement: Arrangement,
  startAt = context.currentTime + .06,
) {
  const duration = 32 * 60 / arrangements[arrangement].bpm + .65;
  if (arrangement === "farewell") {
    const wind = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = wind.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const level = context.createGain();
    source.buffer = wind;
    source.loop = true;
    filter.type = "lowpass";
    filter.frequency.value = 380;
    level.gain.setValueAtTime(0, startAt);
    level.gain.linearRampToValueAtTime(.065, startAt + 2);
    level.gain.setValueAtTime(.065, startAt + duration - 2);
    level.gain.linearRampToValueAtTime(0, startAt + duration);
    source.connect(filter).connect(level).connect(output);
    source.start(startAt);
    source.stop(startAt + duration);
  }
  for (const note of score(arrangement)) {
    const voice = voices[note.voice];
    const start = startAt + note.start;
    const release = start + note.length;
    const end = release + voice.tail;
    const pitch = 440 * 2 ** ((note.pitch - 69) / 12);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(note.gain, start + voice.attack);
    envelope.gain.exponentialRampToValueAtTime(note.gain * .24, release);
    envelope.gain.exponentialRampToValueAtTime(.0001, end);
    envelope.connect(output);
    const oscillators = [context.createOscillator()];
    oscillators[0].type = voice.wave;
    oscillators[0].frequency.setValueAtTime(pitch, start);
    if (note.voice === "drum") oscillators[0].frequency.exponentialRampToValueAtTime(pitch * .48, release);
    oscillators[0].connect(envelope);
    if (voice.overtone) {
      const harmonic = context.createOscillator();
      harmonic.frequency.setValueAtTime(pitch * voice.overtone, start);
      const mix = context.createGain();
      mix.gain.value = note.voice === "bell" ? .55 : .25;
      harmonic.connect(mix).connect(envelope);
      oscillators.push(harmonic);
    }
    for (const oscillator of oscillators) { oscillator.start(start); oscillator.stop(end); }
    oscillators[0].onended = () => envelope.disconnect();
  }
  return {startAt, duration};
}
