import { useState } from "react";
import type { QuizTopicInfo } from "../../../shared/types.ts";
import { TopicCard } from "../screen/TopicCard.tsx";

/** 假資料：短、中、長的主題名稱，確認排版不會爆開 */
const samples: QuizTopicInfo[] = [
  { name: "啤酒", round: 1, rounds: 3, index: 1, count: 4, intro: true },
  { name: "葡萄酒與香檳", round: 2, rounds: 3, index: 1, count: 3, intro: true },
  { name: "調酒的歷史與世界各地的冷知識", round: 3, rounds: 3, index: 1, count: 5, intro: true },
];

export function TopicCardPreview() {
  const [i, setI] = useState(0);
  const [run, setRun] = useState(0);
  return (
    <div>
      <nav className="slot-controls" style={{ position: "fixed", zIndex: 10, top: 8, left: 8 }}>
        <a href="/styleguide?preview=slots">‹ 聖誕拉霸機</a>
        {samples.map((s, k) => (
          <button key={s.name} type="button" onClick={() => { setI(k); setRun((r) => r + 1); }}>
            {k === i ? "▶ " : ""}{s.name}
          </button>
        ))}
      </nav>
      {/* 和投影一樣放在 .page.screen 裡，尺寸才準 */}
      <div className="page screen" data-stage="quiz">
        <TopicCard key={`${i}-${run}`} topic={samples[i]} sound={run > 0} />
      </div>
    </div>
  );
}
