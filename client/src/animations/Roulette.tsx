import { useEffect, useRef, useState } from "react";

/**
 * 抽人動畫：俄羅斯輪盤（第一版）。
 * 像素風的左輪彈巢一邊轉、一邊越轉越慢，下方名字跟著快速輪播；
 * 停下時裝著子彈（組別色）的那一格對準上方準星，「砰！」一聲公布中選者。
 *
 * 要改造型時，維持同樣的 props 介面即可：
 * - candidates：抽籤名單（這題有作答的組員；黑板模式是全組）
 * - winner：中選者姓名（null = 這組沒人可以抽）
 * - color：組別代表色
 * - onDone：動畫播完時呼叫
 * 每抽一組，外層會用不同的 key 重新掛載這個元件，所以動畫會從頭播放。
 * 不受系統「減少動態效果」設定影響，一律播放。
 */
export interface RouletteProps {
  candidates: string[];
  winner: string | null;
  color: string;
  onDone?: () => void;
}

/** 動畫長度（毫秒）；玩家手機會等差不多的時間才公布結果，改這裡要一起改 PlayerApp 的 ROULETTE_DELAY */
const DURATION = 3500;

/** 彈巢：32×32 的像素格子 */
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
/** 6 個彈膛，第 0 格在正上方（裝子彈的那格） */
const CHAMBERS = Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
  return { x: Math.round(C + 8.5 * Math.cos(a)) - 2.5, y: Math.round(C + 8.5 * Math.sin(a)) - 2.5 };
});

/** 動畫一律播放，不跟系統的「減少動態效果」設定（投影電腦常為了效能關掉動畫） */
function prefersReducedMotion() {
  return false;
}

export function Roulette({ candidates, winner, color, onDone }: RouletteProps) {
  const instant = candidates.length <= 1;
  const [shown, setShown] = useState(candidates[0] ?? "");
  const [done, setDone] = useState(instant);
  const cylinder = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (instant) {
      onDone?.();
      return;
    }
    const finish = () => {
      setShown(winner ?? "");
      setDone(true);
      onDone?.();
    };

    // 減少動態效果：不轉、不輪播，時間到直接公布
    if (prefersReducedMotion()) {
      const t = setTimeout(finish, DURATION);
      return () => clearTimeout(t);
    }

    // 彈巢：轉 5～7 圈後停在第 0 格（子彈）對準上方
    const turns = 5 + Math.floor(Math.random() * 3);
    const spin = cylinder.current?.animate(
      [{ transform: "rotate(0deg)" }, { transform: `rotate(${turns * 360}deg)` }],
      { duration: DURATION, easing: "cubic-bezier(0.12, 0.75, 0.2, 1)", fill: "forwards" },
    );

    // 名字輪播：間隔從 50ms 漸漸拉長到 400ms，做出「越轉越慢」的感覺
    let elapsed = 0;
    let i = Math.floor(Math.random() * candidates.length);
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const progress = elapsed / DURATION;
      const interval = 50 + 350 * progress * progress;
      elapsed += interval;
      if (elapsed >= DURATION) return finish();
      i = (i + 1) % candidates.length;
      setShown(candidates[i]);
      timer = setTimeout(tick, interval);
    };
    timer = setTimeout(tick, 50);
    return () => {
      clearTimeout(timer);
      spin?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (candidates.length === 0) {
    return <div className="roulette-empty">這組沒有人可以抽</div>;
  }

  const name = done ? winner : prefersReducedMotion() ? "抽籤中…" : shown;

  return (
    <div className={`roulette ${done ? "roulette-done" : ""}`} style={{ "--c": color } as React.CSSProperties}>
      <div className="roulette-stage">
        <div className="roulette-bang" aria-hidden="true">
          砰！
        </div>
        <svg
          ref={cylinder}
          className="roulette-cylinder"
          viewBox={`0 0 ${GRID} ${GRID}`}
          aria-hidden="true"
        >
          <path className="body" d={BODY} strokeWidth="0" />
          {CHAMBERS.map((p, k) => (
            <rect key={k} className={k === 0 ? "bullet" : "chamber"} x={p.x} y={p.y} width="5" height="5" />
          ))}
          <path className="hub" d={HUB} />
        </svg>
        <div className="roulette-sight" aria-hidden="true" />
      </div>
      <div className="roulette-name" aria-live={done ? "polite" : "off"}>
        {name}
      </div>
      <div className="roulette-count">{candidates.length} 人參與抽籤</div>
    </div>
  );
}
