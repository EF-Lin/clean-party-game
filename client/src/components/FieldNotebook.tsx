import { GROUPS } from "../../../shared/config.ts";
import type { GroupId } from "../../../shared/config.ts";
import type { GroupStanding, RoundHistory, Stage } from "../../../shared/types.ts";
import { FieldMascot } from "./FieldMascot.tsx";
import { groupColor, groupName } from "../groups.ts";
import S from "../content/screen.json";
import { fill } from "../content/text.tsx";
import "./fieldNotebook.css";

/**
 * 野外筆記本：用鉛筆手寫的樣子列出各組排名（地質探勘風格的排行榜）。
 * - 一組一行：名次、吉祥物、組名、總分；第一名用紅筆圈起來
 * - 組名下面用「正」字記號記答對題數（一個「正」= 5 題）
 * - 字級跟著外層的 font-size，放在哪個畫面都可以縮放
 *
 * 只顯示伺服器送來的資料：名次與總分來自 standings；答對題數是數 history 裡
 * 指定階段、沒有作廢、而且該組得分大於 0 的題目，不重新計分。
 */
export function FieldNotebook({ standings, history, stage, title, note }: {
  standings: GroupStanding[];
  history: RoundHistory[];
  /** 「正」字要數哪一個階段的題目 */
  stage: Stage;
  title: string;
  note?: string;
}) {
  const order = (g: GroupId) => GROUPS.findIndex(x => x.id === g);
  const rows = [...standings].sort((a, b) => a.rank - b.rank || order(a.group) - order(b.group));
  const rounds = history.filter(round => round.stage === stage && !round.voided);
  const correct = (group: GroupId) => rounds.filter(round => (round.scores[group] ?? 0) > 0).length;

  return <section className="field-notebook" aria-label={title}>
    <header>
      <span className="field-notebook-label">FIELD NOTES</span>
      <h2>{title}</h2>
      {note && <p>{note}</p>}
    </header>
    <ol>
      {rows.map(row => <li key={row.group} data-first={row.rank === 1 || undefined}
        style={{ "--group": groupColor(row.group) } as React.CSSProperties}>
        <span className="field-notebook-rank" aria-label={fill(S.notebook.rank, { rank: row.rank })}>{row.rank}</span>
        <FieldMascot group={row.group} />
        <span className="field-notebook-who">
          <span className="field-notebook-name">{groupName(row.group)}</span>
          <Tally count={correct(row.group)} />
        </span>
        <span className="field-notebook-score">{row.total}<small>{S.notebook.points}</small></span>
      </li>)}
    </ol>
  </section>;
}

/** 「正」字的五筆，照書寫順序 */
const STROKES = ["M1 1H9", "M5 1V9", "M5 5H8", "M2 5V9", "M1 9H9"];

/** 「正」字記號：滿 5 筆一個字，最後一個字只畫到剩下的筆數 */
function Tally({ count }: { count: number }) {
  const full = Math.floor(count / 5);
  const rest = count % 5;
  const marks = [...Array<number>(full).fill(5), ...(rest ? [rest] : [])];
  return <span className="field-notebook-tally" role="img" aria-label={fill(S.notebook.tally, { n: count })}>
    {marks.map((strokes, index) => <svg key={index} viewBox="0 0 10 10" aria-hidden="true">
      <path d={STROKES.slice(0, strokes).join("")} />
    </svg>)}
  </span>;
}
