import { useEffect, useRef, useState } from "react";
import { Geologist } from "../components/Geologist.tsx";
import { motionMode } from "../theme/motion.ts";

/**
 * 老胡的隨機出場：每隔一段隨機的時間，老胡從畫面邊緣冒出來——
 * - run   快走橫越：從左邊或右邊走到另一邊（拖著殘影）
 * - dash  衝刺：超快地一閃而過
 * - peek  探頭：從左右邊緣探出半個身體，看一下又縮回去
 * - slash 斜切：從一個角落衝過畫面正中間，到對面的角落（約 1.6 秒）
 *
 * run、dash、peek 放在投影內容的「後面」（z-index: -1，岩層背景的前面），
 * 所以只會在空白處看得到，不會擋到照片、地圖、倒數和排行榜；只走上面和下面的走道。
 * slash 要穿過正中間，所以畫在內容「前面」，但只衝一下；作答倒數中（allowFront = false）不會出現。
 * 樣式在 themes.css 的「老胡隨機出場」段落。
 * 減少動態效果（?motion=reduce）時不出現。
 *
 * 想調整頻率：改下面的 FIRST_MS（第一次出現前等多久）和 GAP_MS（之後每次間隔）。
 */
const FIRST_MS: [number, number] = [4000, 9000];
const GAP_MS: [number, number] = [8000, 20000];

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

/** 走道：最上緣、最下緣（畫面高度的百分比），避開標題、排行榜這些中間的資訊 */
const LANES = [5, 93];

function nextCameo(id: number, allowFront: boolean, force?: Kind): Cameo {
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
    top: LANES[Math.floor(Math.random() * LANES.length)],
    ms: kind === "dash" ? 1100 : 3200,
  };
}

/** active = false 時不排新的出場（已經在跑的那一次會跑完） */
export function GeoCameos({ active, allowFront }: { active: boolean; allowFront: boolean }) {
  const [cameo, setCameo] = useState<Cameo | null>(null);
  const count = useRef(0);
  // 排程的計時器裡讀最新的值，不用因為換階段就重排
  const front = useRef(allowFront);
  front.current = allowFront;

  useEffect(() => {
    if (!active || motionMode() === "reduce") return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (wait: number) => {
      timer = setTimeout(() => {
        const c = nextCameo(++count.current, front.current);
        setCameo(c);
        // 這一次結束後清掉，再排下一次
        timer = setTimeout(() => {
          setCameo(null);
          schedule(between(GAP_MS));
        }, c.ms + 100);
      }, wait);
    };
    schedule(between(FIRST_MS));
    // 預覽頁的「老胡出場」按鈕：馬上出場一次（不影響之後的隨機排程）
    const now = (e: Event) => {
      const c = nextCameo(++count.current, true, (e as CustomEvent<Kind | undefined>).detail);
      setCameo(c);
      setTimeout(() => setCameo((cur) => (cur?.id === c.id ? null : cur)), c.ms + 100);
    };
    window.addEventListener(CAMEO_EVENT, now);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(CAMEO_EVENT, now);
    };
  }, [active]);

  if (!cameo) return null;
  const slash = cameo.kind === "slash";
  return (
    <div className={`geo-cameo-layer${slash ? " front" : ""}`} aria-hidden="true">
      <div
        key={cameo.id}
        className={`geo-cameo geo-cameo-${cameo.kind}${cameo.fromRight ? " from-right" : ""}${
          slash && cameo.top > 50 ? " from-bottom" : ""
        }`}
        style={{ top: `${cameo.top}%`, "--ms": `${cameo.ms}ms` } as React.CSSProperties}
      >
        {/* 斜切從下面出發時是倒著播動畫，臉要跟著轉向 */}
        <Geologist
          action={cameo.kind === "peek" ? "idle" : "walk"}
          flip={slash ? cameo.fromRight !== cameo.top > 50 : cameo.fromRight}
          scale={cameo.kind === "peek" ? 4 : 3}
        />
      </div>
    </div>
  );
}
