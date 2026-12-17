import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { GROUPS } from "../../../shared/config.ts";
import { FieldMascot } from "../components/FieldMascot.tsx";
import type { GroupProgress, ScreenView } from "../../../shared/types.ts";
import { joinUrl, useGame } from "../connection.ts";
import { withInterlude } from "../interlude.ts";
import { GeoLayer } from "../geologist/GeoLayer.tsx";
import { groupColor, groupName } from "../groups.ts";
import { DrawShow } from "./DrawShow.tsx";
import { QuestionShow } from "./QuestionShow.tsx";
import { RevealShow } from "./RevealShow.tsx";
import { motionReduced, ScreenOffline } from "./ScreenOverlays.tsx";
import { StageTransition } from "./StageTransition.tsx";
import { StudyRoom } from "./StudyRoom.tsx";
import { ArcadeLeaderboard } from "./ArcadeBoard.tsx";
import { QuizTelevision } from "./QuizTelevision.tsx";
import { useStageMusic } from "./stageMusic.ts";
import { Standings } from "../components/Standings.tsx";
import { FinalShow, LeaderboardShow } from "./StandingsShow.tsx";
import { playSound } from "./sound.ts";
import { useStageTheme } from "../theme/theme.ts";
import "./quizProjection.css";
import { BreakCamp } from "./BreakCamp.tsx";
import { ExploreStandby } from "./ExploreStandby.tsx";
import { FreezeOverlay } from "../components/freeze/FreezeOverlay.tsx";
import S from "../content/screen.json";
import { fill, Rich } from "../content/text.tsx";

/** 顯示「測試題」標籤的階段 */
const PRACTICE_PHASES: readonly ScreenView["phase"][] = ["draw", "question", "locked", "reveal", "leaderboard"];

/** 投影畫面：只顯示，不能操作 */
export function ScreenApp() {
  const { status, state: raw, clockOffset, snapshotConnection } = useGame<ScreenView>("screen");
  // 插播時照插播的那一段來畫（見 interlude.ts）
  const state = useMemo(() => raw && withInterlude(raw), [raw]);
  useStageTheme(state?.stage);
  useStageMusic(state);
  const previous = useRef<{ phase: ScreenView["phase"]; connection: number } | null>(null);
  const animateLeaderboard = previous.current?.connection === snapshotConnection && previous.current.phase !== "leaderboard";
  useEffect(() => {
    if (state) previous.current = { phase: state.phase, connection: snapshotConnection };
  }, [state, snapshotConnection]);

  let body: React.ReactNode = <main className="center" />;
  if (state) {
    switch (state.phase) {
      case "lobby":
      case "break":
        body = <Lobby view={state} />;
        break;
      case "question":
      case "locked":
        body = state.mode === "quiz" ? (
          <QuizTelevision key={`quiz-${snapshotConnection}-${state.qIndex}`} view={state} clockOffset={clockOffset} />
        ) : state.mode === "phone" && state.phase === "question" && state.deadline === null && !state.frozen ? (
          <ExploreStandby key={`standby-${state.qIndex}`} view={state} />
        ) : <QuestionShow view={state} clockOffset={clockOffset} />;
        break;
      case "reveal":
        body =
          state.mode === "quiz" ? (
            <QuizTelevision key={`quiz-${snapshotConnection}-${state.qIndex}`} view={state} clockOffset={clockOffset} />
          ) : (
            <RevealShow key={`${state.stage}-${state.qIndex}`} view={state} />
          );
        break;
      case "draw":
        body = <DrawShow key={state.mode === "quiz" ? `quiz-${snapshotConnection}-${state.qIndex}` : state.mode}
          view={state} clockOffset={clockOffset} />;
        break;
      case "leaderboard":
        body = state.stage === "quiz" ? (
          <ArcadeLeaderboard key={`quiz-${snapshotConnection}-${state.qIndex}`} view={state} animate={animateLeaderboard} />
        ) : <LeaderboardShow view={state} />;
        break;
      case "final":
        body = <FinalShow view={state} />;
        break;
    }
  }

  return (
    // 冰封中：底下的畫面停住（data-frozen 的規則在 freeze.css），最上層蓋冰封畫面
    <div className="page screen" data-stage={state?.stage ?? "explore"} data-frozen={state?.frozen ? "" : undefined}>
      {body}
      {/* 地質主題的 RPG 元素（老胡、轉場、營地等）；知識王階段不畫 */}
      <GeoLayer view={state} />
      {/* 測試題：畫面上方的小標籤（插播時 withInterlude 已把階段換掉，不會顯示） */}
      {state?.practice && PRACTICE_PHASES.includes(state.phase) && <p className="practice-badge">{S.practice}</p>}
      {/* 階段交接與知識王換畫面的緞帶 */}
      <StageTransition view={state} connection={snapshotConnection} />
      {/* 冰封畫面蓋在老胡和轉場上面；斷線提示仍在最上層 */}
      {state?.frozen && <FreezeOverlay surface="screen" />}
      {/* 疊在畫面上，不推擠版面 */}
      <ScreenOffline status={status} hasState={!!state} />
    </div>
  );
}

/** 大廳；中場休息改用 BreakCamp 的營地畫面 */
function Lobby({ view }: { view: ScreenView }) {
  const url = joinUrl(view.join);
  // 有人加入時「叮」一下
  const joined = view.groups.reduce((n, g) => n + g.joined, 0);
  const lastJoined = useRef(joined);
  useEffect(() => {
    if (joined > lastJoined.current) playSound("join");
    lastJoined.current = joined;
  }, [joined]);

  if (view.phase === "lobby" && view.stage === "quiz") {
    const counts = GROUPS.map(({ id }) => view.groups.find(group => group.group === id));
    return <main className="study-screen" aria-label="酒精知識王大廳">
      <StudyRoom playerUrl={url} joined={counts.map(group => group?.joined ?? 0)}
        totals={counts.map(group => group?.total ?? 0)} playing={!motionReduced()} />
      <p className="study-join-url">{url}</p>
    </main>;
  }

  // 中場休息：夜晚的探勘營地
  if (view.phase === "break") return <BreakCamp view={view} url={url} joined={joined} />;

  return <StandardLobby view={view} url={url} joined={joined} />;
}

function StandardLobby({ view, url, joined }: { view: ScreenView; url: string; joined: number }) {
  const pause = view.phase === "break";
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 4, width: 600 }).then(setQr, () => setQr(null));
  }, [url]);

  return (
    <main className={`lobby${pause ? " pause" : ""}`}>
      <div className="lobby-illustrations" aria-hidden="true">
        <span className="lobby-snowflake" />
        <span className="lobby-snowflake lobby-snowflake-right" />
        <span className="lobby-tree" />
        <span className="lobby-santa" />
        <span className="lobby-reindeer" />
        <span className="lobby-snowman" />
      </div>
      <header className="lobby-heading">
        <h1 className="title big">
          {pause ? (
            <>
              {S.break.title} <small>{S.break.body}</small>
            </>
          ) : view.stage === "quiz" ? (
            S.stage.quiz
          ) : (
            S.stage.explore
          )}
        </h1>
      </header>
      <div className="lobby-content">
        <section className="lobby-join" aria-label={S.lobby.join}>
          {qr && <img className="qr" src={qr} alt={S.lobby.qrAlt} />}
          <p className="join-url">{url}</p>
        </section>
        {pause ? (
          <section className="lobby-groups lobby-standings" aria-label={S.lobby.standings}>
            <h2>{S.lobby.standings}</h2>
            <Standings standings={view.standings} fieldMascots />
            <p className="hint">
              <Rich text={fill(S.lobby.notJoined, { n: joined })} />
            </p>
          </section>
        ) : (
          <section className="lobby-groups" aria-label={S.lobby.groupsLabel}>
            <h2>
              <Rich text={fill(S.lobby.joined, { n: joined })} />
            </h2>
            <GroupBars groups={view.groups} field="joined" explore={view.stage !== "quiz"} />
          </section>
        )}
      </div>
    </main>
  );
}

/** 各組人數（已加入） */
function GroupBars({ groups, field, explore }: { groups: GroupProgress[]; field: "joined" | "answered"; explore: boolean }) {
  return (
    <ul className="group-bars">
      {groups.map((g) => (
        <li key={g.group}>
          <span
            className="name"
            style={{ color: `color-mix(in srgb, ${groupColor(g.group)} 75%, var(--color-paper))` }}
          >
            {explore && <FieldMascot group={g.group} />}{groupName(g.group)}
          </span>
          <span className="count">
            {g[field]}/{g.total}
          </span>
        </li>
      ))}
    </ul>
  );
}
