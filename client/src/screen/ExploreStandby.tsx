import type { ScreenView } from "../../../shared/types.ts";
import S from "../content/screen.json";
import { fill } from "../content/text.tsx";
import "../components/fieldNotebook.css";
import "./exploreStandby.css";

/**
 * 地質探勘每一題的待機畫面（照片還沒出來、還沒倒數）：
 * 野外筆記本翻到新的一頁，寫著第幾站，旁邊是還沒洗出來的照片。主持人按下一步才出題。
 * 和知識王出題前的「請主持人抽組」對應。
 */
export function ExploreStandby({ view }: { view: ScreenView }) {
  const n = view.qIndex + 1;
  return (
    <main className="explore-standby" aria-label={fill(S.standby.label, { n })}>
      <section className="field-notebook explore-standby-note">
        <header>
          <span className="field-notebook-label">FIELD NOTES</span>
          <h2>
            {fill(S.standby.station, { n })}<small>{fill(S.standby.total, { total: view.qTotal })}</small>
          </h2>
          <p>{S.stage.explore}</p>
        </header>
        <div className="explore-standby-body">
          {/* 不用 ol/li：筆記本的 li 是排名列的版面 */}
          <div className="explore-standby-steps">
            {S.standby.steps.map((step) => (
              <p key={step}>{fill(step, { seconds: view.timeLimit })}</p>
            ))}
          </div>
          <figure className="explore-standby-photo" aria-hidden="true">
            <span>?</span>
          </figure>
        </div>
      </section>
      <p className="explore-standby-wait">{S.standby.wait}</p>
    </main>
  );
}
