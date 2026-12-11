import { useEffect, useState } from "react";

/**
 * 投影畫面的音效：全部用 Web Audio 即時合成，不需要任何音檔（沒有授權問題）。
 *
 * - 瀏覽器規定「使用者點過頁面」之後才能出聲，所以開場會顯示「點一下開啟音效」的角標（ScreenOverlays.tsx 的 SoundBadge）。
 * - 網址加 `?sound=off` 整個關掉（不出聲、也不顯示角標）。
 * - 要改音色：改下面 SOUNDS 裡每個音效的音符（頻率 Hz、長度秒、波形）。
 */

export type SoundName =
  | "tick" // 倒數最後 5 秒，每秒一下
  | "timeUp" // 時間到
  | "dot" // 揭曉：一組落點出現
  | "reveal" // 揭曉：正解出現
  | "coin" // 排行榜：本題得分出現
  | "overtake" // 排行榜：名次超車
  | "drum" // 總結算：揭曉一個名次
  | "fanfare" // 總結算：冠軍
  | "join" // 大廳：有人加入
  | "rouletteTick" // 輪盤：轉一格（給 Roulette 的 onTick 用）
  | "bang"; // 輪盤：砰（給 Roulette 的 onBang 用）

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

const SOUNDS: Record<Exclude<SoundName, "bang">, Note[]> = {
  tick: [{ at: 0, freq: 1200, dur: 0.05, wave: "square", gain: 0.25 }],
  timeUp: [
    { at: 0, freq: 220, dur: 0.18, wave: "square", gain: 0.35 },
    { at: 0.2, freq: 165, dur: 0.45, wave: "square", gain: 0.35 },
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
function unlock() {
  if (!enabled) return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
  }
  void ctx.resume().then(() => listeners.forEach((f) => f()));
}

if (enabled && typeof window !== "undefined") {
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

/** 播放一個音效。還沒開啟音效、或 `?sound=off` 時什麼都不做 */
export function playSound(name: SoundName) {
  if (!enabled || !ctx || !master || !isUnlocked()) return;
  const t0 = ctx.currentTime + 0.01;
  if (name === "bang") return playNoise(t0, 0.35);
  for (const n of SOUNDS[name]) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = n.wave ?? "square";
    osc.frequency.setValueAtTime(n.freq, t0 + n.at);
    if (n.slideTo) osc.frequency.exponentialRampToValueAtTime(n.slideTo, t0 + n.at + n.dur);
    // 短短的起音與收尾，避免「啪」的雜音
    g.gain.setValueAtTime(0, t0 + n.at);
    g.gain.linearRampToValueAtTime(n.gain ?? 0.3, t0 + n.at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.dur);
    osc.connect(g).connect(master);
    osc.start(t0 + n.at);
    osc.stop(t0 + n.at + n.dur + 0.02);
  }
}

/** 砰：一段很快衰減的白噪音 */
function playNoise(t0: number, dur: number) {
  if (!ctx || !master) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = 0.8;
  src.connect(g).connect(master);
  src.start(t0);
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
