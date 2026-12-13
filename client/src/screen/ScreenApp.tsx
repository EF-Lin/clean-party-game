import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import type { DrawResult, GroupProgress, ScreenView } from "../../../shared/types.ts";
import { Geode } from "../animations/Geode.tsx";
import { joinUrl, useGame } from "../connection.ts";
import { GeoLayer } from "../geologist/GeoLayer.tsx";
import { groupColor, groupName } from "../groups.ts";
import { QuestionShow } from "./QuestionShow.tsx";
import { RevealShow } from "./RevealShow.tsx";
import { ScreenOffline, SoundBadge } from "./ScreenOverlays.tsx";
import { Standings } from "../components/Standings.tsx";
import { FinalShow, LeaderboardShow } from "./StandingsShow.tsx";
import { playSound } from "./sound.ts";
import { useStageTheme } from "../theme/theme.ts";

/** 投影畫面：只顯示，不能操作 */
export function ScreenApp() {
  const { status, state, clockOffset } = useGame<ScreenView>("screen");
  useStageTheme(state?.stage);

  let body: React.ReactNode = <main className="center" />;
  if (state) {
    switch (state.phase) {
      case "lobby":
      case "break":
        body = <Lobby view={state} />;
        break;
      case "question":
      case "locked":
        body = <QuestionShow view={state} clockOffset={clockOffset} />;
        break;
      case "reveal":
        body =
          state.mode === "quiz" ? (
            <QuestionShow view={state} clockOffset={clockOffset} />
          ) : (
            <RevealShow key={`${state.stage}-${state.qIndex}`} view={state} />
          );
        break;
      case "draw":
        body = <DrawShow view={state} />;
        break;
      case "leaderboard":
        body = <LeaderboardShow view={state} />;
        break;
      case "final":
        body = <FinalShow view={state} />;
        break;
    }
  }

  return (
    <div className="page screen">
      {body}
      {/* 地質主題的 RPG 元素（老胡、轉場、營地等）；知識王階段不畫 */}
      <GeoLayer view={state} />
      {/* 疊在畫面上，不推擠版面 */}
      <ScreenOffline status={status} hasState={!!state} />
      <SoundBadge />
    </div>
  );
}

/** 大廳；中場休息（知識王結束、地質探勘開始前）也用這個畫面，右邊改成目前排名 */
function Lobby({ view }: { view: ScreenView }) {
  const pause = view.phase === "break";
  const url = joinUrl(view.join);
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 4, width: 600 }).then(setQr, () => setQr(null));
  }, [url]);

  // 有人加入時「叮」一下
  const joined = view.groups.reduce((n, g) => n + g.joined, 0);
  const lastJoined = useRef(joined);
  useEffect(() => {
    if (joined > lastJoined.current) playSound("join");
    lastJoined.current = joined;
  }, [joined]);

  return (
    <main className="lobby">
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
            "地質知識王"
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
            <Standings standings={view.standings} />
            <p className="hint">
              還沒加入的人請掃 QR code（已加入 <b>{joined}</b> 人）
            </p>
          </section>
        ) : (
          <section className="lobby-groups" aria-label="各組加入人數">
            <h2>
              已加入 <b>{joined}</b> 人
            </h2>
            <GroupBars groups={view.groups} field="joined" />
          </section>
        )}
      </div>
    </main>
  );
}

/** 各組人數（已加入） */
function GroupBars({ groups, field }: { groups: GroupProgress[]; field: "joined" | "answered" }) {
  return (
    <ul className="group-bars">
      {groups.map((g) => (
        <li key={g.group}>
          <span
            className="name"
            style={{ color: `color-mix(in srgb, ${groupColor(g.group)} 75%, var(--color-paper))` }}
          >
            {groupName(g.group)}
          </span>
          <span className="count">
            {g[field]}/{g.total}
          </span>
        </li>
      ))}
    </ul>
  );
}

function DrawShow({ view }: { view: ScreenView }) {
  const current = view.draws[view.draws.length - 1];
  const done = view.draws.slice(0, -1);
  // 黑板模式、知識王：這時候是在抽「上台的代表」
  const board = view.mode === "board" || view.mode === "quiz";
  const quizGroups = view.mode === "quiz" ? (view.quiz?.groups ?? []) : null;
  return (
    <main className={`draw-show${current ? "" : " intro"}`}>
      {current ? (
        <DrawCurrent key={current.seq} draw={current} board={board} />
      ) : quizGroups ? (
        <section className="draw-current">
          <h1 className="title big">地質知識王 第 {view.qIndex + 1} 題</h1>
          {quizGroups.length === 0 ? (
            <p>即將抽出上台的組…</p>
          ) : (
            <>
              <p className="quiz-versus">
                {quizGroups.map((g, i) => (
                  <span key={g}>
                    {i > 0 && <span className="quiz-vs"> VS </span>}
                    <span style={{ color: groupColor(g) }}>{groupName(g)}</span>
                  </span>
                ))}
              </p>
              <p>每組抽出一位代表上台回答！</p>
            </>
          )}
        </section>
      ) : (
        <section className="draw-current">
          <h1 className="title big">第 {view.qIndex + 1} 題</h1>
          <span className="tag">黑板模式</span>
          <p>每組抽出一位代表，上台在黑板上作答！</p>
        </section>
      )}
      {current && (
        <ul className="draw-done">
          {done.map((d) => (
            <li key={d.seq}>
              <span style={{ color: groupColor(d.group) }}>{groupName(d.group)}</span>
              <span>{d.winnerName ?? (board ? "（沒有成員）" : "（無人作答）")}</span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

/** 正在抽的這一組。每抽一組會用新的 key 重新掛載，動畫與「播完了沒」都從頭開始 */
function DrawCurrent({ draw, board }: { draw: DrawResult; board: boolean }) {
  const [finished, setFinished] = useState(false);
  return (
    <section className="draw-current">
      <h1 className="title big" style={{ color: groupColor(draw.group) }}>
        {groupName(draw.group)}
      </h1>
      <Geode
        candidates={draw.candidates}
        winner={draw.winnerName}
        color={groupColor(draw.group)}
        onDone={() => setFinished(true)}
        onTick={() => playSound("rouletteTick")}
        onBang={() => playSound("bang")}
      />
      <p className={`big-score ${finished ? "" : "invisible"}`}>
        {/* 抽人一律在揭曉前，這時還沒有分數；一般模式的分數在揭曉時公布 */}
        {board ? "請上台！" : draw.winnerName ? "分數揭曉時公布！" : "這組無人作答"}
      </p>
    </section>
  );
}
