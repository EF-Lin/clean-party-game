import { useCallback, useState } from "react";
import { GROUPS } from "../../../shared/config.ts";
import { motionMode } from "../theme/motion.ts";
import { ArcadeBoard } from "../screen/ArcadeBoard.tsx";

// 假資料模擬伺服器排好的名次、分數及本題得分。
const sample = [
  { group: GROUPS[0], mascot: "小水晶", before: 8900, delta: 0, oldRank: 1, rank: 3 },
  { group: GROUPS[1], mascot: "小火山", before: 7800, delta: 3000, oldRank: 2, rank: 1 },
  { group: GROUPS[2], mascot: "小恐龍", before: 7000, delta: 3000, oldRank: 3, rank: 2 },
  { group: GROUPS[3], mascot: "雞爪骨頭標本", before: 5300, delta: 3000, oldRank: 5, rank: 4 },
  { group: GROUPS[4], mascot: "鸚鵡螺", before: 6000, delta: 0, oldRank: 4, rank: 5 },
] as const;
const tieSample = [
  { ...sample[0], before: 7800, delta: 3000, oldRank: 1, rank: 1 },
  { ...sample[1], oldRank: 1, rank: 1 },
  { ...sample[2], rank: 3 },
  { ...sample[3], oldRank: 4 },
  { ...sample[4], before: 2300, delta: 3000, oldRank: 5 },
];

export function ArcadeStandingsPreview() {
  const [tie, setTie] = useState(false);
  const [run, setRun] = useState(0);
  const [played, setPlayed] = useState(false);
  const [running, setRunning] = useState(false);
  const finish = useCallback(() => setRunning(false), []);
  const reduce = motionMode() === "reduce";
  return <main className="arcade-rank" data-reduce={reduce}>
    <nav><a href="/styleguide?preview=tv-question">‹ 復古電視出題與揭曉</a>　<a href="/styleguide?preview=handheld">玩家手機</a>　<a href="/styleguide?preview=handoff">交接動畫 ›</a></nav>
    <ArcadeBoard key={`${tie}-${run}`} rows={tie ? tieSample : sample} playback={played ? "animate" : "ready"} onDone={finish} />
    <div className="arcade-controls">
      <label>示範排名 <select value={tie ? "tie" : "change"} disabled={running} onChange={event => {
        setTie(event.target.value === "tie");
        setPlayed(false);
      }}><option value="change">名次超車</option><option value="tie">並列第一</option></select></label>
      <button type="button" disabled={running} onClick={() => { setPlayed(true); setRunning(!reduce); setRun(value => value + 1); }}>{played ? "重播排行榜" : "試播排行榜"}</button>
    </div>
  </main>;
}
