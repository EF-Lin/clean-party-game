import { useEffect, useState } from "react";
import { AUDIO } from "../../../shared/config.ts";

/**
 * 投影畫面的音效：全部用 Web Audio 即時合成，不需要任何音檔（沒有授權問題）。
 *
 * - 音效預設開啟，畫面上不顯示任何提示：一打開就試著出聲；瀏覽器不允許自動播放時，
 *   主持人第一次點畫面或按鍵（例如按「下一步」）就會自動接上，不用特地去點。
 * - 網址加 `?sound=off` 整個關掉。
 * - 要改音色：改下面 SOUNDS 裡每個音效的音符（頻率 Hz、長度秒、波形）。
 */

export type SoundName =
  | "tick" // 倒數最後 5 秒，每秒一下
  | "timeUp" // 時間到
  | "quizWhistle" // 知識王：哨音接聖誕鐘
  | "quizCorrect" // 知識王：答對
  | "quizWrong" // 知識王：答錯
  | "slotStop"
  | "crystalChime"
  | "tvPower"
  | "flipLetter"
  | "fieldSwitch"
  | "fieldPin"
  | "fieldHammer"
  | "fieldLocate"
  | "fieldWipe"
  | "dot" // 揭曉：一組落點出現
  | "reveal" // 揭曉：正解出現
  | "coin" // 排行榜：本題得分出現
  | "overtake" // 排行榜：名次超車
  | "drum" // 總結算：揭曉一個名次
  | "fanfare" // 總結算：冠軍
  | "join" // 大廳：有人加入
  | "rouletteTick" // 抽籤：拉霸滾輪轉一格
  | "shaker" // 知識王抽代表：雪克杯搖冰塊（沙沙聲）
  | "pour" // 知識王抽代表：倒酒入高腳杯（咕嚕聲）
  | "bang"; // 抽籤：晶洞敲開的「砰」

/** 一個音符：開始時間（秒，相對於播放瞬間）、頻率、長度、波形、音量 */
interface Note {
  at: number;
  freq: number;
  dur: number;
  wave?: OscillatorType;
  gain?: number;
  /** 結束時滑到的頻率（做出「咻」的效果） */
  slideTo?: number;
}

const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;

const SOUNDS: Record<Exclude<SoundName, "bang" | "shaker" | "pour">, Note[]> = {
  slotStop: [
    { at: 0, freq: 740, slideTo: 310, dur: .07, wave: "square", gain: .19 },
    { at: .07, freq: 122, dur: .12, wave: "triangle", gain: .21 },
  ],
  crystalChime: [
    { at: 0, freq: 523, slideTo: 440, dur: .22, wave: "sine", gain: .14 },
    { at: .10, freq: 1047, dur: .46, wave: "sine", gain: .18 },
    { at: .17, freq: 1568, dur: .38, wave: "sine", gain: .12 },
    { at: .28, freq: 2093, dur: .43, wave: "triangle", gain: .08 },
  ],
  tvPower: [
    { at: 0, freq: 130, slideTo: 620, dur: .19, wave: "square", gain: .13 },
    { at: .15, freq: 988, dur: .14, wave: "triangle", gain: .10 },
  ],
  flipLetter: [
    { at: 0, freq: 630, slideTo: 400, dur: .055, wave: "square", gain: .12 },
    { at: .045, freq: 250, dur: .08, wave: "triangle", gain: .15 },
  ],
  fieldSwitch: [
    { at: 0, freq: 350, dur: .047, wave: "triangle", gain: .19 },
    { at: .041, freq: 610, dur: .053, wave: "triangle", gain: .14 },
  ],
  fieldPin: [
    { at: 0, freq: 810, slideTo: 330, dur: .095, wave: "triangle", gain: .22 },
    { at: .068, freq: 176, dur: .08, wave: "sine", gain: .15 },
  ],
  fieldHammer: [
    { at: 0, freq: 206, slideTo: 91, dur: .23, wave: "triangle", gain: .29 },
    { at: .018, freq: 1180, dur: .19, wave: "triangle", gain: .17 },
    { at: .035, freq: 1620, dur: .21, wave: "sine", gain: .11 },
  ],
  fieldLocate: [
    { at: 0, freq: 880, dur: .09, wave: "sine", gain: .18 },
    { at: .12, freq: 1318, dur: .12, wave: "sine", gain: .18 },
    { at: .24, freq: 1760, dur: .32, wave: "triangle", gain: .20 },
  ],
  fieldWipe: [
    { at: 0, freq: 95, slideTo: 48, dur: .40, wave: "triangle", gain: .29 },
    { at: .06, freq: 138, slideTo: 80, dur: .18, wave: "sawtooth", gain: .14 },
    { at: .24, freq: 178, slideTo: 92, dur: .16, wave: "triangle", gain: .21 },
  ],
  tick: [{ at: 0, freq: 1200, dur: 0.05, wave: "square", gain: 0.25 }],
  timeUp: [
    { at: 0, freq: 220, dur: 0.18, wave: "square", gain: 0.35 },
    { at: 0.2, freq: 165, dur: 0.45, wave: "square", gain: 0.35 },
  ],
  quizWhistle: [
    { at: 0, freq: 1510, slideTo: 1850, dur: .19, wave: "sine", gain: .23 },
    { at: .23, freq: 1780, slideTo: 1440, dur: .12, wave: "sine", gain: .2 },
    { at: .39, freq: G5, dur: .82, wave: "sine", gain: .24 },
    { at: .39, freq: 1568, dur: .35, wave: "sine", gain: .12 },
    { at: .57, freq: C6, dur: .72, wave: "triangle", gain: .17 },
    { at: .57, freq: 2093, dur: .33, wave: "sine", gain: .09 },
  ],
  quizCorrect: [
    { at: 0, freq: E5, dur: .08, wave: "square", gain: .13 },
    { at: .08, freq: G5, dur: .08, wave: "square", gain: .13 },
    { at: .16, freq: C6, dur: .24, wave: "triangle", gain: .25 },
  ],
  quizWrong: [
    { at: 0, freq: 390, slideTo: 315, dur: .14, wave: "triangle", gain: .29 },
    { at: .14, freq: 290, slideTo: 175, dur: .23, wave: "triangle", gain: .27 },
  ],
  dot: [{ at: 0, freq: 880, dur: 0.06, wave: "triangle", gain: 0.3 }],
  reveal: [
    { at: 0, freq: C5, dur: 0.1, wave: "square", gain: 0.25 },
    { at: 0.1, freq: E5, dur: 0.1, wave: "square", gain: 0.25 },
    { at: 0.2, freq: G5, dur: 0.1, wave: "square", gain: 0.25 },
    { at: 0.3, freq: C6, dur: 0.35, wave: "square", gain: 0.25 },
  ],
  coin: [
    { at: 0, freq: 988, dur: 0.07, wave: "square", gain: 0.2 },
    { at: 0.07, freq: 1319, dur: 0.25, wave: "square", gain: 0.2 },
  ],
  overtake: [{ at: 0, freq: 300, dur: 0.35, wave: "triangle", gain: 0.35, slideTo: 1200 }],
  drum: [
    { at: 0, freq: 110, dur: 0.12, wave: "triangle", gain: 0.6, slideTo: 55 },
    { at: 0.15, freq: 110, dur: 0.12, wave: "triangle", gain: 0.6, slideTo: 55 },
    { at: 0.3, freq: 147, dur: 0.3, wave: "square", gain: 0.25 },
  ],
  fanfare: [
    { at: 0, freq: G5 / 2, dur: 0.12, wave: "square", gain: 0.25 },
    { at: 0.12, freq: C5, dur: 0.12, wave: "square", gain: 0.25 },
    { at: 0.24, freq: E5, dur: 0.12, wave: "square", gain: 0.25 },
    { at: 0.36, freq: G5, dur: 0.24, wave: "square", gain: 0.25 },
    { at: 0.6, freq: E5, dur: 0.12, wave: "square", gain: 0.25 },
    { at: 0.72, freq: G5, dur: 0.12, wave: "square", gain: 0.25 },
    { at: 0.84, freq: C6, dur: 0.8, wave: "square", gain: 0.25 },
  ],
  join: [{ at: 0, freq: 1568, dur: 0.05, wave: "triangle", gain: 0.15 }],
  rouletteTick: [{ at: 0, freq: 2000, dur: 0.02, wave: "square", gain: 0.2 }],
};

const enabled = typeof location !== "undefined" && new URLSearchParams(location.search).get("sound") !== "off";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const listeners = new Set<() => void>();

/** 已經可以出聲了嗎（使用者點過頁面） */
function isUnlocked() {
  return ctx?.state === "running";
}

/** 在使用者點擊／按鍵時呼叫：建立並啟動音效引擎 */
export async function unlockSound() {
  if (!enabled) return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = AUDIO.master;
    master.connect(ctx.destination);
  }
  if (ctx.state !== "running") await ctx.resume();
  listeners.forEach((f) => f());
}

if (enabled && typeof window !== "undefined") {
  const onGesture = () => { void unlockSound().catch(() => {}); };
  // 先試著直接開啟音效：瀏覽器允許自動播放時（例如投影電腦的 Chrome 加了
  // --autoplay-policy=no-user-gesture-required，或這個網站常被使用）就不用點畫面。
  // 不允許的話音效引擎會停在暫停狀態，照舊等第一次點擊。
  void unlockSound().catch(() => {});
  window.addEventListener("pointerdown", onGesture);
  window.addEventListener("keydown", onGesture);
}

/** 試聽按鈕等瀏覽器允許音訊後再播，第一次點擊也能聽見。 */
export async function auditionSound(name: SoundName, volume = 1) {
  if (!enabled) return false;
  try {
    await unlockSound();
    if (!isUnlocked()) return false;
    playSound(name, volume);
    return true;
  } catch {
    return false;
  }
}

/** 配樂和音效共用投影已解鎖的音訊；離開畫面時可立即斷開配樂。 */
export function playSoundTrack(
  schedule: (context: AudioContext, output: GainNode) => void | (() => void),
  volume: number,
) {
  if (!ctx || !master || !isUnlocked()) return null;
  const output = ctx.createGain();
  output.gain.value = volume;
  output.connect(master);
  try {
    // schedule 可以回傳停止函式：一直循環的聲音（例如風聲）停掉時要把音源也停下，不然會在背景空轉
    const stop = schedule(ctx, output);
    return () => {
      output.disconnect();
      if (typeof stop === "function") stop();
    };
  } catch {
    output.disconnect();
    return null;
  }
}
/** 播放一個音效。還沒開啟音效、或 `?sound=off` 時什麼都不做 */
export function playSound(name: SoundName, volume = 1) {
  if (!enabled || !ctx || !master || !isUnlocked() || volume <= 0) return;
  const t0 = ctx.currentTime + 0.01;
  if (name === "bang") return playNoise(t0, 0.35, volume);
  if (name === "shaker") return playShaker(t0, volume);
  if (name === "pour") return playPour(t0, volume);
  for (const n of SOUNDS[name]) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = n.wave ?? "square";
    osc.frequency.setValueAtTime(n.freq, t0 + n.at);
    if (n.slideTo) osc.frequency.exponentialRampToValueAtTime(n.slideTo, t0 + n.at + n.dur);
    // 短短的起音與收尾，避免「啪」的雜音
    g.gain.setValueAtTime(0, t0 + n.at);
    g.gain.linearRampToValueAtTime((n.gain ?? 0.3) * volume, t0 + n.at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.dur);
    osc.connect(g).connect(master);
    osc.start(t0 + n.at);
    osc.stop(t0 + n.at + n.dur + 0.02);
  }
}

/** 砰：一段很快衰減的白噪音 */
function playNoise(t0: number, dur: number, volume: number) {
  if (!ctx || !master) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = 0.8 * volume;
  src.connect(g).connect(master);
  src.start(t0);
}

/** 沙沙搖冰塊：短促高頻帶通噪音疊上一點清脆冰塊撞擊聲 */
function playShaker(t0: number, volume: number) {
  if (!ctx || !master) return;
  const dur = 0.095;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const env = Math.sin((i / len) * Math.PI);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(4800, t0);
  filter.Q.value = 1.6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.34 * volume, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);

  // 細微冰塊輕敲杯壁
  const osc = ctx.createOscillator();
  const og = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(3400, t0 + 0.015);
  osc.frequency.exponentialRampToValueAtTime(2200, t0 + 0.045);
  og.gain.setValueAtTime(0.055 * volume, t0 + 0.015);
  og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
  osc.connect(og).connect(master);
  osc.start(t0 + 0.015);
  osc.stop(t0 + 0.06);
}

/** 咕嚕倒酒：頻率逐漸升高的帶通噪音（模擬液面上升）疊上幾顆輕柔氣泡聲 */
function playPour(t0: number, volume: number) {
  if (!ctx || !master) return;
  const dur = 0.76;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(620, t0);
  filter.frequency.exponentialRampToValueAtTime(1650, t0 + dur);
  filter.Q.value = 3.0;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t0);
  g.gain.linearRampToValueAtTime(0.28 * volume, t0 + 0.06);
  g.gain.setValueAtTime(0.24 * volume, t0 + dur - 0.14);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);

  // 柔和氣泡咕嚕音
  [0.08, 0.21, 0.33, 0.45, 0.56, 0.66].forEach((at, i) => {
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = "sine";
    const base = 360 + i * 48;
    osc.frequency.setValueAtTime(base, t0 + at);
    osc.frequency.exponentialRampToValueAtTime(base * 1.65, t0 + at + 0.065);
    og.gain.setValueAtTime(0.05 * volume, t0 + at);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.075);
    osc.connect(og).connect(master);
    osc.start(t0 + at);
    osc.stop(t0 + at + 0.08);
  });
}

/** 角標要不要顯示：有開音效、但使用者還沒點過頁面 */
export function useNeedsSoundUnlock() {
  const [need, setNeed] = useState(() => enabled && !isUnlocked());
  useEffect(() => {
    const f = () => setNeed(enabled && !isUnlocked());
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  return need;
}
