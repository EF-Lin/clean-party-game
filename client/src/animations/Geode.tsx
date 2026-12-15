import { useEffect, useRef, useState } from "react";
import { TIMING } from "../../../shared/config.ts";
import { motionMode } from "../theme/motion.ts";
import { Geologist } from "../components/Geologist.tsx";
import { PixelSprite, toSprite } from "../components/PixelSprite.tsx";

/**
 * 抽人動畫：老胡敲晶洞。樣式在同資料夾的 geode.css（名字框、人數沿用 roulette.css）。
 * 介面和舊的 Roulette 一模一樣，投影畫面只要換掉 import 就能用。
 *
 * 節奏（總長 = shared/config.ts 的 TIMING.rouletteMs，手機也依這個時間公布結果）：
 * 1. 敲：老胡拿地質鎚「喀、喀、喀」一下一下敲，越敲越慢，晶洞的裂縫越來越長，下方名字跟著每一下換一個。
 * 2. 停住：老胡把鎚子舉高，裂縫透出組別色的光，晶洞微微發抖，名字變成「？」。
 * 3. 喀啦！：晶洞裂成兩半，裡面是組別色的水晶，老胡歡呼，公布中選者。
 *
 * props：
 * - candidates：抽籤名單（這題有作答的組員；黑板模式是全組）
 * - winner：中選者姓名（null = 這組沒人可以抽）
 * - color：組別代表色（水晶的顏色）
 * - onDone：動畫播完時呼叫
 * - onTick：每敲一下呼叫一次（給投影放「喀」的音效，可不傳）
 * - onBang：晶洞裂開的那一刻呼叫（給投影放音效，可不傳）
 * 每抽一組，外層會用不同的 key 重新掛載這個元件，所以動畫會從頭播放。
 * 減少動態效果時（motion.ts）：不敲，顯示「抽籤中…」，時間到一樣裂開、一樣呼叫 onBang、onDone。
 */
export interface GeodeProps {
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
/** 敲完的時間點（佔總長的比例），之後是「舉高鎚子、停住」 */
const SPIN_END = 0.72;
/** 舉高鎚子的時間點（佔總長的比例） */
const COCK_AT = 0.8;
/** 每一下的間隔：一開始 FAST 毫秒，最後慢到 SLOW 毫秒 */
const FAST = 50;
const SLOW = 380;
/** 鎚子敲下去停留多久（毫秒），之後抬起來 */
const STRIKE_MS = 90;
/** 只有一個人可以抽時，直接舉鎚、這麼久之後裂開（毫秒） */
const SOLO_DURATION = 900;

/** 每一下「喀」的時間點（毫秒），一開始就算好 */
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

/* ───── 晶洞的像素圖（自動產生；顏色字元見 PixelSprite.tsx） ───── */

/** 凹凸不平的岩石輪廓：(x, y) 在不在石頭裡面 */
function lumpy(w: number, h: number, seed: number) {
  const cx = w / 2;
  const cy = h / 2;
  return (x: number, y: number) => {
    const dx = (x + 0.5 - cx) / (w / 2 - 0.5);
    const dy = (y + 0.5 - cy) / (h / 2 - 0.5);
    const a = Math.atan2(dy, dx);
    const bump = 1 + 0.06 * Math.sin(5 * a + seed) + 0.04 * Math.sin(9 * a + seed * 2);
    return { inside: Math.hypot(dx, dy) <= bump * 0.98, rho: Math.hypot(dx, dy) / bump, a };
  };
}

/** 畫一張格子圖：shape 判斷在不在裡面，paint 決定裡面每格的顏色；邊緣自動描黑框 */
function draw(w: number, h: number, shape: ReturnType<typeof lumpy>, paint: (x: number, y: number) => string) {
  const isIn = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && shape(x, y).inside;
  const rows: string[][] = [];
  for (let y = 0; y < h; y++) {
    const row: string[] = [];
    for (let x = 0; x < w; x++) {
      if (!isIn(x, y)) row.push(".");
      else if (!isIn(x - 1, y) || !isIn(x + 1, y) || !isIn(x, y - 1) || !isIn(x, y + 1)) row.push("o");
      else row.push(paint(x, y));
    }
    rows.push(row);
  }
  return rows;
}

const CW = 22;
const CH = 18;
const closedShape = lumpy(CW, CH, 1.3);
/** 完整的晶洞：左上亮、右下暗，有一些斑點 */
const CLOSED = draw(CW, CH, closedShape, (x, y) => {
  const { a, rho } = closedShape(x, y);
  const light = Math.cos(a + Math.PI * 0.7) * Math.min(1, rho * 1.4); // 光從左上來
  if ((x * 7 + y * 13) % 11 === 0) return "N";
  if (light > 0.45) return "u";
  if (light < -0.3) return "N";
  return "n";
});

/** 裂縫：從左邊（鎚子敲的地方）一路裂到右邊，依順序排好，敲越多下露出越多 */
const CRACK: [number, number][] = (() => {
  const pts: [number, number][] = [
    [1, 10],
    [4, 9],
    [6, 11],
    [9, 8],
    [11, 10],
    [14, 7],
    [17, 9],
    [20, 8],
  ];
  const cells: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let k = 0; k < n; k++) {
      const c: [number, number] = [Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n)];
      if (closedShape(c[0], c[1]).inside) cells.push(c);
    }
  }
  // 兩條小分岔
  cells.push([9, 7], [9, 6], [10, 5], [14, 8], [14, 9], [13, 10]);
  return cells;
})();

/** 敲到第 stage 階段（0～4）的晶洞；glow = 裂縫透出水晶的光 */
function closedSprite(stage: number, glow: boolean) {
  const rows = CLOSED.map((r) => [...r]);
  const n = Math.round((CRACK.length * stage) / 4);
  CRACK.slice(0, n).forEach(([x, y]) => (rows[y][x] = glow ? "x" : "o"));
  return toSprite(rows.map((r) => r.join("")));
}
const CLOSED_SPRITES = [0, 1, 2, 3, 4].map((k) => closedSprite(k, false));
const GLOW_SPRITE = closedSprite(4, true);

/** 剖開的一半：外殼 → 白色瑪瑙帶 → 一圈朝中間長的尖尖水晶（組別色） → 中間黑色的空洞 */
const HW = 20;
const HH = 20;
/** 一圈有幾根水晶 */
const TEETH = 9;
const halfShape = lumpy(HW, HH, 0.4);
const HALF = draw(HW, HH, halfShape, (x, y) => {
  const { rho, a } = halfShape(x, y);
  if (rho > 0.86) return "N";
  if (rho > 0.76) return "q";
  if (rho > 0.7) return "c";
  // 第幾根水晶、在這根的哪個位置（0～1）
  const t = ((a + Math.PI) / (Math.PI * 2)) * TEETH;
  const f = t - Math.floor(t);
  const tri = 1 - Math.abs(f - 0.5) * 2; // 水晶中線 = 1，兩根之間 = 0
  // 水晶尖端往中間伸：中線伸得最深
  const inner = 0.5 - 0.3 * tri;
  if (rho <= inner) return "o";
  if (rho < inner + 0.07 && tri > 0.8) return "*"; // 尖端的閃光
  return f < 0.5 ? "x" : "X"; // 一邊亮、一邊暗，看起來有稜角
});
const HALF_RIGHT = toSprite(HALF.map((r) => r.join("")));
const HALF_LEFT = toSprite(HALF.map((r) => [...r].reverse().join("")));

type Phase = "spin" | "cocked" | "done";

export function Geode({ candidates, winner, color, onDone, onTick, onBang }: GeodeProps) {
  const solo = candidates.length === 1;
  const reduce = motionMode() === "reduce";

  const [phase, setPhase] = useState<Phase>(candidates.length === 0 ? "done" : solo ? "cocked" : "spin");
  const [step, setStep] = useState(0);
  const [striking, setStriking] = useState(false);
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
      for (let ms = 400; ms < total; ms += 400) at(ms, () => setDots((n) => (n % 3) + 1));
    } else if (!solo) {
      TICKS.forEach((ms, k) =>
        at(ms, () => {
          setStep(k + 1);
          setStriking(true);
          cb.current.onTick?.();
        }),
      );
      // 敲下去之後抬起來（下一下太快時就一直是敲下去的樣子，像連續猛敲）
      TICKS.forEach((ms, k) => {
        const next = TICKS[k + 1] ?? Infinity;
        if (next - ms > STRIKE_MS + 20) at(ms + STRIKE_MS, () => setStriking(false));
      });
      at(DURATION * COCK_AT, () => {
        setStriking(false);
        setPhase("cocked");
      });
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
  let name: string;
  if (done) name = winner ?? "";
  else if (reduce) name = "抽籤中" + "．".repeat(dots);
  else if (phase === "cocked") name = "？";
  else name = candidates[(first + step) % candidates.length];

  const stage = reduce || phase !== "spin" ? 4 : Math.min(3, Math.floor((step / TICKS.length) * 4));

  return (
    <div
      className={`roulette geode geode-${phase} roulette-${phase} ${reduce ? "roulette-still" : ""}`}
      style={{ "--c": color } as React.CSSProperties}
    >
      <div className="geode-stage" aria-hidden="true">
        {done ? (
          <Geologist action="cheer" className="geode-geologist" />
        ) : (
          <Geologist
            action="hammer"
            frame={reduce || phase === "cocked" || !striking ? 0 : 1}
            className="geode-geologist"
          />
        )}
        <div className="geode-rock">
          {done ? (
            <>
              <PixelSprite sprite={HALF_LEFT} className="geode-half left" />
              <PixelSprite sprite={HALF_RIGHT} className="geode-half right" />
              <span className="geode-bang">喀啦！</span>
            </>
          ) : (
            <PixelSprite
              sprite={phase === "cocked" ? GLOW_SPRITE : CLOSED_SPRITES[stage]}
              className={`geode-closed ${striking ? "hit" : ""}`}
            />
          )}
        </div>
      </div>
      <div className={`roulette-name ${done ? "" : "rolling"}`} aria-live={done ? "polite" : "off"}>
        {name}
      </div>
      <div className="roulette-count">{candidates.length} 人參與抽籤</div>
    </div>
  );
}
