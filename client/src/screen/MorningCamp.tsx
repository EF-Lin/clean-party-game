import { useEffect, useState, type CSSProperties } from "react";
import QRCode from "qrcode";
import { GROUPS } from "../../../shared/config.ts";
import type { GroupProgress } from "../../../shared/types.ts";
import { FieldMascot, groupMascots } from "../components/FieldMascot.tsx";
import { Geologist } from "../components/Geologist.tsx";
import { PixelSprite, toSprite } from "../components/PixelSprite.tsx";
import { portraits } from "../components/characterArt.ts";
import { TENT } from "../geologist/GeoLayer.tsx";
import { LINES } from "../geologist/lines.ts";
import { groupColor, groupName } from "../groups.ts";
import { motionMode } from "../theme/motion.ts";
import { CampRidges, type RidgePalette } from "./BreakCamp.tsx";
import S from "../content/screen.json";
import { fill, Rich } from "../content/text.tsx";
import "../components/fieldNotebook.css";
import "../styleguide/morningCamp.css";

/** 老胡在大廳換一句台詞的間隔（毫秒，同 GeoLayer 的 LobbyGuide） */
const LINE_INTERVAL_MS = 7000;

/** 熄掉的營火：焦木、灰燼與一圈小石頭（與 GeoLayer.tsx 的 FIRE 同為 10×8） */
export const FIRE_OUT = toSprite([
  "..........",
  "..........",
  "..........",
  "...g..G...",
  "..ogGgGo..",
  ".oWkkwkWo.",
  "oNwgGGgwNo",
  "oooooooooo",
]);

/** 清晨日出的遠山與近山配色（左坡迎著朝陽偏暖杏、右坡偏晨霧藍紫） */
const DAWN_RIDGES: RidgePalette = {
  litBase: "#e5a57a",
  litLine: "#d48d63",
  midBase: "#b57e82",
  midLine: "#9f6c74",
  shadowBase: "#616a94",
  shadowLine: "#505982",
  snowLit: "#fff3d6",
  snowMid: "#f6ddc0",
  snowShadow: "#c8d0e8",
  edgeLit: "#ffdfb4",
  edgeDark: "#454c72",
  edgeSpur: "#7b6276",
  fog: "#efc19d",
  near: "#3d6254",
  nearRim: "#5c8c6e",
  treeA: "#2a4940",
  treeB: "#213c35",
};

/**
 * 開場大廳的投影畫面：清晨探勘營地（與中場休息的 BreakCamp 是同一個營地，換成日出配色）。
 * - 左：木頭告示牌，QR code 釘在板子上，下面是網址和已加入人數
 * - 中：標題「地質探勘」、門簾拉上的帳篷（TENT）、熄掉的營火（冒淡煙）、老胡與台詞輪播、五組吉祥物
 * - 右：野外筆記本，列出各組加入人數與進度條
 */
export function MorningCamp({
  groups,
  url,
  lineOffset = 0,
}: {
  groups: readonly GroupProgress[];
  url: string;
  /** 預覽用：手動切換台詞時加上偏移 */
  lineOffset?: number;
}) {
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 2, width: 600 }).then(setQr, () => setQr(null));
  }, [url]);

  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (motionMode() === "reduce") return;
    const timer = window.setInterval(() => setTick((n) => n + 1), LINE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, []);

  const line = LINES.lobby[(tick + lineOffset) % LINES.lobby.length];
  const joined = groups.reduce((sum, g) => sum + g.joined, 0);
  const byGroup = new Map(groups.map((g) => [g.group, g]));

  return (
    <main className="morning-camp" aria-label={S.stage.explore}>
      {/* 背景鋪滿整個螢幕（比 16:9 寬時左右也有天空和山）；內容在中間的 16:9 舞台裡 */}
      <div className="mc-sky" aria-hidden="true">
        <i className="mc-stars" />
        <i className="mc-cloud mc-cloud-1" />
        <i className="mc-cloud mc-cloud-2" />
        <i className="mc-cloud mc-cloud-3" />
        <i className="mc-sun" />
        <CampRidges palette={DAWN_RIDGES} className="mc-ridges" />
        <i className="mc-ground" />
      </div>

      <section className="mc-stage">
        <header className="mc-title">
          <p className="mc-title-tag">{S.morningCamp.stage}</p>
          <h1>{S.stage.explore}</h1>
        </header>

        <section className="mc-sign" aria-label={S.lobby.join}>
          <header>
            <h2>{S.lobby.join}</h2>
            <p>{S.lobby.scan}</p>
          </header>
          <div className="mc-board">
            <div className="mc-paper">
              {qr && <img src={qr} alt={S.lobby.qrAlt} />}
              <i /><i /><i /><i />
            </div>
          </div>
          <footer>
            <p className="mc-url">{url}</p>
            <p><Rich text={fill(S.lobby.joined, { n: joined })} /></p>
          </footer>
          <span className="mc-post" aria-hidden="true" />
        </section>

        <div className="mc-tent" aria-hidden="true"><PixelSprite sprite={TENT} /></div>
        <div className="mc-fire" aria-hidden="true"><PixelSprite sprite={FIRE_OUT} /></div>
        <span className="mc-smoke" aria-hidden="true"><i /><i /><i /></span>

        <p className="mc-bubble" key={line} aria-live="polite">{line}</p>
        <div className="mc-professor" role="img" aria-label={S.morningCamp.professorAlt}>
          <Geologist action="talk" flip hat="hard" />
        </div>

        <div className="mc-mascots" aria-label={S.morningCamp.mascotsAlt}>
          {Object.values(groupMascots).map((who, index) => (
            <div key={who} style={{ animationDelay: `${index * -0.55}s` }}>
              <PixelSprite sprite={portraits[who].explore} label={who} />
            </div>
          ))}
        </div>

        <div className="mc-notes">
          <section className="field-notebook mc-roster" aria-label={S.lobby.groupsLabel}>
            <header>
              <span className="field-notebook-label">FIELD NOTES</span>
              <h2>{S.lobby.groupsLabel}</h2>
              <p><Rich text={fill(S.lobby.joined, { n: joined })} /></p>
            </header>
            <ul className="mc-roster-list">
              {GROUPS.map((g) => {
                const stat = byGroup.get(g.id);
                const count = stat?.joined ?? 0;
                const total = stat?.total ?? 0;
                const pct = total > 0 ? Math.min(100, Math.round((count / total) * 100)) : 0;
                const full = total > 0 && count >= total;
                return (
                  <li
                    key={g.id}
                    data-full={full || undefined}
                    style={{ "--group": groupColor(g.id), "--pct": `${pct}%` } as CSSProperties}
                  >
                    <FieldMascot group={g.id} />
                    <span className="mc-roster-info">
                      <span className="mc-roster-name">{groupName(g.id)}</span>
                      <span className="mc-roster-bar" aria-hidden="true"><i /></span>
                    </span>
                    <span className="mc-roster-count">
                      {count}
                      {total > 0 && <small>/{total}</small>}
                      {full && <span className="mc-roster-check" aria-label={S.morningCamp.full}>✓</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </section>
    </main>
  );
}
