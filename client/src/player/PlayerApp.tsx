import { useEffect, useMemo, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { FLOORS, GROUPS, MAP_ASPECT, TIMING, type Floor, type GroupId } from "../../../shared/config.ts";
import type { MapPoint } from "../../../shared/scoring.ts";
import type { DrawResult, GroupStanding, PlayerView, RoundResult, SubmitAck } from "../../../shared/types.ts";
import { ConnectionBar } from "../components/ConnectionBar.tsx";
import { FloorMap, type Marker } from "../components/FloorMap.tsx";
import { Standings } from "../components/Standings.tsx";
import { deviceToken, useCountdown, useGame, useMounted } from "../connection.ts";
import { groupColor, groupName } from "../groups.ts";
import { useWakeLock } from "./useWakeLock.ts";
import { playerFeedback, usePlayerFeedback } from "./usePlayerFeedback.ts";
import { HandheldScene } from "./HandheldScene.tsx";
import { SLOT_DURATION_MS } from "../slotTiming.ts";
import { Clinometer, FieldTitle, GeoGuide, Gear } from "../geologist/PlayerGeo.tsx";
import { Stereonet } from "../components/Stereonet.tsx";
import { useStageTheme } from "../theme/theme.ts";
import { withInterlude } from "../interlude.ts";
import P from "../content/player.json";
import { fill, Rich } from "../content/text.tsx";
import { FreezeOverlay } from "../components/freeze/FreezeOverlay.tsx";
import { MathText } from "../components/MathText.tsx";
import { PlayerRoll, PlayerStar } from "./PlayerCredits.tsx";
import { FinaleHandheld } from "./FinaleHandheld.tsx";

/**
 * 抽籤結果在「抽出時間 + 抽籤動畫長度 + 這段緩衝」之後才在手機公布。
 * 緩衝是投影收到訊息的延遲，免得手機比投影的抽籤動畫先揭曉。
 */
const ROULETTE_MARGIN = 300;

/** 倒數剩幾秒以內，還沒送出就提醒 */
const NUDGE_SECONDS = 10;
/** 倒數剩幾秒時響提示音 */
const WARN_SECONDS = 5;
/** 放過一次圖釘就記住，之後的題目把操作說明縮短 */
const MAP_HINT_KEY = "map-hint-seen";
/** 顯示「測試題」提示的階段 */
const PRACTICE_PHASES: readonly PlayerView["phase"][] = ["draw", "question", "locked", "reveal", "leaderboard"];

/** 玩家（手機）畫面 */
export function PlayerApp() {
  const token = useMemo(deviceToken, []);
  const { socket, status, state: raw, clockOffset, snapshotConnection } = useGame<PlayerView>("player", { token });
  // 插播時手機也跟著投影顯示那一段（見 interlude.ts）
  const state = useMemo(() => raw && withInterlude(raw), [raw]);
  // 整場總結算的掌機畫面用聖誕主題；片尾製作名單與 Star 切回地質風
  const grandHandheld =
    state?.phase === "final" &&
    state.finalKind === "overall" &&
    state.finale !== null &&
    state.finalScene !== "roll" &&
    state.finalScene !== "star";
  useStageTheme(grandHandheld ? "quiz" : state?.stage);

  // 遊戲進行中螢幕常亮（總結算後就不需要了）
  useWakeLock(!!state?.me && state.phase !== "final");

  return (
    // 冰封中：底下的畫面停住（data-frozen 的規則在 freeze.css），蓋上冰封畫面；選名字前不冰封
    <div className="page player" data-frozen={state?.frozen && state.me ? "" : undefined}>
      {state?.frozen && state.me && <FreezeOverlay surface="phone" />}
      <ConnectionBar status={status} detail={connDetail(state)} />
      {!state || !socket ? (
        <main className="center">{P.connecting}</main>
      ) : state.me ? (
        <Game socket={socket} view={state} clockOffset={clockOffset} online={status === "online"}
          snapshotConnection={snapshotConnection} />
      ) : state.notice === "kicked" ? (
        <Kicked />
      ) : (
        <>
          {state.notice === "unbound" && (
            <div className="notice">{P.unboundNotice}</div>
          )}
          <NamePicker socket={socket} view={state} online={status === "online"} />
        </>
      )}
    </div>
  );
}

/** 斷線時連線狀態列的說明：依玩家現在在做什麼給不同的話 */
function connDetail(view: PlayerView | null): string {
  if (!view) return P.conn.noState;
  if (!view.me) {
    return view.notice === "kicked" ? P.conn.kicked : P.conn.picking;
  }
  if (view.phase === "question" && view.mode === "phone" && !view.myGuess) {
    return P.conn.answering;
  }
  return P.conn.playing;
}

/** 被主持人剔除：不顯示名單（伺服器也不會讓這支手機選名字） */
function Kicked() {
  return (
    <main className="center">
      <h1 className="title">{P.kicked.title}</h1>
      <p>{P.kicked.body}</p>
      <p className="hint">{P.kicked.hint}</p>
    </main>
  );
}

// ───────── 這一題我做了什麼（存在手機上，斷線或重新整理後也知道） ─────────

/** 這一題的識別：題號 + 截止時間（新遊戲重新從第 1 題開始時也不會撞到舊紀錄） */
function attemptId(view: PlayerView) {
  // 不用 deadline：冰封、插播時 deadline 會暫時變 null，點過的圖釘不能因此不見
  return `${view.stage}:${view.qIndex}:${view.attempt}`;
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
  if (reason === "sent") return <p>{P.missed.notArrived}</p>;
  if (reason === "pinned") return <p>{P.missed.notSent}</p>;
  return <p>{P.missed.none}</p>;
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

/** 這組的抽籤結果能不能公布了（投影的抽籤動畫播完了沒；推派的代表沒有抽籤動畫，馬上公布） */
function useDrawShown(d: DrawResult | undefined, clockOffset: number): boolean {
  const wait = d?.nominated ? 0 : TIMING.rouletteMs + ROULETTE_MARGIN;
  return useServerTimeReached(d ? d.at + wait : null, clockOffset) && !!d;
}

/** 即時收到的新抽組結果等拉霸停輪；重整或重連時直接使用完整狀態。 */
function useQuizGroups(view: PlayerView, connection: number): GroupId[] {
  const groups = view.mode === "quiz" ? (view.quiz?.groups ?? []) : [];
  const key = groups.join(",");
  const scope = `${connection}:${view.stage}:${view.qIndex}`;
  const [pick, setPick] = useState({ key, scope, revealAt: null as number | null });
  if (pick.key !== key || pick.scope !== scope) {
    const animate = pick.scope === scope && key && view.phase === "draw" && !view.draws.length;
    setPick({ key, scope, revealAt: animate ? Date.now() + SLOT_DURATION_MS + ROULETTE_MARGIN : null });
  }
  const waiting = view.phase === "draw" && !view.draws.length;
  const reached = useServerTimeReached(waiting ? pick.revealAt : null, 0);
  return reached ? groups : [];
}

/** 被抽中當代表：整個畫面換成組別色的框，遠遠就看得出來 */
function pickedStyle(group: GroupId) {
  return { "--g": groupColor(group) } as React.CSSProperties;
}

function HandheldStatus({ group, festive, picked, watching, outcome, children }:
  React.ComponentProps<typeof HandheldScene> & { children: React.ReactNode }) {
  return <main className="handheld-live handheld-shell" data-stage={festive ? "quiz" : "explore"}>
    <div className="handheld-screen" data-view={picked ? "selected" : undefined} data-group={group}>
      <HandheldScene group={group} festive={festive} picked={picked} watching={watching} outcome={outcome} />
      <div className="handheld-message" aria-live="polite">{children}</div>
    </div>
  </main>;
}

// ───────── 選名字 ─────────

type RosterEntry = NonNullable<PlayerView["roster"]>[number];

/** 名字依中文筆畫／英文字母排序 */
const nameCollator = new Intl.Collator("zh-Hant-TW");

function NamePicker({ socket, view, online }: { socket: Socket; view: PlayerView; online: boolean }) {
  const [group, setGroup] = useState<GroupId | null>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<RosterEntry | null>(null);
  /** 點了「已被選走」的名字：顯示說明 */
  const [takenInfo, setTakenInfo] = useState<RosterEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const q = query.trim().toLowerCase();
  const searching = q !== "";
  const roster = useMemo(
    () => [...(view.roster ?? [])].sort((a, b) => nameCollator.compare(a.name, b.name)),
    [view.roster],
  );
  const list = roster.filter((p) => (!group || p.group === group) && (!searching || p.name.toLowerCase().includes(q)));
  // 沒在搜尋時依組別分段（有選組別就只有那一段）；搜尋時直接列出結果，名字旁邊標組別
  const sections = searching
    ? null
    : GROUPS.map((g) => ({ group: g.id, people: list.filter((p) => p.group === g.id) })).filter((s) => s.people.length);

  async function confirm() {
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      const res: SubmitAck = await socket.timeout(5000).emitWithAck("player:claim", picked.id);
      if (!res.ok) setError(res.error);
    } catch {
      setError(P.picker.networkRetry);
    }
    setBusy(false);
  }

  if (picked) {
    return (
      <main className="center">
        <p>{P.confirm.youAre}</p>
        <h1 className="title">{picked.name}</h1>
        <p style={{ color: groupColor(picked.group) }}>{groupName(picked.group)}</p>
        <p className="hint">
          {P.confirm.hintWrong}
          <br />
          {P.confirm.hintFinal}
        </p>
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button className="secondary" onClick={() => setPicked(null)} disabled={busy}>
            {P.confirm.no}
          </button>
          <button onClick={confirm} disabled={busy || !online}>
            {busy ? P.confirm.checking : online ? P.confirm.yes : P.confirm.waitNetwork}
          </button>
        </div>
      </main>
    );
  }

  if (takenInfo) {
    return (
      <main className="center taken-info">
        <h1 className="title">{takenInfo.name}</h1>
        <p>{P.taken.body}</p>
        <div className="taken-help">
          <p>
            <Rich text={P.taken.ifYou} />
          </p>
          <p>
            <Rich text={P.taken.ifNotYou} />
          </p>
        </div>
        <button onClick={() => setTakenInfo(null)}>{P.taken.back}</button>
      </main>
    );
  }

  const nameButton = (p: RosterEntry) => (
    <li key={p.id}>
      <button
        className={p.taken ? "taken" : undefined}
        aria-disabled={p.taken || undefined}
        onClick={() => (p.taken ? setTakenInfo(p) : setPicked(p))}
        style={{ "--g": groupColor(p.group) } as React.CSSProperties}
      >
        <span className="name">{p.name}</span>
        {searching && <span className="name-group">{groupName(p.group)}</span>}
        {p.taken && <small>{P.picker.taken}</small>}
      </button>
    </li>
  );

  return (
    <main className="picker">
      <h2>{P.picker.title}</h2>
      <div className="search-box">
        <input
          ref={searchRef}
          className="search"
          type="text"
          placeholder={P.picker.search}
          aria-label={P.picker.search}
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          // 按鍵盤的「搜尋」收起鍵盤，才看得到結果
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        {query && (
          <button
            className="search-clear"
            aria-label={P.picker.clearSearch}
            onClick={() => {
              setQuery("");
              searchRef.current?.focus();
            }}
          >
            ×
          </button>
        )}
      </div>
      <div className="tabs">
        <button className={group === null ? "active" : ""} onClick={() => setGroup(null)}>
          {P.picker.all}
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
      {sections ? (
        sections.map((s) => (
          <section key={s.group} className="name-section">
            <h3 style={{ "--g": groupColor(s.group) } as React.CSSProperties}>
              {groupName(s.group)}
              <small>{fill(P.picker.count, { n: s.people.length })}</small>
            </h3>
            <ul className="name-list">{s.people.map(nameButton)}</ul>
          </section>
        ))
      ) : (
        <ul className="name-list">{list.map(nameButton)}</ul>
      )}
      {list.length === 0 && (
        <div className="hint picker-empty">
          {group && searching ? (
            <>
              {fill(P.picker.notInGroup, { group: groupName(group), query: query.trim() })}
              <button className="secondary small" onClick={() => setGroup(null)}>
                {P.picker.searchAll}
              </button>
            </>
          ) : (
            P.picker.notFound
          )}
        </div>
      )}
    </main>
  );
}

// ───────── 遊戲中 ─────────

function Game({ socket, view, clockOffset, online, snapshotConnection }: {
  socket: Socket; view: PlayerView; clockOffset: number; online: boolean; snapshotConnection: number;
}) {
  const me = view.me!;
  const groups = useQuizGroups(view, snapshotConnection);
  const mine = view.draws.find((d) => d.group === me.group);
  const picked = useDrawShown(mine, clockOffset) && mine?.winnerId === me.id;
  const pickedSeq = picked && (view.phase === "draw" || (view.mode === "quiz" && view.phase === "question"))
    ? mine?.seq ?? null : null;
  usePlayerFeedback(view, online, snapshotConnection, groups.includes(me.group), pickedSeq);
  const header = (
    <>
    <header className="me-bar">
      <span>{me.name}</span>
      <span style={{ color: groupColor(me.group) }}>{groupName(me.group)}</span>
      {view.qIndex >= 0 && view.phase !== "final" && (
        <span className="me-q">
          {view.stage === "quiz" ? P.header.quiz : ""}
          <span className="me-q-word">{P.header.before}</span>
          {view.qIndex + 1}/{view.qTotal}
          <span className="me-q-word">{P.header.after}</span>
        </span>
      )}
      <Gear view={view} />
    </header>
    {/* 測試題：頂列下方一條提示（伺服器只在出題到排行榜之間送 practice） */}
    {view.practice && PRACTICE_PHASES.includes(view.phase) && <p className="practice-strip">{P.practice}</p>}
    </>
  );

  let body: React.ReactNode;
  // 酒精知識王：手機只顯示「看前面」與上台代表
  if (view.mode === "quiz" && ["draw", "question", "locked", "reveal"].includes(view.phase)) {
    return (
      <>
        {header}
        <QuizStatus view={view} clockOffset={clockOffset} groups={groups} />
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
        <HandheldStatus group={me.group} festive={view.stage === "quiz"}>
          <h2>{fill(P.lobby.hello, { name: me.name })}</h2>
          <p>{P.lobby.waiting}</p>
          <p className="hint">{P.lobby.hint}</p>
          <GeoGuide view={view} phase="lobby" />
        </HandheldStatus>
      );
      break;
    case "break":
      body = (
        // 中場休息：換上地質探勘配色的掌機外框
        <HandheldStatus group={me.group} festive={false}>
          <h2>{P.break.title}</h2>
          <p>{P.break.body}</p>
          {view.breakNext && <p>{fill(P.break.next, { stage: P.stage[view.breakNext] })}</p>}
          <p className="hint">{P.break.hint}</p>
          <Standings standings={view.standings} highlight={me.group} />
          <GeoGuide view={view} phase="lobby" />
        </HandheldStatus>
      );
      break;
    case "question":
      // 待機：題目開始了，但照片還沒出來、還沒倒數（冰封時倒數也是停的，但不是待機）
      if (view.deadline === null && !view.frozen) {
        body = (
          <main className="center">
            <h1 className="title">{fill(P.standby.title, { n: view.qIndex + 1, total: view.qTotal })}</h1>
            <p>{P.standby.body}</p>
            <Stereonet label={P.standby.wait} />
          </main>
        );
        break;
      }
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
          <h1 className="title">{P.locked.title}</h1>
          <MissedText view={view} />
          <Stereonet label={P.waitReveal} />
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
      body = (
        <main className="center">
          <h2>{P.leaderboardTitle}</h2>
          <MyStanding group={me.group} standings={view.standings} lastRound={view.lastRound} />
          <Standings standings={view.standings} highlight={me.group} />
          <GeoGuide view={view} phase="leaderboard" />
        </main>
      );
      break;
    case "final":
      // 片尾跟著投影換段；退休動畫那一段手機仍顯示最終結果
      body =
        view.finalScene === "roll" ? (
          <PlayerRoll />
        ) : view.finalScene === "star" ? (
          <PlayerStar />
        ) : (
          <FinalResult view={view} />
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
  const warned = useRef(false);
  const online = socket.connected;
  // 第一次作答看完整的操作說明；放過圖釘之後只留一行短的
  const [hintSeen] = useState(() => localStorage.getItem(MAP_HINT_KEY) === "1");

  useEffect(() => cleanOldAttempts(id), [id]);

  useEffect(() => {
    if (!pin) return;
    localStorage.setItem(pinKey(id), JSON.stringify(pin));
    localStorage.setItem(MAP_HINT_KEY, "1");
  }, [pin, id]);

  // 快截止了還沒送出：響一聲提示
  const unsent = !!pin && !sending;
  useEffect(() => {
    if (online && unsent && left !== null && left > 0 && left <= WARN_SECONDS && !warned.current) {
      warned.current = true;
      playerFeedback("warning");
    }
  }, [online, unsent, left]);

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
      P.answering.sending
    ) : (
      <>
        {P.answering.offline}
        <small>{P.answering.offlineHint}</small>
      </>
    );
  } else if (pastGrace) {
    label = P.answering.timeUp;
  } else if (!pin) {
    label = grace ? P.answering.timeUp : P.answering.pickFirst;
  } else if (nudge) {
    label = fill(P.answering.nudge, { floor: pin.floor });
  } else {
    label = fill(P.answering.send, { floor: pin.floor });
  }

  // 倒數條：剩餘時間佔整題時間的比例
  const timeFrac = left !== null && view.timeLimit > 0 ? Math.min(1, left / view.timeLimit) : 0;

  return (
    <main className="answering play" style={{ "--map-aspect": MAP_ASPECT } as React.CSSProperties}>
      <div className="answer-top">
        {pastGrace ? (
          // 已經截止（通常是斷線中，還沒收到伺服器的「鎖定」）
          <div className="countdown">{sending ? P.answering.closedOffline : P.answering.closed}</div>
        ) : grace ? (
          <div className="countdown urgent">{pin && !sending ? P.answering.lastChance : P.answering.waitLock}</div>
        ) : (
          <>
            <div className={`countdown ${left !== null && left <= 5 ? "urgent" : ""}`}>{fill(P.answering.left, { left: left ?? "-" })}</div>
            <div
              className={`timebar ${left !== null && left <= 5 ? "urgent" : ""}`}
              role="progressbar"
              aria-label={P.answering.timeLeft}
              aria-valuemin={0}
              aria-valuemax={view.timeLimit}
              aria-valuenow={left ?? 0}
              style={{ "--left": timeFrac } as React.CSSProperties}
            >
              <span />
            </div>
          </>
        )}
        <div className="tabs floors">
          {FLOORS.map((f) => (
            <button
              key={f}
              className={`${floor === f ? "active" : ""} ${pin?.floor === f ? "has-pin" : ""}`}
              style={{ "--pin": groupColor(view.me!.group) } as React.CSSProperties}
              onClick={() => {
                if (f === floor) return;
                setFloor(f);
                playerFeedback("switchFloor", true);
              }}
            >
              {f}
              {pin?.floor === f && <span className="visually-hidden">{P.answering.pinHere}</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="answer-map">
        <FloorMap
          floor={floor}
          zoomable
          markers={markers}
          onPick={(x, y) => {
            if (sending) return;
            setPin({ floor, x, y });
            if (!pastGrace) playerFeedback("pin", true);
          }}
        />
      </div>
      <div className="answer-bottom">
        <p className="hint">
          {!hintSeen ? P.answering.hintFirst : pin ? P.answering.hintMove : P.answering.hintPlace}
        </p>
        {error && <p className="error">{error}</p>}
        <button
          className={`submit ${nudge || (grace && unsent) ? "nudge" : ""} ${sending && !online ? "waiting-net" : ""}`}
          disabled={!pin || sending || pastGrace}
          aria-busy={sending}
          onClick={submit}
        >
          {label}
        </button>
      </div>
    </main>
  );
}

/** 已送出（伺服器確認收到了）：顯示送了哪裡，倒數中也顯示剩幾秒 */
function Sent({ view, guess, clockOffset }: { view: PlayerView; guess: MapPoint; clockOffset: number }) {
  const left = useCountdown(view.phase === "question" ? view.deadline : null, clockOffset);
  return (
    <main className="answering sent">
      <h1 className="title">{P.sent.title}</h1>
      <p>
        <Rich text={fill(P.sent.guess, { floor: guess.floor })} />
      </p>
      <div className="sent-map">
        <FloorMap
          floor={guess.floor}
          markers={[{ x: guess.x, y: guess.y, color: groupColor(view.me!.group), kind: "pin" }]}
        />
      </div>
      <Stereonet label={P.waitReveal} />
      <p className="hint">
        {view.phase === "question" && left ? fill(P.sent.waitOthers, { left }) : P.sent.next}
      </p>
      <GeoGuide view={view} phase="question" />
    </main>
  );
}

/** 揭曉：我的落點、正解、分數 */
function MyResult({ view }: { view: PlayerView }) {
  const r = view.reveal;
  if (!r) return <main className="center"><Stereonet label={P.waitReveal} /></main>;
  const g = view.myGuess;
  const sameFloor = g && g.floor === r.answer.floor;
  // 這題我們組被抽中的代表（一般模式在揭曉前已經抽好）
  const rep = view.draws.find((d) => d.group === view.me!.group);
  const markers: Marker[] = [{ x: r.answer.x, y: r.answer.y, color: "var(--color-signal)", kind: "star" }];
  if (g && sameFloor) markers.unshift({ x: g.x, y: g.y, color: groupColor(view.me!.group), kind: "pin" });

  return (
    <main className="answering">
      <h2>{fill(P.result.answer, { name: r.answerName })}</h2>
      <FloorMap
        floor={r.answer.floor}
        markers={markers}
        line={g && sameFloor ? { x1: g.x, y1: g.y, x2: r.answer.x, y2: r.answer.y } : null}
      />
      {!g ? (
        <MissedText view={view} />
      ) : !sameFloor ? (
        <p>{fill(P.result.wrongFloor, { floor: g.floor })}</p>
      ) : (
        <p className="big-score">{fill(P.result.score, { score: view.myScore ?? 0 })}</p>
      )}
      {rep && (
        <p className="rep-result">
          {rep.winnerId === view.me!.id
            ? fill(P.result.repMe, { group: groupName(view.me!.group), score: rep.score })
            : rep.winnerName
              ? (
                  <>
                    <Rich text={fill(P.result.repOther, { group: groupName(view.me!.group), name: rep.winnerName })} boldClass="nowrap" />
                    <br />
                    {fill(P.result.repScore, { score: rep.score })}
                  </>
                )
              : fill(P.result.repNone, { group: groupName(view.me!.group) })}
        </p>
      )}
      {r.note && <p className="reveal-note">{r.note}</p>}
      <Clinometer view={view} />
      <FieldTitle view={view} />
    </main>
  );
}

/** 抽人中：顯示我這組的結果（等投影的抽籤動畫播完才公布）；分數揭曉時才公布 */
function DrawStatus({ view, clockOffset }: { view: PlayerView; clockOffset: number }) {
  const me = view.me!;
  const mine = view.draws.find((d) => d.group === me.group);
  const shown = useDrawShown(mine, clockOffset);
  const picked = shown && mine?.winnerId === me.id;

  let head: React.ReactNode;
  if (!mine || !shown) {
    head = (
      <>
        <h1 className="title">{P.draw.drawing}</h1>
        <p>{P.draw.watch}</p>
      </>
    );
  } else if (picked) {
    head = (
      <>
        <h1 className="title">{P.draw.picked}</h1>
        <p>{fill(P.draw.pickedBody, { group: groupName(me.group) })}</p>
      </>
    );
  } else if (mine.winnerName) {
    head = (
      <>
        <p>{P.draw.byBefore}</p>
        <h1 className="title">{mine.winnerName}</h1>
        <p>{fill(P.draw.byAfter, { group: groupName(me.group) })}</p>
      </>
    );
  } else {
    head = <h1 className="title">{P.draw.nobody}</h1>;
  }

  return (
    <HandheldStatus group={me.group} festive={false} picked={picked}>
      {head}
      <Stereonet label={P.waitReveal} scale={2} />
      <DrawList view={view} clockOffset={clockOffset} />
      <GeoGuide view={view} phase={picked ? "cheer" : "draw"} />
    </HandheldStatus>
  );
}

/** 各組抽到誰（每組等自己的抽籤動畫播完才出現） */
function DrawList({ view, clockOffset }: { view: PlayerView; clockOffset: number }) {
  if (view.draws.length === 0) return null;
  return (
    <ul className="draw-list" aria-label={P.draw.listLabel}>
      {view.draws.map((d) => (
        <DrawRow key={d.seq} d={d} clockOffset={clockOffset} me={view.me!.group} />
      ))}
    </ul>
  );
}

function DrawRow({ d, clockOffset, me }: { d: DrawResult; clockOffset: number; me: GroupId }) {
  const shown = useDrawShown(d, clockOffset);
  return (
    <li className={d.group === me ? "me" : undefined} style={{ "--g": groupColor(d.group) } as React.CSSProperties}>
      <span className="draw-group">{groupName(d.group)}</span>
      <span className="draw-name">{shown ? d.winnerName ?? P.draw.noAnswer : P.draw.drawing}</span>
    </li>
  );
}

/** 排行榜上方的一句話：我們組第幾名、這題拿幾分、名次變化、跟前一名差多少 */
function MyStanding({
  group,
  standings,
  lastRound,
}: {
  group: GroupId;
  standings: GroupStanding[];
  lastRound: RoundResult[] | null;
}) {
  const mine = standings.find((s) => s.group === group);
  if (!mine) return null;
  const round = lastRound?.find((r) => r.group === group);
  const moved = round ? round.prevRank - mine.rank : 0;
  // 比我們名次好的組裡，分數最接近的那組
  const ahead = standings.filter((s) => s.total > mine.total).sort((a, b) => a.total - b.total)[0];
  const behind = standings.filter((s) => s.total < mine.total).sort((a, b) => b.total - a.total)[0];
  return (
    <div className="my-standing" style={{ "--g": groupColor(group) } as React.CSSProperties}>
      <p className="my-rank">
        <Rich text={fill(P.standing.rank, { group: groupName(group), rank: mine.rank })} />
        {moved > 0 && <span className="rank-move up">↑{moved}</span>}
        {moved < 0 && <span className="rank-move down">↓{-moved}</span>}
      </p>
      <p className="hint">
        {round && fill(P.standing.round, { delta: round.delta })}
        {ahead
          ? fill(P.standing.behind, { rank: ahead.rank, gap: ahead.total - mine.total })
          : behind
            ? fill(P.standing.ahead, { rank: behind.rank, gap: mine.total - behind.total })
            : P.standing.tied}
      </p>
    </div>
  );
}

/** 總結算：跟著投影一名一名揭曉（還沒揭曉的組藏起來，手機不能先爆雷） */
function FinalResult({ view }: { view: PlayerView }) {
  const me = view.me!;
  // 地質探勘結算：只顯示名次，不宣布冠軍
  const stageOnly = view.finalKind === "explore";
  // 整場總結算：聖誕掌機外框（顯示兩關分數與加減分）
  if (!stageOnly && view.finale) {
    return <FinaleHandheld rows={view.finale} revealed={view.finalRevealed} group={me.group} />;
  }
  const sorted = [...view.standings].sort((a, b) => a.rank - b.rank);
  const n = sorted.length;
  const myIndex = sorted.findIndex((s) => s.group === me.group);
  const mine = sorted[myIndex];
  const revealed = view.finalRevealed;
  const myShown = myIndex >= n - revealed;
  const champ = myShown && mine?.rank === 1 && !stageOnly;

  return (
    <main className={`center final${champ ? " picked champ" : ""}`} style={champ ? pickedStyle(me.group) : undefined}>
      <h2>{stageOnly ? P.final.exploreTitle : P.final.title}</h2>
      {!mine ? null : myShown ? (
        <div className="final-mine">
          <p>{groupName(me.group)}</p>
          <h1 className="title">{champ ? P.final.champ : fill(P.final.rank, { rank: mine.rank })}</h1>
          <p className="big-score">{fill(P.final.score, { score: mine.total })}</p>
        </div>
      ) : (
        <p className="final-wait">{P.final.wait}</p>
      )}
      <Standings standings={view.standings} highlight={me.group} revealed={revealed} />
      {revealed >= n && <p className="hint">{stageOnly ? P.final.exploreDone : P.final.thanks}</p>}
      <GeoGuide view={view} phase="final" />
    </main>
  );
}

/** 酒精知識王：看前面！被抽中的組與代表（等投影抽籤動畫播完才公布） */
function QuizStatus({ view, clockOffset, groups }: { view: PlayerView; clockOffset: number; groups: GroupId[] }) {
  const me = view.me!;
  const onStage = groups.includes(me.group);
  const mine = view.draws.find((d) => d.group === me.group);
  const shown = useDrawShown(mine, clockOffset);
  const picked = onStage && shown && mine?.winnerId === me.id;
  const outcome = view.phase === "reveal" ? mine?.correct : null;

  return (
    <HandheldStatus group={me.group} festive picked={picked && view.phase !== "reveal"} watching={!onStage} outcome={outcome}>
      <h2>{P.quiz.title}</h2>
      <p>{view.phase === "locked" ? P.quiz.watchLocked : P.quiz.watch}</p>
      {groups.length === 0 ? (
        <p className="hint">{P.quiz.pickingGroups}</p>
      ) : !onStage ? (
        <p>
          {fill(P.quiz.resting, { groups: groups.map((g) => groupName(g)).join(P.quiz.groupsJoin), group: groupName(me.group) })}
        </p>
      ) : !mine || !shown ? (
        <p className="hint">{fill(P.quiz.drawingRep, { group: groupName(me.group) })}</p>
      ) : mine.winnerId === me.id ? (
        <>
          <h2 className="title">{fill(P.rep.you, { group: groupName(me.group) })}</h2>
          {view.phase === "draw" && <p>{P.rep.goUp}</p>}
        </>
      ) : (
        <p>
          <Rich text={fill(P.rep.other, { group: groupName(me.group), name: mine.winnerName ?? P.rep.nobody })} />
        </p>
      )}
      {view.phase === "reveal" && view.quiz?.answer && <p>{P.quiz.answer}<MathText text={view.quiz.answer} /></p>}
      {outcome != null && mine && (
        <p className="handheld-outcome" data-correct={outcome}>
          {!outcome
            ? P.quiz.wrong
            : fill(mine.credit != null && mine.credit < 1 ? P.quiz.partial : P.quiz.correct, { score: mine.score })}
        </p>
      )}
    </HandheldStatus>
  );
}

/** 黑板模式：顯示我們組的代表（等投影的抽籤動畫轉完才公布）。 */
function BoardStatus({ view, clockOffset }: { view: PlayerView; clockOffset: number }) {
  const me = view.me!;
  const mine = view.draws.find((d) => d.group === me.group);
  const shown = useDrawShown(mine, clockOffset);
  const picked = shown && mine?.winnerId === me.id;

  return (
    <main className={`center${picked ? " picked" : ""}`} style={picked ? pickedStyle(me.group) : undefined}>
      <h1 className="title">{P.board.title}</h1>
      <p>{P.board.body}</p>
      {!mine || !shown ? (
        <p className="hint">{fill(P.board.drawing, { group: groupName(me.group) })}</p>
      ) : mine.winnerId === me.id ? (
        <>
          <h2 className="title">{fill(P.rep.you, { group: groupName(me.group) })}</h2>
          {view.phase === "draw" && <p>{P.rep.goUp}</p>}
        </>
      ) : (
        <p>
          <Rich text={fill(P.rep.other, { group: groupName(me.group), name: mine.winnerName ?? P.rep.nobody })} />
        </p>
      )}
      {view.phase === "reveal" && mine && view.reveal && (
        <>
          <p>{fill(P.board.answer, { name: view.reveal.answerName, floor: view.reveal.answer.floor })}</p>
          <div className="sent-map">
            <FloorMap
              floor={view.reveal.answer.floor}
              markers={[{ x: view.reveal.answer.x, y: view.reveal.answer.y, color: "var(--color-signal)", kind: "star" }]}
            />
          </div>
          <p className="big-score">{fill(P.board.score, { score: mine.score })}</p>
          {view.reveal.note && <p className="reveal-note">{view.reveal.note}</p>}
        </>
      )}
    </main>
  );
}
