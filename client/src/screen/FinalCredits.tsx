import type { FinalScene, ScreenView } from "../../../shared/types.ts";
import { CREDIT_ROLL, CREDIT_TABLE } from "../geologist/credits.ts";
import { groupColor, groupName } from "../groups.ts";
import { ProjectedFarewell } from "./Farewell.tsx";

/** 製作名單往上捲完的時間（毫秒）；捲完停在空白夜空，等主持人按下一步 */
const ROLL_MS = 22000;
type CreditsPage = Exclude<FinalScene, "standings">;

/** 片尾：播哪一段由主持人按「下一步」決定（伺服器的 finalScene），不會自己換頁 */
export function Credits({ view, page }: { view: ScreenView; page: CreditsPage }) {
  return (
    <div className={`geo-credits geo-credits-${page}`}>
      {page === "table" && <ResultsTable view={view} />}
      {page === "roll" && (
        <div className="geo-roll" style={{ "--roll": `${ROLL_MS}ms` } as React.CSSProperties}>
          {CREDIT_ROLL.map((block, i) =>
            block.kind === "title" ? (
              <h2 key={i}>{block.text}</h2>
            ) : block.kind === "thanks" ? (
              <p key={i} className="geo-roll-thanks">
                {block.text}
              </p>
            ) : (
              <section key={i}>
                {block.role && <h3>{block.role}</h3>}
                {block.names.map((name, j) => (
                  <p key={j}>{name}</p>
                ))}
              </section>
            ),
          )}
        </div>
      )}
      {page === "farewell" && <ProjectedFarewell />}
    </div>
  );
}

/** 結算表：各組每一題的得分（作廢的題目標「作廢」），最後是總分。知識王的題號標「知1、知2…」 */
function ResultsTable({ view }: { view: ScreenView }) {
  const rows = [...view.standings].sort((a, b) => a.rank - b.rank);
  const rounds = [...view.history].sort((a, b) => a.key - b.key);
  return (
    <div className="geo-results">
      {CREDIT_TABLE.title && <h2>{CREDIT_TABLE.title}</h2>}
      <table>
        <thead>
          <tr>
            <th>組別</th>
            {rounds.map((r) => (
              <th key={r.key}>
                {r.stage === "quiz" ? "知" : ""}
                {r.qIndex + 1}
              </th>
            ))}
            <th>總分</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.group}>
              <th style={{ color: groupColor(s.group) }}>
                #{s.rank} {groupName(s.group)}
              </th>
              {rounds.map((r) => (
                <td key={r.key} className={r.voided ? "void" : undefined}>
                  {r.voided ? "作廢" : (r.scores[s.group] ?? 0).toLocaleString()}
                </td>
              ))}
              <td className="total">{s.total.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
