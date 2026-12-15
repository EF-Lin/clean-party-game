import { useMemo, useRef } from "react";
import { GROUPS } from "../../../shared/config.ts";
import type { ScreenView } from "../../../shared/types.ts";
import { Standings, type StandingsStep } from "../components/Standings.tsx";
import { groupColor, groupName } from "../groups.ts";
import { motionReduced } from "./ScreenOverlays.tsx";
import { playSound } from "./sound.ts";
import { Credits } from "./FinalCredits.tsx";

/** 排行榜：本題 +多少、長條長大、名次超車 */
export function LeaderboardShow({ view }: { view: ScreenView }) {
  const onStep = (step: StandingsStep, overtook: boolean) => {
    if (step === "delta") playSound("coin");
    if (step === "reorder" && overtook) playSound("overtake");
  };
  return (
    <main className="center standings-show">
      <h1 className="title big">目前排名</h1>
      <p className="standings-sub">
        {view.stage === "quiz" ? "酒精知識王" : "地質探勘"} 第 {view.qIndex + 1} / {view.qTotal} 題結束
      </p>
      {/* 每一題換 key，動畫從頭播 */}
      <Standings key={`${view.stage}-${view.qIndex}`} standings={view.standings} lastRound={view.lastRound} onStep={onStep} fieldMascots={view.stage !== "quiz"} />
    </main>
  );
}

/**
 * 總結算：主持人按一次「下一步」揭曉一個名次（由最後一名往上，並列的同時揭曉）。
 * 第一名揭曉時：冠軍橫幅＋像素彩帶＋勝利音效。之後的片尾見 FinalCredits.tsx。
 */
export function FinalShow({ view, showCredits = true }: { view: ScreenView; showCredits?: boolean }) {
  const n = view.standings.length;
  const revealed = Math.min(view.finalRevealed, n);
  const done = revealed >= n;
  const champs = view.standings.filter((s) => s.rank === 1);

  const onStep = (step: StandingsStep) => {
    if (step !== "reveal") return;
    playSound(revealed >= n ? "fanfare" : "drum");
  };

  return (
    <>
      <main className="center standings-show final-show">
        <h1 className="title big">最終結果</h1>
        {done ? (
          <div className="champion" key="champ">
            <span className="crown" aria-hidden="true" />
            <span className="champion-label">冠軍</span>
            <span className="champion-name">
              {champs.map((c, i) => (
                <span key={c.group} style={{ color: groupColor(c.group) }}>
                  {i > 0 && "、"}
                  {groupName(c.group)}
                </span>
              ))}
            </span>
          </div>
        ) : (
          <p className="standings-sub">{revealed === 0 ? "名次即將揭曉…" : "下一個名次是…？"}</p>
        )}
        <Standings standings={view.standings} revealed={revealed} onStep={onStep} fieldMascots={view.stage !== "quiz"} />
        {done && <Confetti />}
      </main>
      {/* 名次都揭曉後，主持人每按一次「下一步」換一段：結算表 → 製作名單 → 退休動畫 */}
      {showCredits && view.finalScene !== "standings" && <Credits view={view} page={view.finalScene} />}
    </>
  );
}

/** 像素彩帶：一堆組別色的小方塊從上面掉下來（只動 transform；減少動態效果時不顯示） */
function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 48 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 1.5,
        dur: 2.5 + Math.random() * 2,
        color: GROUPS[i % GROUPS.length].color,
        size: Math.random() < 0.3 ? 2 : 1,
      })),
    [],
  );
  const reduced = useRef(motionReduced()).current;
  if (reduced) return null;
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <span
          key={i}
          style={
            {
              left: `${b.left}%`,
              background: b.color,
              animationDelay: `${b.delay}s`,
              animationDuration: `${b.dur}s`,
              "--size": b.size,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
