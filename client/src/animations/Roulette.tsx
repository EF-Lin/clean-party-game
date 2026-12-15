import { useEffect, useRef, useState } from "react";
import { TIMING } from "../../../shared/config.ts";
import { motionMode } from "../theme/motion.ts";
import { PixelIcon } from "../components/PixelIcon.tsx";

/**
 * 抽人動畫：俄羅斯輪盤（第二版）。樣式在同資料夾的 roulette.css。
 *
 * 節奏（總長 = shared/config.ts 的 TIMING.rouletteMs，手機也依這個時間公布結果）：
 * 1. 轉動：彈巢「喀、喀、喀」一格一格轉，越轉越慢，下方名字跟著每一格換一個。
 * 2. 停住：彈巢停下、擊錘扳起，名字變成「？」，停半拍製造緊張感。
 * 3. 砰！：裝著子彈（組別色）的那格剛好對準上方準星，火光、畫面一震，公布中選者。
 *
 * 彈巢不是整張圖旋轉（轉到奇怪角度時像素會糊掉），而是每一格（60°）讓子彈換到下一個彈膛，
 * 所以永遠是銳利的像素。
 *
 * props：
 * - candidates：抽籤名單（這題有作答的組員；黑板模式是全組）
 * - winner：中選者姓名（null = 這組沒人可以抽）
 * - color：組別代表色
 * - onDone：動畫播完時呼叫
 * - onTick：彈巢每轉一格呼叫一次（給投影放「喀」的音效，可不傳）
 * - onBang：「砰」的那一刻呼叫（給投影放「砰」的音效，可不傳）
 * 每抽一組，外層會用不同的 key 重新掛載這個元件，所以動畫會從頭播放。
 * 減少動態效果時（motion.ts）：彈巢不轉，顯示「抽籤中…」，時間到一樣公布、一樣呼叫 onBang、onDone。
 */
export interface RouletteProps {
  candidates: string[];
  winner: string | null;
  color: string;
  onDone?: () => void;
  onTick?: () => void;
  onBang?: () => void;
}

/* ───── 可調：節奏 ───── */
/** 總長（毫秒）。在 shared/config.ts 的 TIMING.rouletteMs，手機公布時間也跟著它 */
const DURATION = TIMING.rouletteMs;
/** 轉動結束的時間點（佔總長的比例），之後是「停住、扳擊錘」 */
const SPIN_END = 0.72;
/** 擊錘扳起的時間點（佔總長的比例） */
const COCK_AT = 0.8;
/** 每一格的間隔：一開始 FAST 毫秒，轉動結束時慢到 SLOW 毫秒 */
const FAST = 50;
const SLOW = 380;
/** 只有一個人可以抽時，直接扳擊錘、這麼久之後砰（毫秒） */
const SOLO_DURATION = 900;

/* ───── 彈巢圖：32×32 的像素格子 ───── */
const GRID = 32;
const C = GRID / 2;

/** 用一排一排的長方形畫出像素圓形 */
function pixelDisc(r: number): string {
  let d = "";
  for (let y = 0; y < GRID; y++) {
    const dy = y + 0.5 - C;
    if (Math.abs(dy) >= r) continue;
    const half = Math.floor(Math.sqrt(r * r - dy * dy));
    d += `M${C - half} ${y}h${half * 2}v1h${-half * 2}z`;
  }
  return d;
}

const BODY = pixelDisc(14.5);
const HUB = pixelDisc(3.5);
/** 6 個彈膛，第 0 格在正上方（準星對著的那格），順時針編號 */
const CHAMBERS = Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
  return { x: Math.round(C + 8.5 * Math.cos(a)) - 2.5, y: Math.round(C + 8.5 * Math.sin(a)) - 2.5 };
});

/** 每一格「喀」的時間點（毫秒），一開始就算好 */
const TICKS: number[] = (() => {
  const end = DURATION * SPIN_END;
  const times: number[] = [];
  let t = FAST;
  while (t < end) {
    times.push(t);
    const p = t / end;
    t += FAST + (SLOW - FAST) * p * p;
  }
  return times;
})();
/** 子彈一開始放在哪一格：轉完 TICKS.length 格之後剛好回到第 0 格（正上方） */
const START = (6 - (TICKS.length % 6)) % 6;

type Phase = "spin" | "cocked" | "done";

export function Roulette({ candidates, winner, color, onDone, onTick, onBang }: RouletteProps) {
  const solo = candidates.length === 1;
  const reduce = motionMode() === "reduce";

  const [phase, setPhase] = useState<Phase>(candidates.length === 0 ? "done" : solo ? "cocked" : "spin");
  const [step, setStep] = useState(0);
  const [first] = useState(() => Math.floor(Math.random() * Math.max(1, candidates.length)));
  const [dots, setDots] = useState(1);

  // callback 放進 ref：外層每次重新渲染傳新函式時，不會讓動畫重來
  const cb = useRef({ onDone, onTick, onBang });
  cb.current = { onDone, onTick, onBang };

  useEffect(() => {
    if (candidates.length === 0) {
      cb.current.onDone?.();
      return;
    }
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
    const total = solo ? SOLO_DURATION : DURATION;

    if (reduce) {
      // 減少動態效果：不轉，只有「抽籤中…」的點點一秒換一次
      for (let ms = 400; ms < total; ms += 400) at(ms, () => setDots((n) => (n % 3) + 1));
    } else if (!solo) {
      TICKS.forEach((ms, k) =>
        at(ms, () => {
          setStep(k + 1);
          cb.current.onTick?.();
        }),
      );
      at(DURATION * COCK_AT, () => setPhase("cocked"));
    }

    at(total, () => {
      setPhase("done");
      cb.current.onBang?.();
      cb.current.onDone?.();
    });
    return () => timers.forEach(clearTimeout);
    // 只在掛載時播放一次；換組時外層會換 key 重新掛載
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (candidates.length === 0) {
    return <div className="roulette-empty">這組沒有人可以抽</div>;
  }

  const done = phase === "done";
  const bulletAt = (START + step) % 6;
  let name: string;
  if (done) name = winner ?? "";
  else if (reduce) name = "抽籤中" + "．".repeat(dots);
  else if (phase === "cocked") name = "？";
  else name = candidates[(first + step) % candidates.length];

  return (
    <div
      className={`roulette roulette-${phase} ${reduce ? "roulette-still" : ""}`}
      style={{ "--c": color } as React.CSSProperties}
    >
      <div className="roulette-stage">
        <div className="roulette-hammer" aria-hidden="true" />
        <div className="roulette-sight" aria-hidden="true" />
        <svg className="roulette-cylinder" viewBox={`0 0 ${GRID} ${GRID}`} aria-hidden="true">
          <path className="body" d={BODY} />
          {CHAMBERS.map((p, k) => (
            <rect
              key={k}
              className={k === bulletAt ? "bullet" : "chamber"}
              x={p.x}
              y={p.y}
              width="5"
              height="5"
            />
          ))}
          <path className="hub" d={HUB} />
        </svg>
        {done && (
          <div className="roulette-bang" aria-hidden="true">
            <PixelIcon name="flash" className="roulette-flash" />
            <span>砰！</span>
          </div>
        )}
      </div>
      <div className={`roulette-name ${done ? "" : "rolling"}`} aria-live={done ? "polite" : "off"}>
        {name}
      </div>
      <div className="roulette-count">{candidates.length} 人參與抽籤</div>
    </div>
  );
}
