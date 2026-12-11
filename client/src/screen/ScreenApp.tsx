import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { GROUPS } from "../../../shared/config.ts";
import type { DrawResult, GroupProgress, ScreenView } from "../../../shared/types.ts";
import { Roulette } from "../animations/Roulette.tsx";
import { ConnectionBar } from "../components/ConnectionBar.tsx";
import { FloorMap, type Marker } from "../components/FloorMap.tsx";
import { Standings } from "../components/Standings.tsx";
import { joinUrl, useCountdown, useGame } from "../connection.ts";
import { groupColor, groupName } from "../groups.ts";

/** 投影畫面：只顯示，不能操作 */
export function ScreenApp() {
  const { status, state, clockOffset } = useGame<ScreenView>("screen");

  let body: React.ReactNode = <main className="center">連線中…</main>;
  if (state) {
    switch (state.phase) {
      case "lobby":
        body = <Lobby view={state} />;
        break;
      case "question":
      case "locked":
        body = <QuestionShow view={state} clockOffset={clockOffset} />;
        break;
      case "reveal":
        body = <RevealShow view={state} />;
        break;
      case "draw":
        body = <DrawShow view={state} />;
        break;
      case "leaderboard":
      case "final":
        body = (
          <main className="center">
            <h1 className="title big">{state.phase === "final" ? "最終結果" : "目前排名"}</h1>
            <Standings standings={state.standings} />
          </main>
        );
        break;
    }
  }

  return (
    <div className="page screen">
      {status !== "online" && <ConnectionBar status={status} />}
      {body}
    </div>
  );
}

function Lobby({ view }: { view: ScreenView }) {
  const url = joinUrl(view.join);
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 600 }).then(setQr, () => setQr(null));
  }, [url]);

  return (
    <main className="lobby">
      <div className="lobby-left">
        <h1 className="title big">系館猜猜樂</h1>
        {qr && <img className="qr" src={qr} alt="加入遊戲 QR code" />}
        <p className="join-url">{url}</p>
      </div>
      <div className="lobby-right">
        <h2>已加入</h2>
        <GroupBars groups={view.groups} field="joined" />
      </div>
    </main>
  );
}

/** 各組人數（已加入 / 已作答） */
function GroupBars({ groups, field }: { groups: GroupProgress[]; field: "joined" | "answered" }) {
  return (
    <ul className="group-bars">
      {groups.map((g) => (
        <li key={g.group}>
          <span className="name" style={{ color: groupColor(g.group) }}>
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

function QuestionShow({ view, clockOffset }: { view: ScreenView; clockOffset: number }) {
  const left = useCountdown(view.deadline, clockOffset);
  const locked = view.phase === "locked";
  return (
    <main className="question-show">
      <header>
        <span>
          第 {view.qIndex + 1} / {view.qTotal} 題{view.mode === "board" && <span className="tag">黑板模式</span>}
        </span>
        <span className={`countdown ${!locked && left !== null && left <= 5 ? "urgent" : ""}`}>
          {locked ? "時間到" : `${left ?? "-"}`}
        </span>
      </header>
      {view.imageUrl && <img className="question-image" src={view.imageUrl} alt="題目照片" />}
      {view.mode === "board" ? (
        <footer>
          <span>代表</span>
          <ul className="group-bars">
            {view.draws.map((d) => (
              <li key={d.seq}>
                <span style={{ color: groupColor(d.group) }}>{groupName(d.group)}</span>
                <span>{d.winnerName ?? "—"}</span>
              </li>
            ))}
          </ul>
        </footer>
      ) : (
        <footer>
          <span>已作答</span>
          <GroupBars groups={view.groups} field="answered" />
        </footer>
      )}
    </main>
  );
}

function RevealShow({ view }: { view: ScreenView }) {
  const r = view.reveal;
  if (!r) return null;
  const floor = r.answer.floor;
  const onFloor = view.guesses.filter((g) => g.point.floor === floor);
  const markers: Marker[] = [
    ...onFloor.map((g) => ({ x: g.point.x, y: g.point.y, color: groupColor(g.group), kind: "dot" as const })),
    { x: r.answer.x, y: r.answer.y, color: "var(--color-signal)", kind: "star" },
  ];
  const wrongFloor = view.guesses.length - onFloor.length;

  return (
    <main className="reveal-show">
      <div className="reveal-map">
        <FloorMap floor={floor} markers={markers} />
      </div>
      <aside>
        {view.imageUrl && <img className="thumb" src={view.imageUrl} alt="題目照片" />}
        <h1 className="title">{r.answerName}</h1>
        <p>{floor}</p>
        {r.note && <p className="note">{r.note}</p>}
        <ul className="legend">
          {GROUPS.map((g) => (
            <li key={g.id}>
              <span className="dot" style={{ background: g.color }} />
              {g.name}
            </li>
          ))}
        </ul>
        {view.mode === "board" ? (
          <ul className="draw-done">
            {view.draws.map((d) => (
              <li key={d.seq}>
                <span style={{ color: groupColor(d.group) }}>{groupName(d.group)}</span>
                <span>{d.winnerName ?? "—"}</span>
                <span>{d.score.toLocaleString()}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">
            共 {view.guesses.length} 人作答，{wrongFloor} 人猜錯樓層
          </p>
        )}
      </aside>
    </main>
  );
}

function DrawShow({ view }: { view: ScreenView }) {
  const current = view.draws[view.draws.length - 1];
  const done = view.draws.slice(0, -1);
  // 黑板模式：這時候是在抽「上台的代表」，還沒有分數
  const board = view.mode === "board";
  return (
    <main className="draw-show">
      {current ? (
        <DrawCurrent key={current.seq} draw={current} board={board} />
      ) : (
        <section className="draw-current">
          <h1 className="title big">第 {view.qIndex + 1} 題</h1>
          <span className="tag">黑板模式</span>
          <p>每組抽出一位代表，上台在黑板上作答！</p>
        </section>
      )}
      <ul className="draw-done">
        {done.map((d) => (
          <li key={d.seq}>
            <span style={{ color: groupColor(d.group) }}>{groupName(d.group)}</span>
            <span>{d.winnerName ?? (board ? "（沒有成員）" : "（無人作答）")}</span>
            {!board && <span>{d.score.toLocaleString()}</span>}
          </li>
        ))}
      </ul>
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
      <Roulette
        candidates={draw.candidates}
        winner={draw.winnerName}
        color={groupColor(draw.group)}
        onDone={() => setFinished(true)}
      />
      <p className={`big-score ${finished ? "" : "invisible"}`}>
        {board ? "請上台！" : `${draw.score.toLocaleString()} 分`}
      </p>
    </section>
  );
}
