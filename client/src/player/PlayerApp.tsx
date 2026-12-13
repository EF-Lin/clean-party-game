import { useEffect, useMemo, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { FLOORS, GROUPS, TIMING, type Floor, type GroupId } from "../../../shared/config.ts";
import type { MapPoint } from "../../../shared/scoring.ts";
import type { DrawResult, PlayerView, SubmitAck } from "../../../shared/types.ts";
import { ConnectionBar } from "../components/ConnectionBar.tsx";
import { FloorMap, type Marker } from "../components/FloorMap.tsx";
import { Standings } from "../components/Standings.tsx";
import { deviceToken, useCountdown, useGame, useMounted } from "../connection.ts";
import { groupColor, groupName } from "../groups.ts";
import { buzz, useWakeLock } from "./useWakeLock.ts";
import { Clinometer, FieldTitle, GeoGuide, Gear } from "../geologist/PlayerGeo.tsx";
import { useStageTheme } from "../theme/theme.ts";

/**
 * 抽籤結果在「抽出時間 + 輪盤長度 + 這段緩衝」之後才在手機公布。
 * 緩衝是投影收到訊息的延遲，免得手機比投影的輪盤先揭曉。
 */
const ROULETTE_MARGIN = 300;

/** 倒數剩幾秒以內，還沒送出就提醒 */
const NUDGE_SECONDS = 10;
/** 倒數剩幾秒時振動提醒（只有 Android 會震） */
const BUZZ_SECONDS = 5;

/** 玩家（手機）畫面 */
export function PlayerApp() {
  const token = useMemo(deviceToken, []);
  const { socket, status, state, clockOffset } = useGame<PlayerView>("player", { token });
  useStageTheme(state?.stage);

  // 遊戲進行中螢幕常亮（總結算後就不需要了）
  useWakeLock(!!state?.me && state.phase !== "final");

  return (
    <div className="page player">
      <ConnectionBar status={status} detail={connDetail(state)} />
      {!state || !socket ? (
        <main className="center">連線中…</main>
      ) : state.me ? (
        <Game socket={socket} view={state} clockOffset={clockOffset} />
      ) : state.notice === "kicked" ? (
        <Kicked />
      ) : (
        <>
          {state.notice === "unbound" && (
            <div className="notice">主持人已解除你的手機綁定，請重新選名字。找不到自己的名字請找主持人。</div>
          )}
          <NamePicker socket={socket} view={state} online={status === "online"} />
        </>
      )}
    </div>
  );
}

/** 斷線時連線狀態列的說明：依玩家現在在做什麼給不同的話 */
function connDetail(view: PlayerView | null): string {
  if (!view) return "連上後就能開始，不用重新整理";
  if (!view.me) {
    return view.notice === "kicked" ? "連上後會自動更新" : "連上後可以繼續選名字，不用重新整理";
  }
  if (view.phase === "question" && view.mode === "phone" && !view.myGuess) {
    return "已點的圖釘會保留；恢復連線後，只要還沒截止就能送出";
  }
  return "你的身分會保留，不用重新整理，連上後會自動恢復";
}

/** 被主持人剔除：不顯示名單（伺服器也不會讓這支手機選名字） */
function Kicked() {
  return (
    <main className="center">
      <h1 className="title">你已被主持人移出遊戲</h1>
      <p>有問題請找主持人。</p>
      <p className="hint">主持人把你加回來之後，這個畫面會自動恢復。</p>
    </main>
  );
}

// ───────── 這一題我做了什麼（存在手機上，斷線或重新整理後也知道） ─────────

/** 這一題的識別：題號 + 截止時間（新遊戲重新從第 1 題開始時也不會撞到舊紀錄） */
function attemptId(view: PlayerView) {
  return `${view.stage}:${view.qIndex}:${view.deadline}`;
}
const pinKey = (id: string) => `pin:${id}`;
const sentKey = (id: string) => `sent:${id}`;

/**
 * 這題沒有成功作答時，玩家在手機上做到哪一步：
 * sent = 按了送出但伺服器沒收到（網路太慢）；pinned = 放了圖釘沒按送出；none = 什麼都沒做
 */
function missedReason(view: PlayerView): "sent" | "pinned" | "none" {
  if (view.deadline === null) return "none";
  const id = attemptId(view);
  if (localStorage.getItem(sentKey(id))) return "sent";
  if (localStorage.getItem(pinKey(id))) return "pinned";
  return "none";
}

/** 沒作答的說明 */
function MissedText({ view }: { view: PlayerView }) {
  const reason = missedReason(view);
  if (reason === "sent") return <p>網路太慢，答案沒在時間內送到</p>;
  if (reason === "pinned") return <p>你放了圖釘，但沒有按「送出」</p>;
  return <p>這題沒有作答</p>;
}

/** 進入新的一題時，清掉舊題目留在手機上的圖釘紀錄 */
function cleanOldAttempts(keep: string) {
  for (const k of Object.keys(localStorage)) {
    if ((k.startsWith("pin:") || k.startsWith("sent:")) && k !== pinKey(keep) && k !== sentKey(keep)) {
      localStorage.removeItem(k);
    }
  }
}

/** 到了某個伺服器時間沒（時間到會自動重畫） */
function useServerTimeReached(target: number | null, clockOffset: number): boolean {
  const [, rerender] = useState(0);
  const reached = target === null || Date.now() + clockOffset >= target;
  useEffect(() => {
    if (target === null) return;
    const wait = target - (Date.now() + clockOffset);
    if (wait <= 0) return;
    const t = setTimeout(() => rerender((n) => n + 1), wait + 20);
    return () => clearTimeout(t);
  }, [target, clockOffset]);
  return reached;
}

/** 這組的抽籤結果能不能公布了（投影的輪盤播完了沒） */
function useDrawShown(d: DrawResult | undefined, clockOffset: number): boolean {
  return useServerTimeReached(d ? d.at + TIMING.rouletteMs + ROULETTE_MARGIN : null, clockOffset) && !!d;
}

// ───────── 選名字 ─────────

function NamePicker({ socket, view, online }: { socket: Socket; view: PlayerView; online: boolean }) {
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
          <button onClick={confirm} disabled={busy || !online}>
            {busy ? "確認中…" : online ? "對，是我！" : "等網路恢復…"}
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
          {view.stage === "quiz" ? "知識王" : ""}第 {view.qIndex + 1}/{view.qTotal} 題
        </span>
      )}
      <Gear view={view} />
    </header>
  );

  let body: React.ReactNode;
  // 地質知識王：手機只顯示「看前面」與上台代表
  if (view.mode === "quiz" && ["draw", "question", "locked", "reveal"].includes(view.phase)) {
    return (
      <>
        {header}
        <QuizStatus view={view} clockOffset={clockOffset} />
      </>
    );
  }
  // 黑板模式：手機只是看結果，作答在黑板上
  if (view.mode === "board" && ["draw", "question", "locked", "reveal"].includes(view.phase)) {
    return (
      <>
        {header}
        <BoardStatus view={view} clockOffset={clockOffset} />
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
          <GeoGuide view={view} phase="lobby" />
        </main>
      );
      break;
    case "break":
      body = (
        <main className="center">
          <h1 className="title">中場休息</h1>
          <p>地質知識王結束了！休息一下，地質探勘等等開始。</p>
          <p className="hint">接下來要用手機在地圖上作答，畫面開著、不用重新掃碼</p>
          <Standings standings={view.standings} highlight={me.group} />
          <GeoGuide view={view} phase="lobby" />
        </main>
      );
      break;
    case "question":
      body = view.myGuess ? (
        <Sent view={view} guess={view.myGuess} clockOffset={clockOffset} />
      ) : (
        <Answering key={attemptId(view)} socket={socket} view={view} clockOffset={clockOffset} />
      );
      break;
    case "locked":
      body = view.myGuess ? (
        <Sent view={view} guess={view.myGuess} clockOffset={clockOffset} />
      ) : (
        <main className="center">
          <h1 className="title">時間到！</h1>
          <MissedText view={view} />
        </main>
      );
      break;
    case "reveal":
      body = <MyResult view={view} />;
      break;
    case "draw":
      body = <DrawStatus view={view} clockOffset={clockOffset} />;
      break;
    case "leaderboard":
    case "final":
      body = (
        <main className="center">
          <h2>{view.phase === "final" ? "最終結果" : "目前排名"}</h2>
          <Standings standings={view.standings} highlight={me.group} />
          <GeoGuide view={view} phase={view.phase === "final" ? "final" : "leaderboard"} />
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
  const id = attemptId(view);
  const [pin, setPin] = useState<MapPoint | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(pinKey(id)) ?? "null");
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
  const buzzed = useRef(false);
  const online = socket.connected;

  useEffect(() => cleanOldAttempts(id), [id]);

  useEffect(() => {
    if (pin) localStorage.setItem(pinKey(id), JSON.stringify(pin));
  }, [pin, id]);

  // 快截止了還沒送出：振動一下（只有 Android 會震）
  const unsent = !!pin && !sending;
  useEffect(() => {
    if (unsent && left !== null && left <= BUZZ_SECONDS && !buzzed.current) {
      buzzed.current = true;
      buzz(120);
    }
  }, [unsent, left]);

  /** 送出答案：沒收到伺服器確認就一直重送（伺服器保證不會重複記錄） */
  async function submit() {
    if (!pin) return;
    // 記下「按過送出」：如果一直沒送到，時間到時才能告訴玩家是網路的問題
    localStorage.setItem(sentKey(id), "1");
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

  // 倒數到 0 之後伺服器還有幾秒寬限（TIMING.graceMs），這時還能送出
  const pastGrace = useServerTimeReached(view.deadline === null ? null : view.deadline + TIMING.graceMs, clockOffset);
  const grace = left === 0 && !pastGrace;
  const nudge = unsent && left !== null && left <= NUDGE_SECONDS;

  let label: React.ReactNode;
  if (sending) {
    label = online ? (
      "送出中…"
    ) : (
      <>
        網路斷了，答案已存好
        <small>恢復連線會自動送出，不要關掉這頁</small>
      </>
    );
  } else if (pastGrace) {
    label = "時間到了";
  } else if (!pin) {
    label = grace ? "時間到了" : "先在地圖上點一個位置";
  } else if (nudge) {
    label = `還沒送出！送出（${pin.floor}）`;
  } else {
    label = `送出（${pin.floor}）`;
  }

  return (
    <main className="answering">
      {pastGrace ? (
        // 已經截止（通常是斷線中，還沒收到伺服器的「鎖定」）
        <div className="countdown">{sending ? "已截止，連上後確認有沒有送到" : "時間到！"}</div>
      ) : grace ? (
        <div className="countdown urgent">{pin && !sending ? "最後機會，快送出！" : "時間到，等待鎖定…"}</div>
      ) : (
        <div className={`countdown ${left !== null && left <= 5 ? "urgent" : ""}`}>剩 {left ?? "-"} 秒</div>
      )}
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
      <button
        className={`submit ${nudge || (grace && unsent) ? "nudge" : ""} ${sending && !online ? "waiting-net" : ""}`}
        disabled={!pin || sending || pastGrace}
        aria-busy={sending}
        onClick={submit}
      >
        {label}
      </button>
    </main>
  );
}

/** 已送出（伺服器確認收到了）：顯示送了哪裡，倒數中也顯示剩幾秒 */
function Sent({ view, guess, clockOffset }: { view: PlayerView; guess: MapPoint; clockOffset: number }) {
  const left = useCountdown(view.phase === "question" ? view.deadline : null, clockOffset);
  return (
    <main className="answering sent">
      <h1 className="title">已送出 ✓</h1>
      <p>
        你猜的是 <strong>{guess.floor}</strong> 的這裡
      </p>
      <div className="sent-map">
        <FloorMap
          floor={guess.floor}
          markers={[{ x: guess.x, y: guess.y, color: groupColor(view.me!.group), kind: "pin" }]}
        />
      </div>
      <p className="hint">
        {view.phase === "question" && left ? `等其他人作答… 還剩 ${left} 秒` : "時間到！接著每組抽一個人，再揭曉答案"}
      </p>
      <GeoGuide view={view} phase="question" />
    </main>
  );
}

/** 揭曉：我的落點、正解、分數 */
function MyResult({ view }: { view: PlayerView }) {
  const r = view.reveal;
  if (!r) return <Waiting text="揭曉中…" />;
  const g = view.myGuess;
  const sameFloor = g && g.floor === r.answer.floor;
  // 這題我們組被抽中的代表（一般模式在揭曉前已經抽好）
  const rep = view.draws.find((d) => d.group === view.me!.group);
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
        <MissedText view={view} />
      ) : !sameFloor ? (
        <p>你猜了 {g.floor}，樓層錯了！0 分</p>
      ) : (
        <p className="big-score">{view.myScore?.toLocaleString()} 分</p>
      )}
      {rep && (
        <p className="rep-result">
          {rep.winnerId === view.me!.id
            ? `你是 ${groupName(view.me!.group)} 的代表，全組拿到 ${rep.score.toLocaleString()} 分！`
            : rep.winnerName
              ? (
                  <>
                    {groupName(view.me!.group)} 的代表 <b className="nowrap">{rep.winnerName}</b>
                    <br />
                    全組拿到 {rep.score.toLocaleString()} 分
                  </>
                )
              : `${groupName(view.me!.group)} 這題沒人作答，0 分`}
        </p>
      )}
      <Clinometer view={view} />
      <FieldTitle view={view} />
    </main>
  );
}

/** 抽人中：顯示我這組的結果（等投影的輪盤播完才公布） */
function DrawStatus({ view, clockOffset }: { view: PlayerView; clockOffset: number }) {
  const me = view.me!;
  const mine = view.draws.find((d) => d.group === me.group);
  const shown = useDrawShown(mine, clockOffset);
  if (!mine || !shown)
    return (
      <main className="center">
        <h1 className="title">抽籤中…</h1>
        <p>看前面的投影幕！</p>
        <GeoGuide view={view} phase="draw" />
      </main>
    );
  if (mine.winnerId === me.id) {
    return (
      <main className="center">
        <h1 className="title">你被抽中了！</h1>
        <p>你的分數就是 {groupName(me.group)} 這題的分數，揭曉時公布！</p>
        <GeoGuide view={view} phase="cheer" />
      </main>
    );
  }
  return (
    <main className="center">
      {mine.winnerName ? (
        <>
          <p>這題由</p>
          <h1 className="title">{mine.winnerName}</h1>
          <p>代表 {groupName(me.group)}，分數揭曉時公布！</p>
        </>
      ) : (
        <h1 className="title">這題你們組沒人作答</h1>
      )}
    </main>
  );
}

/** 黑板模式：顯示我們組的代表（等投影的輪盤轉完才公布） */
/** 地質知識王：看前面！被抽中的組與代表（等投影輪盤播完才公布） */
function QuizStatus({ view, clockOffset }: { view: PlayerView; clockOffset: number }) {
  const me = view.me!;
  const groups = view.quiz?.groups ?? [];
  const onStage = groups.includes(me.group);
  const mine = view.draws.find((d) => d.group === me.group);
  const shown = useDrawShown(mine, clockOffset);

  return (
    <main className="center">
      <h1 className="title">地質知識王</h1>
      <p>看前面的投影幕！</p>
      {groups.length === 0 ? (
        <p className="hint">正在抽出這題上台的組…</p>
      ) : !onStage ? (
        <p>
          這題由 {groups.map((g) => groupName(g)).join("、")} 上台回答，{groupName(me.group)} 這題休息。
        </p>
      ) : !mine || !shown ? (
        <p className="hint">{groupName(me.group)} 被抽中了！代表抽籤中…</p>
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
      {view.phase === "reveal" && view.quiz?.answer && <p>答案：{view.quiz.answer}</p>}
      {view.phase === "reveal" && mine?.correct != null && (
        <p className="big-score">{mine.correct ? `答對！+${mine.score.toLocaleString()} 分` : "答錯了"}</p>
      )}
    </main>
  );
}

function BoardStatus({ view, clockOffset }: { view: PlayerView; clockOffset: number }) {
  const me = view.me!;
  const mine = view.draws.find((d) => d.group === me.group);
  const shown = useDrawShown(mine, clockOffset);

  return (
    <main className="center">
      <h1 className="title">黑板模式</h1>
      <p>這題每組派一位代表上台，在黑板上作答。看前面！</p>
      {!mine || !shown ? (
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
