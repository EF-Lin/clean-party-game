import { useMemo, useRef } from "react";
import { GROUPS } from "../../../shared/config.ts";
import type { ScreenView } from "../../../shared/types.ts";
import { Standings, type StandingsStep } from "../components/Standings.tsx";
import { groupColor, groupName } from "../groups.ts";
import { motionReduced } from "./ScreenOverlays.tsx";
import { playSound } from "./sound.ts";
import { Credits } from "./FinalCredits.tsx";
import { GrandFinaleBoard } from "./GrandFinale.tsx";
import S from "../content/screen.json";
import { fill } from "../content/text.tsx";

/** 排行榜：本題 +多少、長條長大、名次超車 */
export function LeaderboardShow({ view }: { view: ScreenView }) {
  const onStep = (step: StandingsStep, overtook: boolean) => {
    if (step === "delta") playSound("coin");
    if (step === "reorder" && overtook) playSound("overtake");
  };
  return (
    <main className="center standings-show">
      <h1 className="title big">{S.standings.title}</h1>
      <p className="standings-sub">
        {fill(S.standings.sub, { stage: S.stage[view.stage], n: view.qIndex + 1, total: view.qTotal })}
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
  // 地質探勘結算：只揭曉名次，不宣布冠軍（冠軍留給整場的總結算）
  const stageOnly = view.finalKind === "explore";
  // 整場總結算：改用新版聖誕夜排行板（顯示兩關分數與加減分）；片尾蓋在上面
  if (!stageOnly && view.finale) {
    return (
      <>
        <main className="gf-screen">
          <GrandFinaleBoard rows={view.finale} revealed={view.finalRevealed} />
        </main>
        {showCredits && view.finalScene !== "standings" && <Credits page={view.finalScene} />}
      </>
    );
  }
  const n = view.standings.length;
  const revealed = Math.min(view.finalRevealed, n);
  const done = revealed >= n;
  const champs = view.standings.filter((s) => s.rank === 1);

  const onStep = (step: StandingsStep) => {
    if (step !== "reveal") return;
    playSound(revealed >= n && !stageOnly ? "fanfare" : "drum");
  };

  return (
    <>
      <main className="center standings-show final-show">
        <h1 className="title big">{stageOnly ? S.standings.exploreFinal : S.standings.final}</h1>
        {done && stageOnly ? (
          <p className="standings-sub">{S.standings.exploreDone}</p>
        ) : done ? (
          <div className="champion" key="champ">
            <span className="crown" aria-hidden="true" />
            <span className="champion-label">{S.standings.champion}</span>
            <span className="champion-name">
              {champs.map((c, i) => (
                <span key={c.group} style={{ color: groupColor(c.group) }}>
                  {i > 0 && S.standings.join}
                  {groupName(c.group)}
                </span>
              ))}
            </span>
          </div>
        ) : (
          <p className="standings-sub">{revealed === 0 ? S.standings.first : S.standings.next}</p>
        )}
        <Standings standings={view.standings} revealed={revealed} onStep={onStep} fieldMascots={view.stage !== "quiz"} />
        {done && !stageOnly && <Confetti />}
      </main>
      {/* 名次都揭曉後，主持人每按一次「下一步」換一段：製作名單 → 退休動畫 → 專案 QR code */}
      {showCredits && view.finalScene !== "standings" && <Credits page={view.finalScene} />}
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
