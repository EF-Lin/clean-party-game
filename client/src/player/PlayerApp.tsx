import { useEffect, useMemo, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { FLOORS, GROUPS, type Floor, type GroupId } from "../../../shared/config.ts";
import type { MapPoint } from "../../../shared/scoring.ts";
import type { PlayerView, SubmitAck } from "../../../shared/types.ts";
import { ConnectionBar } from "../components/ConnectionBar.tsx";
import { FloorMap, type Marker } from "../components/FloorMap.tsx";
import { Standings } from "../components/Standings.tsx";
import { deviceToken, useCountdown, useGame, useMounted } from "../connection.ts";
import { groupColor, groupName } from "../groups.ts";

/** 投影的輪盤動畫大約多久（毫秒）；手機等這麼久才公布結果 */
const ROULETTE_DELAY = 3800;

/** 玩家（手機）畫面 */
export function PlayerApp() {
  const token = useMemo(deviceToken, []);
  const { socket, status, state, clockOffset } = useGame<PlayerView>("player", { token });

  // 原本有身分、後來沒了 = 被主持人剔除或解除綁定
  const hadMe = useRef(false);
  const [lostMe, setLostMe] = useState(false);
  useEffect(() => {
    if (!state) return;
    if (state.me) {
      hadMe.current = true;
      setLostMe(false);
    } else if (hadMe.current) {
      hadMe.current = false;
      setLostMe(true);
    }
  }, [state]);

  return (
    <div className="page player">
      <ConnectionBar status={status} />
      {lostMe && !state?.me && (
        <div className="notice">主持人已解除你的手機綁定。可以重新選名字；找不到自己的名字請找主持人。</div>
      )}
      {!state || !socket ? (
        <main className="center">連線中…</main>
      ) : !state.me ? (
        <NamePicker socket={socket} view={state} />
      ) : (
        <Game socket={socket} view={state} clockOffset={clockOffset} />
      )}
    </div>
  );
}

// ───────── 選名字 ─────────

function NamePicker({ socket, view }: { socket: Socket; view: PlayerView }) {
  const [group, setGroup] = useState<GroupId | null>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<{ id: string; name: string; group: GroupId } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const list = (view.roster ?? []).filter(
    (p) => (!group || p.group === group) && (!query || p.name.includes(query.trim())),
  );

  async function confirm() {
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      const res: SubmitAck = await socket.timeout(5000).emitWithAck("player:claim", picked.id);
      if (!res.ok) setError(res.error);
    } catch {
      setError("網路不穩，請再按一次");
    }
    setBusy(false);
  }

  if (picked) {
    return (
      <main className="center">
        <p>你是</p>
        <h1 className="title">{picked.name}</h1>
        <p style={{ color: groupColor(picked.group) }}>{groupName(picked.group)}</p>
        <p className="hint">選定後就不能自己更改喔</p>
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button className="secondary" onClick={() => setPicked(null)} disabled={busy}>
            不是
          </button>
          <button onClick={confirm} disabled={busy}>
            {busy ? "確認中…" : "對，是我！"}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="picker">
      <h2>你是誰？</h2>
      <input
        className="search"
        placeholder="搜尋名字"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="tabs">
        <button className={group === null ? "active" : ""} onClick={() => setGroup(null)}>
          全部
        </button>
        {GROUPS.map((g) => (
          <button
            key={g.id}
            className={group === g.id ? "active" : ""}
            onClick={() => setGroup(g.id)}
          >
            {g.name}
          </button>
        ))}
      </div>
      <ul className="name-list">
        {list.map((p) => (
          <li key={p.id}>
            <button
              disabled={p.taken}
              onClick={() => setPicked(p)}
              style={{ "--g": groupColor(p.group) } as React.CSSProperties}
            >
              {p.name}
              {p.taken && <small>（已被選走）</small>}
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="hint">找不到，請找主持人</li>}
      </ul>
    </main>
  );
}

// ───────── 遊戲中 ─────────

function Game({ socket, view, clockOffset }: { socket: Socket; view: PlayerView; clockOffset: number }) {
  const me = view.me!;
  const header = (
    <header className="me-bar">
      <span>{me.name}</span>
      <span style={{ color: groupColor(me.group) }}>{groupName(me.group)}</span>
      {view.qIndex >= 0 && view.phase !== "final" && (
        <span>
          第 {view.qIndex + 1}/{view.qTotal} 題
        </span>
      )}
    </header>
  );

  let body: React.ReactNode;
  // 黑板模式：手機只是看結果，作答在黑板上
  if (view.mode === "board" && ["draw", "question", "locked", "reveal"].includes(view.phase)) {
    return (
      <>
        {header}
        <BoardStatus view={view} />
      </>
    );
  }
  switch (view.phase) {
    case "lobby":
      body = (
        <main className="center">
          <h1 className="title">嗨，{me.name}！</h1>
          <p>等待主持人開始遊戲…</p>
          <p className="hint">看前面的投影幕，題目會出現在那裡</p>
        </main>
      );
      break;
    case "question":
      body = view.myGuess ? (
        <Waiting text="已送出" sub="等待揭曉…" />
      ) : (
        <Answering key={view.qIndex} socket={socket} view={view} clockOffset={clockOffset} />
      );
      break;
    case "locked":
      body = view.myGuess ? (
        <Waiting text="已送出" sub="等待揭曉…" />
      ) : (
        <Waiting text="時間到！" sub="這題沒有作答" />
      );
      break;
    case "reveal":
      body = <MyResult view={view} />;
      break;
    case "draw":
      body = <DrawStatus view={view} />;
      break;
    case "leaderboard":
    case "final":
      body = (
        <main className="center">
          <h2>{view.phase === "final" ? "最終結果" : "目前排名"}</h2>
          <Standings standings={view.standings} highlight={me.group} />
        </main>
      );
      break;
  }

  return (
    <>
      {header}
      {body}
    </>
  );
}

function Waiting({ text, sub }: { text: string; sub?: string }) {
  return (
    <main className="center">
      <h1 className="title">{text}</h1>
      {sub && <p>{sub}</p>}
    </main>
  );
}

/** 作答中：選樓層、點地圖、送出 */
function Answering({ socket, view, clockOffset }: { socket: Socket; view: PlayerView; clockOffset: number }) {
  // 圖釘存在 localStorage：重新整理或斷線後還在
  const storeKey = `pin:${view.qIndex}:${view.deadline}`;
  const [pin, setPin] = useState<MapPoint | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(storeKey) ?? "null");
    } catch {
      return null;
    }
  });
  const [floor, setFloor] = useState<Floor>(pin?.floor ?? "1F");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = useCountdown(view.deadline, clockOffset);
  const mounted = useMounted();
  const qIndexRef = useRef(view.qIndex);

  useEffect(() => {
    if (pin) localStorage.setItem(storeKey, JSON.stringify(pin));
  }, [pin, storeKey]);

  /** 送出答案：沒收到伺服器確認就一直重送（伺服器保證不會重複記錄） */
  async function submit() {
    if (!pin) return;
    setSending(true);
    setError(null);
    while (mounted.current && qIndexRef.current === view.qIndex) {
      try {
        const res: SubmitAck = await socket
          .timeout(4000)
          .emitWithAck("player:submit", { qIndex: view.qIndex, point: pin });
        if (!res.ok) setError(res.error);
        break; // 成功時伺服器會推新狀態，畫面自動換成「已送出」
      } catch {
        // 逾時：網路不穩，稍等再重送
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
    if (mounted.current) setSending(false);
  }

  const markers: Marker[] =
    pin && pin.floor === floor ? [{ x: pin.x, y: pin.y, color: groupColor(view.me!.group), kind: "pin" }] : [];

  return (
    <main className="answering">
      <div className={`countdown ${left !== null && left <= 5 ? "urgent" : ""}`}>剩 {left ?? "-"} 秒</div>
      <div className="tabs floors">
        {FLOORS.map((f) => (
          <button
            key={f}
            className={`${floor === f ? "active" : ""} ${pin?.floor === f ? "has-pin" : ""}`}
            style={{ "--pin": groupColor(view.me!.group) } as React.CSSProperties}
            onClick={() => setFloor(f)}
          >
            {f}
            {pin?.floor === f && <span className="visually-hidden">（圖釘在這層）</span>}
          </button>
        ))}
      </div>
      <FloorMap
        floor={floor}
        zoomable
        markers={markers}
        onPick={(x, y) => !sending && setPin({ floor, x, y })}
      />
      <p className="hint">雙指縮放、拖曳移動，點一下放圖釘</p>
      {error && <p className="error">{error}</p>}
      <button className="submit" disabled={!pin || sending} onClick={submit}>
        {sending
          ? socket.connected
            ? "送出中…"
            : "等待網路恢復，會自動送出…"
          : pin
            ? `送出（${pin.floor}）`
            : "先在地圖上點一個位置"}
      </button>
    </main>
  );
}

/** 揭曉：我的落點、正解、分數 */
function MyResult({ view }: { view: PlayerView }) {
  const r = view.reveal;
  if (!r) return <Waiting text="揭曉中…" />;
  const g = view.myGuess;
  const sameFloor = g && g.floor === r.answer.floor;
  const markers: Marker[] = [{ x: r.answer.x, y: r.answer.y, color: "var(--color-signal)", kind: "star" }];
  if (g && sameFloor) markers.unshift({ x: g.x, y: g.y, color: groupColor(view.me!.group), kind: "pin" });

  return (
    <main className="answering">
      <h2>正解：{r.answerName}</h2>
      <FloorMap
        floor={r.answer.floor}
        markers={markers}
        line={g && sameFloor ? { x1: g.x, y1: g.y, x2: r.answer.x, y2: r.answer.y } : null}
      />
      {!g ? (
        <p>這題你沒有作答</p>
      ) : !sameFloor ? (
        <p>你猜了 {g.floor}，樓層錯了！0 分</p>
      ) : (
        <p className="big-score">{view.myScore?.toLocaleString()} 分</p>
      )}
      <p className="hint">接下來每組會抽一個人，這個人的分數就是全組的分數！</p>
    </main>
  );
}

/** 抽人中：顯示我這組的結果 */
function DrawStatus({ view }: { view: PlayerView }) {
  const me = view.me!;
  const mine = view.draws.find((d) => d.group === me.group);
  const latest = view.draws[view.draws.length - 1];
  const isLatest = mine && mine.seq === latest?.seq;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    const t = setTimeout(() => setReady(true), ROULETTE_DELAY);
    return () => clearTimeout(t);
  }, [latest?.seq]);
  if (!mine || (isLatest && !ready)) return <Waiting text="抽籤中…" sub="看前面的投影幕！" />;
  if (mine.winnerId === me.id) {
    return (
      <main className="center">
        <h1 className="title">你被抽中了！</h1>
        <p className="big-score">{mine.score.toLocaleString()} 分</p>
      </main>
    );
  }
  return (
    <main className="center">
      {mine.winnerName ? (
        <>
          <p>這題由</p>
          <h1 className="title">{mine.winnerName}</h1>
          <p>代表 {groupName(me.group)}</p>
          <p className="big-score">{mine.score.toLocaleString()} 分</p>
        </>
      ) : (
        <h1 className="title">這題你們組沒人作答</h1>
      )}
    </main>
  );
}

/** 黑板模式：顯示我們組的代表（等投影的輪盤轉完才公布） */
function BoardStatus({ view }: { view: PlayerView }) {
  const me = view.me!;
  const mine = view.draws.find((d) => d.group === me.group);
  const latest = view.draws[view.draws.length - 1];
  const isLatest = mine && mine.seq === latest?.seq && view.phase === "draw";
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    const t = setTimeout(() => setReady(true), ROULETTE_DELAY);
    return () => clearTimeout(t);
  }, [latest?.seq]);

  const shown = mine && (!isLatest || ready);
  return (
    <main className="center">
      <h1 className="title">黑板模式</h1>
      <p>這題每組派一位代表上台，在黑板上作答。看前面！</p>
      {!shown ? (
        <p className="hint">{groupName(me.group)} 的代表抽籤中…</p>
      ) : mine.winnerId === me.id ? (
        <>
          <h2 className="title">你是 {groupName(me.group)} 的代表！</h2>
          {view.phase === "draw" && <p>請上台！</p>}
        </>
      ) : (
        <p>
          {groupName(me.group)} 的代表：<strong>{mine.winnerName ?? "（沒有人）"}</strong>
        </p>
      )}
      {view.phase === "reveal" && mine && view.reveal && (
        <>
          <p>正解：{view.reveal.answerName}</p>
          <p className="big-score">{mine.score.toLocaleString()} 分</p>
        </>
      )}
    </main>
  );
}
