import { useEffect, useState } from "react";

/**
 * 抽人動畫（第一版：名字快速輪播，越轉越慢，最後停在中選者）。
 *
 * 之後要換成「俄羅斯輪盤」造型時，只要維持同樣的 props 介面即可：
 * - candidates：輪盤上的名字（這題有作答的組員）
 * - winner：中選者姓名（null = 這組沒人作答）
 * - color：組別代表色
 * - onDone：動畫播完時呼叫
 * 每抽一組，外層會用不同的 key 重新掛載這個元件，所以動畫會從頭播放。
 */
export interface RouletteProps {
  candidates: string[];
  winner: string | null;
  color: string;
  onDone?: () => void;
}

/** 動畫長度（毫秒） */
const DURATION = 3500;

export function Roulette({ candidates, winner, color, onDone }: RouletteProps) {
  const [shown, setShown] = useState(candidates[0] ?? "");
  const [done, setDone] = useState(candidates.length <= 1);

  useEffect(() => {
    if (candidates.length <= 1) {
      onDone?.();
      return;
    }
    let elapsed = 0;
    let i = Math.floor(Math.random() * candidates.length);
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      // 間隔從 50ms 漸漸拉長到 400ms，做出「越轉越慢」的感覺
      const progress = elapsed / DURATION;
      const interval = 50 + 350 * progress * progress;
      elapsed += interval;
      if (elapsed >= DURATION) {
        setShown(winner ?? "");
        setDone(true);
        onDone?.();
        return;
      }
      i = (i + 1) % candidates.length;
      setShown(candidates[i]);
      timer = setTimeout(tick, interval);
    };
    timer = setTimeout(tick, 50);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (candidates.length === 0) {
    return <div className="roulette roulette-empty">這組沒有人作答</div>;
  }

  return (
    <div className={`roulette ${done ? "roulette-done" : ""}`} style={{ borderColor: color }}>
      <div className="roulette-name" style={done ? { color } : undefined}>
        {done ? winner : shown}
      </div>
      <div className="roulette-count">{candidates.length} 人參與抽籤</div>
    </div>
  );
}
