import type { GroupId } from "../../../shared/config.ts";
import type { FinaleRow } from "../../../shared/types.ts";
import { groupColor, groupName } from "../groups.ts";
import { HandheldScene } from "./HandheldScene.tsx";
import P from "../content/player.json";
import "../styleguide/grandFinale.css";

const digits = new Intl.NumberFormat("zh-TW");

/**
 * 整場總結算的手機版（聖誕掌機外框）：自己組揭曉前只顯示等待（不能先爆雷）；
 * 揭曉後顯示名次、組名、兩關分數、加減分（有才顯示）與總分。
 * rows 依名次排好（第 1 名在最前面）；revealed＝已揭曉幾組（從最後一名算起）。
 */
export function FinaleHandheld({ rows, revealed, group, sound = true, as: Tag = "main" }: {
  rows: readonly FinaleRow[];
  revealed: number;
  group: GroupId;
  sound?: boolean;
  /** 預覽頁裡已經有 main，改用 section */
  as?: "main" | "section";
}) {
  const index = rows.findIndex((row) => row.group === group);
  const row = index >= 0 ? rows[index] : null;
  const shown = row !== null && index >= rows.length - revealed;
  const champ = shown && row.rank === 1;
  const G = P.final.grand;
  return (
    <Tag className="handheld-live handheld-shell" data-stage="quiz" aria-label={P.final.title}>
      <div className="handheld-screen" data-view={champ ? "selected" : undefined} data-group={group}>
        {/* 揭曉時換 key：吉祥物從等待（看投影）換成上台的樣子 */}
        <HandheldScene key={`${group}-${shown}`} group={group} festive picked={champ} watching={!shown} outcome={null} sound={sound} />
        <div className="handheld-message" aria-live="polite">
          {!shown || !row ? (
            <>
              <h2>{G.wait}</h2>
              <p>{G.waitHint}</p>
            </>
          ) : (
            <div className="gf-phone-result">
              <p className="gf-phone-rank">
                {champ ? P.final.champ : <>{G.rankBefore}{row.rank} <small>{G.rankAfter}</small></>}
              </p>
              <p className="gf-phone-group" style={{ color: groupColor(group) }}>{groupName(group)}</p>
              <dl className="gf-phone-scores">
                <dt>{G.explore}</dt><dd>{digits.format(row.explore)}</dd>
                <dt>{G.quiz}</dt><dd>{digits.format(row.quiz)}</dd>
                {row.adjust !== 0 && (
                  <>
                    <dt>{G.adjust}</dt>
                    <dd>{row.adjust > 0 ? "+" : "−"}{digits.format(Math.abs(row.adjust))}</dd>
                  </>
                )}
                <dt className="total">{G.total}</dt><dd className="total">{digits.format(row.total)}</dd>
              </dl>
            </div>
          )}
        </div>
      </div>
    </Tag>
  );
}
