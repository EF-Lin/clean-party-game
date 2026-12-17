import type { FinalScene } from "../../../shared/types.ts";
import { CREDIT_ROLL } from "../geologist/credits.ts";
import { ProjectedFarewell } from "./Farewell.tsx";
import { StarNote } from "./StarNote.tsx";

/** 製作名單往上捲完的時間（毫秒）；捲完停在空白夜空，等主持人按下一步 */
const ROLL_MS = 22000;
type CreditsPage = Exclude<FinalScene, "standings">;

/** 片尾：播哪一段由主持人按「下一步」決定（伺服器的 finalScene），不會自己換頁 */
export function Credits({ page }: { page: CreditsPage }) {
  return (
    <div className={`geo-credits geo-credits-${page}`}>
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
      {page === "star" && <StarNote />}
    </div>
  );
}
