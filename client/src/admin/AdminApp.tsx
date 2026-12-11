import { useState } from "react";
import type { Socket } from "socket.io-client";
import { GROUPS, type GroupId } from "../../../shared/config.ts";
import type { AdminPlayerRow, AdminView, SubmitAck } from "../../../shared/types.ts";
import { ConnectionBar } from "../components/ConnectionBar.tsx";
import { FloorMap } from "../components/FloorMap.tsx";
import { joinUrl, useCountdown, useGame } from "../connection.ts";
import { groupColor, groupName } from "../groups.ts";
import { BoardInputPanel } from "./BoardInputPanel.tsx";
import { PlanPanel } from "./PlanPanel.tsx";
import { QuestionBank } from "./QuestionBank.tsx";

const PW_KEY = "admin-password";

/** 管理畫面：先輸入密碼 */
export function AdminApp() {
  const [password, setPassword] = useState(() => sessionStorage.getItem(PW_KEY) ?? "");
  const [submitted, setSubmitted] = useState(password !== "");

  if (!submitted) {
    return (
      <div className="page admin">
        <main className="center">
          <h1 className="title">管理員登入</h1>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              sessionStorage.setItem(PW_KEY, password);
              setSubmitted(true);
            }}
          >
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="密碼"
              autoFocus
            />
            <button type="submit">進入</button>
          </form>
        </main>
      </div>
    );
  }

  return (
    <AdminConsole
      password={password}
      onLogout={() => {
        sessionStorage.removeItem(PW_KEY);
        setPassword("");
        setSubmitted(false);
      }}
    />
  );
}

const PHASE_LABEL: Record<AdminView["phase"], string> = {
  lobby: "大廳",
  question: "作答中",
  locked: "已鎖定",
  reveal: "揭曉",
  draw: "抽人",
  leaderboard: "排行榜",
  final: "總結算",
};

/** 「下一步」按鈕上要寫什麼 */
function nextLabel(v: AdminView): string | null {
  const board = v.mode === "board";
  const nextBoard = v.boardMode ? "（黑板模式）" : "";
  switch (v.phase) {
    case "lobby":
      return `開始遊戲（共 ${v.planCount} 題）${nextBoard}`;
    case "question":
      return "提早鎖定";
    case "locked":
      return "揭曉答案";
    case "reveal":
    case "draw": {
      if (board && v.phase === "reveal") return "顯示排行榜";
      const next = GROUPS.find((g) => !v.draws.some((d) => d.group === g.id));
      if (next) return board ? `抽 ${next.name} 代表` : `抽 ${next.name}`;
      return board ? "出題，開始倒數" : "顯示排行榜";
    }
    case "leaderboard":
      return v.qIndex + 1 < v.qTotal ? `下一題（第 ${v.qIndex + 2} 題）${nextBoard}` : "總結算";
    case "final":
      return null;
  }
}

/** 送一個管理指令給伺服器，等它回覆；成功回傳 true */
export type Act = (name: string, args?: Record<string, unknown>) => Promise<boolean>;

function AdminConsole({ password, onLogout }: { password: string; onLogout: () => void }) {
  const { socket, status, state, authError, clockOffset } = useGame<AdminView>("admin", { password });
  const [error, setError] = useState<string | null>(null);
  const left = useCountdown(state?.deadline ?? null, clockOffset);

  if (authError) {
    return (
      <div className="page admin">
        <main className="center">
          <p className="error">{authError}</p>
          <button onClick={onLogout}>重新輸入</button>
        </main>
      </div>
    );
  }
  if (!state || !socket) {
    return (
      <div className="page admin">
        <ConnectionBar status={status} />
        <main className="center">連線中…</main>
      </div>
    );
  }

  const act: Act = async (name, args = {}) => {
    setError(null);
    try {
      const res: SubmitAck = await socket.timeout(5000).emitWithAck("admin:action", name, args);
      if (!res.ok) setError(res.error);
      return res.ok;
    } catch {
      setError("沒有收到伺服器回應，請檢查連線後再按一次");
      return false;
    }
  };

  const label = nextLabel(state);
  const q = state.question;
  const inQuestion = state.phase !== "lobby" && state.phase !== "final";

  return (
    <div className="page admin">
      <ConnectionBar status={status} />
      <main className="admin-main">
        <div className="admin-cols">
        <div className="admin-col">
        {/* 遊戲進行中把控制列固定在上方；大廳時不固定，免得擋住題目編輯器 */}
        <section className={`panel control ${state.phase === "lobby" ? "" : "sticky"}`}>
          <div className="row spread">
            <strong className="control-status">
              {state.mode === "board" && inQuestion && <span className="tag">黑板</span>}
              <span>{state.mode === "board" && state.phase === "draw" ? "抽代表" : PHASE_LABEL[state.phase]}</span>
              {inQuestion && (
                <span>
                  第 {state.qIndex + 1}/{state.qTotal} 題
                </span>
              )}
              {state.phase === "question" && <span>剩 {left} 秒</span>}
            </strong>
            <button className="secondary small" onClick={onLogout}>
              登出
            </button>
          </div>
          {label && (
            <button className="big" onClick={() => act("advance", { expect: state.step })}>
              {label}
            </button>
          )}
          {error && <p className="error">{error}</p>}
        </section>

        <section className="panel">
          <label className="check">
            <input
              type="checkbox"
              checked={state.boardMode}
              onChange={(e) => act("setBoardMode", { on: e.target.checked })}
            />
            黑板模式（網路不行時用；從下一題開始生效）
          </label>
        </section>

        {state.mode === "board" && (state.phase === "question" || state.phase === "locked") && (
          <BoardInputPanel key={state.qIndex} view={state} act={act} />
        )}

        {q && inQuestion && (
          <section className="panel">
            <h3>本題（只有你看得到正解）</h3>
            <div className="row start">
              <img className="thumb" src={`/images/${encodeURIComponent(q.image)}`} alt="" />
              <div>
                <p>
                  <strong>{q.answerName}</strong>（{q.floor}）
                </p>
                {q.note && <p className="hint">{q.note}</p>}
              </div>
            </div>
            <FloorMap floor={q.floor} markers={[{ x: q.x, y: q.y, color: "var(--color-signal)", kind: "star" }]} />
            <button
              className="secondary"
              onClick={() => confirm("跳過本題？本題不計分，直接進入下一題。") && act("skip")}
            >
              跳過本題（不計分）
            </button>
          </section>
        )}

        {(state.phase === "draw" || state.phase === "leaderboard") && state.draws.length > 0 && (
          <section className="panel">
            <h3>本題抽籤結果</h3>
            <table>
              <tbody>
                {GROUPS.map((g) => {
                  const d = state.draws.find((x) => x.group === g.id);
                  return (
                    <tr key={g.id}>
                      <td style={{ color: g.color }}>{g.name}</td>
                      <td>{d ? (d.winnerName ?? "（無人作答）") : "—"}</td>
                      <td>{d ? d.score.toLocaleString() : ""}</td>
                      <td>
                        {d && d.candidates.length > 0 && (state.mode === "phone" || state.phase === "draw") && (
                          <button
                            className="secondary small"
                            onClick={() =>
                              confirm(`重抽 ${g.name}？投影會重新播放輪盤。`) && act("redraw", { group: g.id })
                            }
                          >
                            重抽
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}

        {state.phase === "lobby" && <PlanPanel view={state} act={act} />}
        <GroupsPanel view={state} act={act} />
        </div>
        <div className="admin-col">
        {state.played.length > 0 && <PlayedPanel view={state} act={act} />}
        <PlayersPanel view={state} act={act} clockOffset={clockOffset} />
        <QuestionBank view={state} act={act} password={password} />

        <section className="panel">
          <p className="hint">玩家網址：{joinUrl(state.join)}</p>
          <button
            className="danger"
            onClick={() =>
              confirm("確定要開新遊戲嗎？所有分數和進度都會歸零（名單綁定保留）。") && act("reset")
            }
          >
            新遊戲（分數歸零）
          </button>
        </section>
        </div>
        </div>
      </main>
    </div>
  );
}

// ───────── 各組分數 ─────────

function GroupsPanel({ view, act }: { view: AdminView; act: Act }) {
  function adjust(group: GroupId) {
    const input = prompt(`${groupName(group)}：要加減幾分？（扣分請輸入負數，例如 -500）`);
    if (input === null) return;
    const delta = Number(input.trim());
    if (!Number.isFinite(delta) || delta === 0) return alert("請輸入非 0 的數字");
    act("adjust", { group, delta });
  }

  return (
    <section className="panel">
      <h3>各組</h3>
      <table>
        <thead>
          <tr>
            <th>組別</th>
            <th>加入</th>
            <th>作答</th>
            <th>總分</th>
            <th>手動</th>
          </tr>
        </thead>
        <tbody>
          {view.groups.map((g) => {
            const adj = view.adjustments[g.group] ?? 0;
            return (
              <tr key={g.group}>
                <td style={{ color: groupColor(g.group) }}>{groupName(g.group)}</td>
                <td>
                  {g.joined}/{g.total}
                </td>
                <td>{g.answered}</td>
                <td>{view.standings.find((s) => s.group === g.group)?.total.toLocaleString()}</td>
                <td>
                  <button className="secondary small" onClick={() => adjust(g.group)}>
                    ±{adj !== 0 && `（${adj > 0 ? "+" : ""}${adj}）`}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

// ───────── 已出過的題目 ─────────

function PlayedPanel({ view, act }: { view: AdminView; act: Act }) {
  return (
    <section className="panel">
      <h3>已出過的題目</h3>
      <table>
        <tbody>
          {view.played.map((p) => (
            <tr key={p.qIndex} className={p.voided ? "dim" : ""}>
              <td>第 {p.qIndex + 1} 題</td>
              <td>{p.answerName}</td>
              <td>{p.voided ? "已作廢" : ""}</td>
              <td>
                <button
                  className="secondary small"
                  onClick={() =>
                    confirm(p.voided ? "恢復這一題的分數？" : "作廢這一題？這題的分數全部不計。") &&
                    act("toggleVoid", { qIndex: p.qIndex })
                  }
                >
                  {p.voided ? "恢復" : "作廢"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// ───────── 玩家管理 ─────────

type Filter = "all" | "online" | "offline" | "unjoined" | "unanswered" | "kicked";
const FILTERS: { id: Filter; label: string; test: (p: AdminPlayerRow) => boolean }[] = [
  { id: "all", label: "全部", test: (p) => !p.kicked },
  { id: "online", label: "在線", test: (p) => !p.kicked && p.online },
  { id: "offline", label: "離線", test: (p) => !p.kicked && p.bound && !p.online },
  { id: "unjoined", label: "未加入", test: (p) => !p.kicked && !p.bound },
  { id: "unanswered", label: "本題未答", test: (p) => !p.kicked && p.bound && !p.answered },
  { id: "kicked", label: "已剔除", test: (p) => p.kicked },
];

function PlayersPanel({ view, act, clockOffset }: { view: AdminView; act: Act; clockOffset: number }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newGroup, setNewGroup] = useState<GroupId>(GROUPS[0].id);

  const f = FILTERS.find((x) => x.id === filter)!;
  // 展開中的那一列就算狀態變了（例如剛好重新連線）也保留，不然按鈕會在手指下面消失
  const list = view.players.filter(
    (p) => p.id === open || (f.test(p) && (!query || p.name.includes(query.trim()))),
  );
  const onlineCount = view.players.filter((p) => p.online && !p.kicked).length;
  const now = Date.now() + clockOffset;

  return (
    <section className="panel">
      <h3>
        玩家（在線 {onlineCount} / {view.players.filter((p) => !p.kicked).length}）
      </h3>
      <input placeholder="搜尋名字" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="tabs">
        {FILTERS.map((x) => (
          <button key={x.id} className={filter === x.id ? "active" : ""} onClick={() => setFilter(x.id)}>
            {x.label}（{view.players.filter(x.test).length}）
          </button>
        ))}
      </div>
      <p className="hint">點一下玩家可以剔除、解除綁定、改組</p>
      <table>
        <tbody>
          {list.map((p) => (
            <PlayerRow
              key={p.id}
              p={p}
              now={now}
              open={open === p.id}
              onToggle={() => setOpen(open === p.id ? null : p.id)}
              act={act}
            />
          ))}
          {list.length === 0 && (
            <tr>
              <td className="hint">沒有符合的玩家</td>
            </tr>
          )}
        </tbody>
      </table>

      <form
        className="row add-player"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newName.trim()) return;
          act("addPlayer", { name: newName, group: newGroup }).then(() => setNewName(""));
        }}
      >
        <input placeholder="現場新增玩家姓名" value={newName} onChange={(e) => setNewName(e.target.value)} />
        <select value={newGroup} onChange={(e) => setNewGroup(e.target.value as GroupId)}>
          {GROUPS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <button type="submit">新增</button>
      </form>
    </section>
  );
}

function PlayerStatus({ p, now }: { p: AdminPlayerRow; now: number }) {
  if (p.kicked) return <span className="status-kicked">已剔除</span>;
  if (!p.bound) return <span>未加入</span>;
  if (p.online) return <span className="status-online">在線</span>;
  if (p.lastSeen === null) return <span className="status-offline">離線</span>;
  const min = Math.floor((now - p.lastSeen) / 60000);
  return <span className="status-offline">{min < 1 ? "剛離線" : `離線 ${min} 分`}</span>;
}

function PlayerRow({
  p,
  now,
  open,
  onToggle,
  act,
}: {
  p: AdminPlayerRow;
  now: number;
  open: boolean;
  onToggle: () => void;
  act: Act;
}) {
  return (
    <>
      <tr className={`clickable ${p.bound || p.kicked ? "" : "dim"}`} onClick={onToggle}>
        <td>
          {p.name}
          {p.walkIn && <small>（現場）</small>}
        </td>
        <td style={{ color: groupColor(p.group) }}>{groupName(p.group)}</td>
        <td>
          <PlayerStatus p={p} now={now} />
        </td>
        <td>{p.answered ? "已答" : ""}</td>
      </tr>
      {open && (
        <tr className="player-actions">
          <td colSpan={4}>
            <div className="row start">
              {p.kicked ? (
                <button onClick={() => act("unkick", { playerId: p.id })}>加回</button>
              ) : (
                <button
                  className="danger"
                  onClick={() =>
                    confirm(`剔除 ${p.name}？這支手機會被踢回選人畫面，也不會被抽中。`) &&
                    act("kick", { playerId: p.id })
                  }
                >
                  剔除
                </button>
              )}
              {p.bound && !p.kicked && (
                <button
                  className="secondary"
                  onClick={() =>
                    confirm(`解除 ${p.name} 的手機綁定？之後可以用另一支手機重新選名字。`) &&
                    act("unbind", { playerId: p.id })
                  }
                >
                  解除綁定
                </button>
              )}
              <select
                value={p.group}
                onChange={(e) => act("setGroup", { playerId: p.id, group: e.target.value })}
              >
                {GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>
                    改到 {g.name}
                  </option>
                ))}
              </select>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
