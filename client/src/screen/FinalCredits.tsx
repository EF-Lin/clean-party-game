import { useEffect, useState } from "react";
import type { ScreenView } from "../../../shared/types.ts";
import { CREDITS } from "../geologist/credits.ts";
import { groupColor, groupName } from "../groups.ts";
import { ProjectedFarewell } from "./Farewell.tsx";

/** 留 12 秒給主持人與玩家看完冠軍和總排名。 */
export function FinalCredits({ view }: { view: ScreenView }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShow(true), 12000);
    return () => window.clearTimeout(timer);
  }, []);
  return show ? <Credits view={view} /> : null;
}

/** 片尾各段的長度（毫秒） */
const TABLE_MS = 10000;
const ROLL_MS = 22000;
type CreditsPage = "table" | "roll" | "farewell";

/** 片尾。start 給預覽頁用：直接從某一段開始播 */
export function Credits({ view, start = "table" }: { view: ScreenView; start?: CreditsPage }) {
  const [page, setPage] = useState<CreditsPage>(start);
  useEffect(() => {
    // 從 start 那一段開始算時間
    const skip = start === "table" ? 0 : start === "roll" ? TABLE_MS : TABLE_MS + ROLL_MS;
    const at = (ms: number) => Math.max(0, ms - skip);
    const timers = [
      start === "table" && setTimeout(() => setPage("roll"), at(TABLE_MS)),
      start !== "farewell" && setTimeout(() => setPage("farewell"), at(TABLE_MS + ROLL_MS)),
    ];
    return () => timers.forEach((t) => t && clearTimeout(t));
  }, [start]);
  return (
    <div className={`geo-credits geo-credits-${page}`}>
      {page === "table" && <ResultsTable view={view} />}
      {page === "roll" && (
        <div className="geo-roll" style={{ "--roll": `${ROLL_MS}ms` } as React.CSSProperties}>
          <h2>地質探勘</h2>
          {CREDITS.map((s) => (
            <section key={s.role}>
              <h3>{s.role}</h3>
              {s.names.map((name) => (
                <p key={name}>{name}</p>
              ))}
            </section>
          ))}
          <section>
            <h3>主角</h3>
            <p>老胡</p>
          </section>
          <p className="geo-roll-thanks">感謝大家一起探勘！</p>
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
      <h2>探勘紀錄</h2>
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
