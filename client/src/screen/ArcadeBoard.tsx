import { useEffect, useId, useState, type CSSProperties } from "react";
import { GROUPS } from "../../../shared/config.ts";
import type { ScreenView } from "../../../shared/types.ts";
import { groupMascots } from "../components/FieldMascot.tsx";
import { PixelSprite } from "../components/PixelSprite.tsx";
import { portraits, type Character } from "../components/characterArt.ts";
import { motionMode } from "../theme/motion.ts";
import { playSound } from "./sound.ts";
import S from "../content/screen.json";
import { fill } from "../content/text.tsx";
import "../styleguide/arcadeStandings.css";

export type ArcadeRow = {
  group: typeof GROUPS[number]; mascot: Character; before: number; delta: number; oldRank: number; rank: number;
};

const digits = new Intl.NumberFormat("zh-TW");
const growAt = 850;
const reorderAt = 2250;
const settledAt = 2950;
const growMs = 1150;

export function ArcadeBoard({ rows, playback = "ready", onDone }: {
  rows: readonly ArcadeRow[]; playback?: "ready" | "animate" | "settled"; onDone?: () => void;
}) {
  const title = useId();
  const reduce = motionMode() === "reduce";
  const [elapsed, setElapsed] = useState(() => playback === "settled" || (reduce && playback === "animate") ? settledAt : 0);
  const running = playback === "animate" && !reduce && elapsed < settledAt;
  const final = elapsed >= reorderAt;
  const settled = elapsed >= settledAt;
  const progress = Math.max(0, Math.min(1, (elapsed - growAt) / growMs));
  const max = Math.max(1, ...rows.flatMap(row => [row.before, row.before + row.delta]));
  const sorted = rows.map((_, index) => index);
  const order = sorted.sort((a, b) => final ? rows[a].rank - rows[b].rank : rows[a].oldRank - rows[b].oldRank);
  const last = order[order.length - 1];
  const overtook = rows.some(row => row.oldRank > row.rank);

  useEffect(() => {
    if (playback !== "animate") return;
    if (reduce) { onDone?.(); return; }
    const start = performance.now();
    let frame = 0;
    let crossed = 0;
    function tick(now: number) {
      const ms = Math.min(Math.max(0, now - start), settledAt);
      if (crossed === 0 && ms >= growAt) {
        crossed = 1;
        playSound("coin");
      }
      if (crossed === 1 && ms >= reorderAt) {
        crossed = 2;
        if (overtook) playSound("overtake");
      }
      setElapsed(ms);
      if (ms < settledAt) frame = requestAnimationFrame(tick);
      else onDone?.();
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playback, reduce, onDone, overtook]);

  return <section className="arcade-cabinet" aria-labelledby={title}>
      <header>
        <p>{S.stage.quiz}</p>
        <h1 id={title}>HIGH SCORE</h1>
      </header>
      <div className="arcade-lights" aria-hidden="true">
        {Array.from({length: 19}, (_, i) => <i key={i} />)}
      </div>
      <div className="arcade-screen">
        <div className="arcade-headings"><span>{S.arcade.rank}</span><span>{S.arcade.group}</span><span>{S.arcade.total}</span><span>{S.arcade.round}</span></div>
        <ol className="arcade-rows" aria-label={S.arcade.label} style={{"--arcade-rows": rows.length} as CSSProperties}>
          {order.map((index, position) => {
            const row = rows[index];
            const rank = final ? row.rank : row.oldRank;
            const score = row.before + Math.round(row.delta * progress);
            const moving = running && progress > 0 && progress < 1 && row.delta > 0;
            const change = row.oldRank - row.rank;
            const ghost = final && !settled && change > 0;
            return <li key={row.group.id} className="arcade-row" data-group={row.group.id} data-leader={rank === 1}
              data-moving={moving} data-ghost={ghost} style={{
                "--row-position": position,
                "--team": row.group.color,
                "--fill": `${Math.max(0, score)/max*100}%`,
              } as CSSProperties}>
              <strong className="arcade-rank-number">{rank}</strong>
              <div className="arcade-team"><span>{row.group.name}</span>
                {final && change !== 0 && <small data-up={change > 0} aria-label={fill(change > 0 ? S.arcade.up : S.arcade.down, { n: Math.abs(change) })}>
                  {change > 0 ? "▲" : "▼"}{Math.abs(change)}
                </small>}
              </div>
              <div className="arcade-track" aria-hidden="true">
                <div className="arcade-fill" />
                <div className="arcade-runner">
                  {rank === 1 && <i className="arcade-crown" />}
                  {ghost && <span className="arcade-echo"><PixelSprite sprite={portraits[row.mascot].christmas} /></span>}
                  <span className="arcade-mascot"><PixelSprite sprite={portraits[row.mascot].christmas} /></span>
                </div>
              </div>
              <strong className="arcade-total">{digits.format(score)}</strong>
              <span className="arcade-delta">{elapsed >= 400 ? `${row.delta >= 0 ? "+" : ""}${digits.format(row.delta)}` : "—"}</span>
            </li>;
          })}
        </ol>
      </div>
      {settled && rows[last] && <div className="arcade-cheer" role="status">
        <PixelSprite sprite={portraits.小岩石.christmas} label="小岩石" />
        <span>{fill(S.arcade.cheer, { group: rows[last].group.name })}</span>
      </div>}
  </section>;
}

export function ArcadeLeaderboard({ view, animate }: { view: ScreenView; animate: boolean }) {
  const [play] = useState(animate);
  const rows = GROUPS.flatMap(group => {
    const standing = view.standings.find(entry => entry.group === group.id);
    if (!standing) return [];
    const round = view.lastRound?.find(entry => entry.group === group.id);
    const delta = round?.delta ?? 0;
    return [{ group, mascot: groupMascots[group.id], before: standing.total - delta, delta,
      oldRank: round?.prevRank ?? standing.rank, rank: standing.rank }];
  });
  return <main className="arcade-rank quiz-projection" data-reduce={motionMode() === "reduce"}>
    <ArcadeBoard rows={rows} playback={play ? "animate" : "settled"} />
  </main>;
}
