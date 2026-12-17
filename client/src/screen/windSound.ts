/**
 * 冰封暫停的背景音：低沉、一直循環的風聲，用 Web Audio 即時合成（不需要音檔）。
 *
 * 用法：playSoundTrack(renderWind, AUDIO.wind)（sound.ts），回傳的函式呼叫後就斷開、停下所有音源。
 *
 * 做法：
 * - 一段 6 秒的「棕色噪音」（低頻多、高頻少的沙沙聲），頭尾交叉淡化後無縫循環
 * - 主風聲：帶通濾波器把噪音收窄成「呼——」的音色，中心頻率被很慢的振盪器推高拉低，像一陣一陣的風
 * - 音量也跟著另一個更慢的振盪器起伏，兩個速度不同，聽起來不會規律重複
 * - 再疊一層很小聲、比較高的「咻」聲，像風吹過山稜
 * 想讓風更低沉：把 BODY_HZ 調低；想讓陣風更明顯：把 GUST_DEPTH 調大。
 */

/** 主風聲的中心頻率（Hz） */
const BODY_HZ = 380;
/** 陣風時中心頻率上下擺動的幅度（Hz） */
const GUST_DEPTH = 220;
/** 噪音循環長度（秒） */
const LOOP_SECONDS = 6;
/** 頭尾交叉淡化長度（秒） */
const FADE_SECONDS = 0.8;

export function renderWind(context: AudioContext, output: GainNode): () => void {
  const t0 = context.currentTime + 0.02;
  /** 所有會一直跑的音源（噪音和振盪器），停止時一起停 */
  const sources: AudioScheduledSourceNode[] = [];
  const noise = context.createBufferSource();
  noise.buffer = brownNoise(context);
  noise.loop = true;

  // 進場淡入，避免一下子冒出來
  const fadeIn = context.createGain();
  fadeIn.gain.setValueAtTime(0, t0);
  fadeIn.gain.linearRampToValueAtTime(1, t0 + 2.5);
  noise.connect(fadeIn);

  // ── 主風聲：帶通＋低通，陣風推動中心頻率 ──
  const body = context.createBiquadFilter();
  body.type = "bandpass";
  body.frequency.value = BODY_HZ;
  body.Q.value = 0.9;
  const soften = context.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 900;
  const bodyGain = context.createGain();
  bodyGain.gain.value = 0.9;
  fadeIn.connect(body).connect(soften).connect(bodyGain).connect(output);

  lfo(context, sources, 0.07, GUST_DEPTH, t0).connect(body.frequency);
  // 第二個比較快的擺動疊上去，陣風才不會像鐘擺一樣規律
  lfo(context, sources, 0.23, 60, t0).connect(body.frequency);
  // 音量起伏：0.9 ± 0.35
  lfo(context, sources, 0.045, 0.35, t0).connect(bodyGain.gain);

  // ── 山稜的咻聲：窄帶通、很小聲，只在陣風大時聽得出來 ──
  const whistle = context.createBiquadFilter();
  whistle.type = "bandpass";
  whistle.frequency.value = 1100;
  whistle.Q.value = 7;
  const whistleGain = context.createGain();
  whistleGain.gain.value = 0.12;
  fadeIn.connect(whistle).connect(whistleGain).connect(output);
  lfo(context, sources, 0.07, 380, t0).connect(whistle.frequency);
  lfo(context, sources, 0.11, 0.1, t0).connect(whistleGain.gain);

  noise.start(t0);
  sources.push(noise);
  return () => {
    for (const s of sources) {
      try {
        s.stop();
      } catch {
        // 已經停過了
      }
    }
  };
}

/** 很慢的正弦振盪器，輸出 ±depth，接到某個參數上讓它來回擺動 */
function lfo(context: AudioContext, sources: AudioScheduledSourceNode[], hz: number, depth: number, t0: number) {
  const osc = context.createOscillator();
  sources.push(osc);
  osc.frequency.value = hz;
  const amount = context.createGain();
  amount.gain.value = depth;
  osc.connect(amount);
  osc.start(t0);
  return amount;
}

/** 棕色噪音：每一格是上一格加一點隨機，聲音低沉；頭尾交叉淡化，循環時聽不出接縫 */
function brownNoise(context: AudioContext) {
  const length = Math.floor(LOOP_SECONDS * context.sampleRate);
  const fade = Math.floor(FADE_SECONDS * context.sampleRate);
  const raw = new Float32Array(length + fade);
  let last = 0;
  for (let i = 0; i < raw.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    raw[i] = last * 3.5;
  }
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    // 開頭這一段和「多算出來的尾巴」交叉淡化：循環回到開頭時，接的正好是尾巴的延續
    data[i] = i < fade ? raw[i] * (i / fade) + raw[length + i] * (1 - i / fade) : raw[i];
  }
  return buffer;
}
