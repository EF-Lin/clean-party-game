import type { GroupStanding } from "../../../shared/types.ts";
import { groupColor, groupName } from "../groups.ts";

/** 組別排行榜（長條圖） */
export function Standings({ standings, highlight }: { standings: GroupStanding[]; highlight?: string }) {
  const sorted = [...standings].sort((a, b) => a.rank - b.rank);
  const max = Math.max(1, ...sorted.map((s) => s.total));
  return (
    <ol className="standings">
      {sorted.map((s) => (
        <li key={s.group} className={s.group === highlight ? "me" : undefined}>
          <span className="rank">#{s.rank}</span>
          <span className="name">{groupName(s.group)}</span>
          <span className="bar">
            <span
              style={{ "--fill": s.total / max, background: groupColor(s.group) } as React.CSSProperties}
            />
          </span>
          <span className="total">{s.total.toLocaleString()}</span>
        </li>
      ))}
    </ol>
  );
}
