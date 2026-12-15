import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Geologist } from "../components/Geologist.tsx";
import { motionMode } from "../theme/motion.ts";

/**
 * 老胡的隨機出場：每隔一段隨機的時間，老胡從畫面邊緣冒出來——
 * - run   快走橫越：從左邊或右邊走到另一邊（拖著殘影）
 * - dash  衝刺：超快地一閃而過
 * - peek  探頭：從左右邊緣探出半個身體，看一下又縮回去
 * - slash 斜切：從一個角落衝過畫面正中間，到對面的角落（約 1.6 秒）
 *
 * run、dash 畫在投影內容的「前面」（才不會被題目照片蓋住），很快就過去。
 * 平常會走最上緣、最下緣，或橫切畫面中間；作答倒數中只走最下緣（不擋照片、倒數和時間條）。
 * peek 放在內容「後面」（z-index: -1），只在空白的左右邊緣看得到。
 * slash 要穿過正中間，也畫在前面；作答倒數中（allowFront = false）不會出現。
 * 樣式在 themes.css 的「老胡隨機出場」段落。
 * 減少動態效果（?motion=reduce）時不出現。
 *
 * 頻率跟著遊戲進度（progress，0 = 第一題、1 = 最後一題）越來越高：
 * 間隔從 GAP_EARLY 慢慢縮短到 GAP_LATE。想調整就改這幾個數字（毫秒）。
 */
const FIRST_MS: [number, number] = [4000, 9000];
const GAP_EARLY: [number, number] = [18000, 32000];
const GAP_LATE: [number, number] = [3500, 8000];

/** 依進度算這一次要等多久：進度越後面，間隔越短 */
function gapFor(progress: number): [number, number] {
  const k = Math.min(1, Math.max(0, progress));
  return [GAP_EARLY[0] + (GAP_LATE[0] - GAP_EARLY[0]) * k, GAP_EARLY[1] + (GAP_LATE[1] - GAP_EARLY[1]) * k];
}

export type Kind = "run" | "dash" | "peek" | "slash";

/** 預覽頁用：window.dispatchEvent(new CustomEvent(CAMEO_EVENT, { detail: "peek" })) 讓老胡馬上出場 */
export const CAMEO_EVENT = "geo-cameo";
interface Cameo {
  id: number;
  kind: Kind;
  /** true = 從右邊出來（往左走、臉朝左） */
  fromRight: boolean;
  /** 在畫面的哪個高度（0～100%）；slash 用 0 表示從上面的角落出發、100 表示從下面 */
  top: number;
  /** 這一次要多久（毫秒） */
  ms: number;
}

const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);

/** 走道（畫面高度的百分比）：最上緣、最下緣，加上橫切中間的幾條 */
const EDGE_LANES = [5, 93];
const MIDDLE_LANES = [38, 50, 62];
/** 平常的時候走中間的機率 */
const MIDDLE_CHANCE = 0.4;
/** 投影衝刺可以穿過中段時，減少靠上、下邊緣的次數。 */
const SCREEN_DASH_MIDDLE_CHANCE = 0.75;

/** 作答倒數中只走最下緣（最上緣有倒數秒數和時間條，中間是題目照片）；平常也可以橫切中間 */
function laneFor(allowFront: boolean, middleChance: number): number {
  if (!allowFront) return EDGE_LANES[EDGE_LANES.length - 1];
  const lanes = Math.random() < middleChance ? MIDDLE_LANES : EDGE_LANES;
  return lanes[Math.floor(Math.random() * lanes.length)];
}

function nextCameo(id: number, allowFront: boolean, screen: boolean, force?: Kind): Cameo {
  const r = Math.random();
  const kind: Kind =
    force ?? (allowFront && r < 0.25 ? "slash" : r < 0.55 ? "run" : r < 0.78 ? "dash" : "peek");
  const fromRight = Math.random() < 0.5;
  if (kind === "slash") {
    return { id, kind, fromRight, top: Math.random() < 0.5 ? 0 : 100, ms: 1600 };
  }
  if (kind === "peek") {
    // 探頭：左右邊緣，高度比較自由（反正在內容後面）
    return { id, kind, fromRight, top: 20 + Math.random() * 55, ms: 2600 };
  }
  return {
    id,
    kind,
    fromRight,
    top: laneFor(allowFront, screen && kind === "dash" ? SCREEN_DASH_MIDDLE_CHANCE : MIDDLE_CHANCE),
    ms: kind === "dash" ? 1100 : 3200,
  };
}

/**
 * active = false 時不排新的出場（已經在跑的那一次會跑完）。
 * variant = "phone"：手機版，畫在整個視窗上（portal 到 body、固定位置），老胡小一號，探頭也畫在前面。
 */
export function GeoCameos({
  active,
  allowFront,
  progress = 0,
  variant = "screen",
}: {
  active: boolean;
  allowFront: boolean;
  /** 遊戲進度 0～1：越後面老胡越常出現 */
  progress?: number;
  variant?: "screen" | "phone";
}) {
  const [cameo, setCameo] = useState<Cameo | null>(null);
  const count = useRef(0);
  // 排程的計時器裡讀最新的值，不用因為換階段就重排
  const front = useRef(allowFront);
  front.current = allowFront;
  const prog = useRef(progress);
  prog.current = progress;

  useEffect(() => {
    if (!active || motionMode() === "reduce") return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (wait: number) => {
      timer = setTimeout(() => {
        const c = nextCameo(++count.current, front.current, variant === "screen");
        setCameo(c);
        // 這一次結束後清掉，再排下一次
        timer = setTimeout(() => {
          setCameo(null);
          schedule(between(gapFor(prog.current)));
        }, c.ms + 100);
      }, wait);
    };
    schedule(between(FIRST_MS));
    // 預覽頁的「老胡出場」按鈕：馬上出場一次（不影響之後的隨機排程）
    const now = (e: Event) => {
      const c = nextCameo(++count.current, true, variant === "screen", (e as CustomEvent<Kind | undefined>).detail);
      setCameo(c);
      setTimeout(() => setCameo((cur) => (cur?.id === c.id ? null : cur)), c.ms + 100);
    };
    window.addEventListener(CAMEO_EVENT, now);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(CAMEO_EVENT, now);
    };
  }, [active, variant]);

  if (!cameo) return null;
  const phone = variant === "phone";
  const slash = cameo.kind === "slash";
  // 投影：探頭在內容後面，其他都在前面（不被照片蓋住）。手機的內容佔滿畫面，全部畫在前面
  const inFront = phone || cameo.kind !== "peek";
  const layer = (
    <div className={`geo-cameo-layer${inFront ? " front" : ""}${phone ? " phone" : ""}`} aria-hidden="true">
      <div
        key={cameo.id}
        className={`geo-cameo geo-cameo-${cameo.kind}${cameo.fromRight ? " from-right" : ""}${
          slash && cameo.top > 50 ? " from-bottom" : ""
        }`}
        // 斜切的位置全靠動畫（從角落到對角），不要再設 top，不然從下面出發時會跑到畫面外
        style={{ top: slash ? undefined : `${cameo.top}%`, "--ms": `${cameo.ms}ms` } as React.CSSProperties}
      >
        {/* 斜切從下面出發時是倒著播動畫，臉要跟著轉向 */}
        <Geologist
          action={cameo.kind === "peek" ? "idle" : "walk"}
          flip={slash ? cameo.fromRight !== cameo.top > 50 : cameo.fromRight}
          scale={(cameo.kind === "peek" ? 4 : 3) - (phone ? 1 : 0)}
        />
      </div>
    </div>
  );
  return phone ? createPortal(layer, document.body) : layer;
}
