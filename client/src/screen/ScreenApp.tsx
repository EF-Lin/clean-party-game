import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { GROUPS } from "../../../shared/config.ts";
import { FieldMascot } from "../components/FieldMascot.tsx";
import type { GroupProgress, ScreenView } from "../../../shared/types.ts";
import { joinUrl, useGame } from "../connection.ts";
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

/** 投影畫面：只顯示，不能操作 */
export function ScreenApp() {
  const { status, state, clockOffset, snapshotConnection } = useGame<ScreenView>("screen");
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
    <div className="page screen" data-stage={state?.stage ?? "explore"}>
      {body}
      {/* 地質主題的 RPG 元素（老胡、轉場、營地等）；知識王階段不畫 */}
      <GeoLayer view={state} />
      {/* 階段交接與知識王換畫面的緞帶 */}
      <StageTransition view={state} connection={snapshotConnection} />
      {/* 疊在畫面上，不推擠版面 */}
      <ScreenOffline status={status} hasState={!!state} />
    </div>
  );
}

/** 大廳；中場休息（知識王結束、地質探勘開始前）改用 BreakCamp 的營地畫面 */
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
              中場休息 <small>地質探勘即將開始</small>
            </>
          ) : view.stage === "quiz" ? (
            "酒精知識王"
          ) : (
            "地質探勘"
          )}
        </h1>
      </header>
      <div className="lobby-content">
        <section className="lobby-join" aria-label="加入遊戲">
          {qr && <img className="qr" src={qr} alt="加入遊戲 QR code" />}
          <p className="join-url">{url}</p>
        </section>
        {pause ? (
          <section className="lobby-groups lobby-standings" aria-label="目前排名">
            <h2>知識王結束，目前排名</h2>
            <Standings standings={view.standings} fieldMascots />
            <p className="hint">
              還沒加入的人請掃 QR code（已加入 <b>{joined}</b> 人）
            </p>
          </section>
        ) : (
          <section className="lobby-groups" aria-label="各組加入人數">
            <h2>
              已加入 <b>{joined}</b> 人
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
