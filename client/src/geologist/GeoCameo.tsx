import { useEffect, useRef, useState } from "react";
import { Geologist } from "../components/Geologist.tsx";
import { motionMode } from "../theme/motion.ts";

/**
 * 老胡的隨機出場：每隔一段隨機的時間，老胡從畫面邊緣冒出來——
 * - run   快走橫越：從左邊或右邊走到另一邊（拖著殘影）
 * - dash  衝刺：超快地一閃而過
 * - peek  探頭：從左右邊緣探出半個身體，看一下又縮回去
 *
 * 這一層放在投影內容的「後面」（z-index: -1，岩層背景的前面），
 * 所以老胡只會在空白處看得到，永遠不會擋到照片、地圖、倒數和排行榜。
 * 只走上面和下面的走道，避開畫面中間。樣式在 themes.css 的「老胡隨機出場」段落。
 * 減少動態效果（?motion=reduce）時不出現。
 *
 * 想調整頻率：改下面的 FIRST_MS（第一次出現前等多久）和 GAP_MS（之後每次間隔）。
 */
const FIRST_MS: [number, number] = [6000, 14000];
const GAP_MS: [number, number] = [18000, 40000];

export type Kind = "run" | "dash" | "peek";

/** 預覽頁用：window.dispatchEvent(new CustomEvent(CAMEO_EVENT, { detail: "peek" })) 讓老胡馬上出場 */
export const CAMEO_EVENT = "geo-cameo";
interface Cameo {
  id: number;
  kind: Kind;
  /** true = 從右邊出來（往左走、臉朝左） */
  fromRight: boolean;
  /** 在畫面的哪個高度（0～100%） */
  top: number;
  /** 這一次要多久（毫秒） */
  ms: number;
}

const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);

/** 走道：最上緣、最下緣（畫面高度的百分比），避開標題、排行榜這些中間的資訊 */
const LANES = [5, 93];

function nextCameo(id: number, force?: Kind): Cameo {
  const r = Math.random();
  const kind: Kind = force ?? (r < 0.45 ? "run" : r < 0.7 ? "dash" : "peek");
  const fromRight = Math.random() < 0.5;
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
export function GeoCameos({ active }: { active: boolean }) {
  const [cameo, setCameo] = useState<Cameo | null>(null);
  const count = useRef(0);

  useEffect(() => {
    if (!active || motionMode() === "reduce") return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (wait: number) => {
      timer = setTimeout(() => {
        const c = nextCameo(++count.current);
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
      const c = nextCameo(++count.current, (e as CustomEvent<Kind | undefined>).detail);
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
  return (
    <div className="geo-cameo-layer" aria-hidden="true">
      <div
        key={cameo.id}
        className={`geo-cameo geo-cameo-${cameo.kind}${cameo.fromRight ? " from-right" : ""}`}
        style={{ top: `${cameo.top}%`, "--ms": `${cameo.ms}ms` } as React.CSSProperties}
      >
        <Geologist action={cameo.kind === "peek" ? "idle" : "walk"} flip={cameo.fromRight} scale={cameo.kind === "peek" ? 4 : 3} />
      </div>
    </div>
  );
}
