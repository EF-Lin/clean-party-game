import { useCallback, useEffect, useState } from "react";
import {
  RETURN_DURATION_MS,
  RETURN_SCENES,
  RETURN_TIMELINE,
  ReturnHandoffStage,
  useReturnHandoff,
  type ReturnScene,
} from "../screen/ReturnHandoff.tsx";
import { StudyRoom } from "../screen/StudyRoom.tsx";
import { motionMode } from "../theme/motion.ts";

const SCENE_LABELS: Record<ReturnScene, string> = {
  clear: "1. 營地 CLEAR",
  march: "2. 走回小屋",
  toast: "3. 換裝・壁爐舉杯",
};

const DEMO_JOINED = [12, 15, 9, 11, 8];
const DEMO_TOTALS = [14, 15, 13, 12, 10];

/** 反向銜接動畫（中場營地 → 知識王大廳）的獨立預覽：/styleguide?preview=return-handoff */
export function ReturnHandoffPreview() {
  const [run, setRun] = useState(0);
  const [skip, setSkip] = useState(false);
  const [pinned, setPinned] = useState<ReturnScene | "study" | null>("clear");
  const [done, setDone] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const onDone = useCallback(() => setDone(true), []);
  const playing = pinned === null && run > 0 && !skip && !done;
  const { scene: autoScene, fading } = useReturnHandoff(pinned === null ? run : 0, skip, onDone);
  const showStudy = pinned === "study" || (pinned === null && done);
  const scene: ReturnScene = pinned && pinned !== "study" ? pinned : autoScene;
  // 進到第 3 幕就先在底下預掛載 StudyRoom，淡出接上大廳時不會閃爍
  const mountStudy = showStudy || scene === "toast";

  // 播放時計時顯示（僅供預覽檢視節奏）
  useEffect(() => {
    if (!playing) return;
    const start = performance.now();
    const t = window.setInterval(() => {
      setElapsed(Math.min(RETURN_DURATION_MS, Math.round(performance.now() - start)));
    }, 100);
    return () => window.clearInterval(t);
  }, [playing, run]);

  function startPlay() {
    setPinned(null);
    setSkip(false);
    setDone(false);
    setElapsed(0);
    setRun((r) => r + 1);
  }

  function jumpTo(target: ReturnScene | "study") {
    setPinned(target);
    setSkip(false);
    setDone(target === "study");
    setElapsed(target === "study" ? RETURN_DURATION_MS : RETURN_TIMELINE[RETURN_SCENES.indexOf(target)]);
  }

  return (
    <main className="rh-preview" aria-label="反向銜接動畫預覽">
      <nav>
        <div>
          <a href="/styleguide">‹ 樣式預覽</a>
          <a href="/styleguide?preview=screen&phase=break">‹ 夜晚探勘營地</a>
          <a href="/styleguide?preview=study">聖誕研究室 ›</a>
        </div>
        <span className="rh-status">
          {showStudy
            ? "已接上知識王大廳（10.0s）"
            : `${SCENE_LABELS[scene]}・${(elapsed / 1000).toFixed(1)}s / ${(RETURN_DURATION_MS / 1000).toFixed(0)}s`}
        </span>
      </nav>

      <div className="rh-preview-frame">
        {mountStudy && (
          <div className="rh-preview-study">
            <StudyRoom
              playerUrl="https://example.invalid/"
              joined={DEMO_JOINED}
              totals={DEMO_TOTALS}
              playing={motionMode() !== "reduce"}
            />
          </div>
        )}
        {!showStudy && (
          <div className="rh-handoff-layer" data-fading={pinned === null && fading ? "" : undefined}>
            <ReturnHandoffStage key={pinned ? `pin-${pinned}` : `run-${run}`} scene={scene} hold={pinned !== null} />
          </div>
        )}
      </div>

      <div className="rh-controls">
        <button type="button" onClick={startPlay} disabled={playing}>
          {run > 0 ? "重播（10 秒）" : "試播銜接（10 秒）"}
        </button>
        <button type="button" onClick={() => jumpTo("toast")} disabled={scene === "toast" && !showStudy}>
          略過到 STAGE 2
        </button>
        <span className="rh-divider" aria-hidden="true" />
        {RETURN_SCENES.map((s) => (
          <button
            key={s}
            type="button"
            className={!showStudy && scene === s ? "active" : undefined}
            onClick={() => jumpTo(s)}
          >
            {SCENE_LABELS[s]}
          </button>
        ))}
        <button type="button" className={showStudy ? "active" : undefined} onClick={() => jumpTo("study")}>
          4. 知識王大廳
        </button>
      </div>
    </main>
  );
}
