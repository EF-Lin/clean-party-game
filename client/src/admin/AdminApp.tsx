import { useEffect, useState } from "react";
import { GROUPS } from "../../../shared/config.ts";
import type { AdminView, SubmitAck } from "../../../shared/types.ts";
import { FloorMap } from "../components/FloorMap.tsx";
import { joinUrl, useCountdown, useGame } from "../connection.ts";
import { AdminConnBar, OfflineVeil } from "./AdminConnection.tsx";
import { BoardInputPanel } from "./BoardInputPanel.tsx";
import { ConfirmProvider, useConfirm } from "./ConfirmDialog.tsx";
import { ControlBar } from "./ControlBar.tsx";
import { GroupsPanel } from "./GroupsPanel.tsx";
import { PlanPanel } from "./PlanPanel.tsx";
import { PlayersPanel } from "./PlayersPanel.tsx";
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
    <ConfirmProvider>
      <AdminConsole
        password={password}
        onLogout={() => {
          sessionStorage.removeItem(PW_KEY);
          setPassword("");
          setSubmitted(false);
        }}
      />
    </ConfirmProvider>
  );
}

/** 送一個管理指令給伺服器，等它回覆；成功回傳 true */
export type Act = (name: string, args?: Record<string, unknown>) => Promise<boolean>;

/** 手機、直放平板上的三個分頁（筆電兩欄時全部顯示） */
type Pane = "flow" | "players" | "bank";
const PANES: { id: Pane; label: string }[] = [
  { id: "flow", label: "流程" },
  { id: "players", label: "玩家" },
  { id: "bank", label: "題庫" },
];

function AdminConsole({ password, onLogout }: { password: string; onLogout: () => void }) {
  const { socket, status, state, authError, clockOffset } = useGame<AdminView>("admin", { password });
  const [error, setError] = useState<string | null>(null);
  const [pane, setPane] = useState<Pane>("flow");
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const left = useCountdown(state?.deadline ?? null, clockOffset);

  useEffect(() => {
    if (state) setLastUpdate(Date.now());
  }, [state]);
  // 流程往前走了，舊的錯誤訊息就不再適用；其他錯誤 6 秒後自動消失
  useEffect(() => setError(null), [state?.step]);
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 6000);
    return () => clearTimeout(t);
  }, [error]);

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
        <AdminConnBar status={status} screens={0} />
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

  const offline = status !== "online";
  const inQuestion = state.phase !== "lobby" && state.phase !== "final";

  return (
    <div className="page admin">
      <AdminConnBar status={status} screens={state.screens} />
      <OfflineVeil status={status} lastUpdate={lastUpdate} />
      <main className="admin-main" inert={offline}>
        <div className="admin-cols" data-active={pane}>
          <div className="admin-col">
            {/* 遊戲進行中把控制列固定在上方；大廳時不固定，免得擋住題目編輯器 */}
            <ControlBar
              view={state}
              act={act}
              left={offline ? null : left}
              clockOffset={clockOffset}
              error={error}
              sticky={state.phase !== "lobby"}
              onLogout={onLogout}
            >
              <nav className="tabs admin-tabs" aria-label="管理畫面分頁">
                {PANES.map((p) => (
                  <button
                    key={p.id}
                    className={pane === p.id ? "active" : ""}
                    aria-current={pane === p.id ? "page" : undefined}
                    onClick={() => {
                      setPane(p.id);
                      window.scrollTo({ top: 0 });
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </nav>
            </ControlBar>

            {state.phase === "lobby" && (
              <div className="admin-pane" data-pane="bank">
                <PlanPanel view={state} act={act} />
              </div>
            )}
            <div className="admin-pane" data-pane="flow">
              {state.mode === "board" && (state.phase === "question" || state.phase === "locked") && (
                <BoardInputPanel key={state.qIndex} view={state} act={act} />
              )}
              {(state.phase === "draw" || state.phase === "leaderboard") && state.draws.length > 0 && (
                <DrawPanel view={state} act={act} />
              )}
              {inQuestion && <QuestionPanel view={state} act={act} />}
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
              <GroupsPanel view={state} act={act} />
            </div>
          </div>

          <div className="admin-col">
            {state.played.length > 0 && (
              <div className="admin-pane" data-pane="flow">
                <PlayedPanel view={state} act={act} />
              </div>
            )}
            <div className="admin-pane" data-pane="players">
              <PlayersPanel view={state} act={act} clockOffset={clockOffset} />
            </div>
            <div className="admin-pane" data-pane="bank">
              <QuestionBank view={state} act={act} password={password} />
            </div>
            <div className="admin-pane" data-pane="flow">
              <ResetPanel view={state} act={act} />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

// ───────── 本題（只有主持人看得到正解） ─────────

function QuestionPanel({ view, act }: { view: AdminView; act: Act }) {
  const confirm = useConfirm();
  const q = view.question;
  if (!q) return null;
  return (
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
        onClick={async () => {
          const ok = await confirm({
            title: `跳過第 ${view.qIndex + 1} 題？`,
            body: (
              <p>
                「{q.answerName}」這題作廢、不計分，投影直接進入
                {view.qIndex + 1 < view.qTotal ? "下一題" : "總結算"}。之後可以在「已出過的題目」恢復分數。
              </p>
            ),
            ok: "跳過本題",
            danger: true,
          });
          if (ok) act("skip");
        }}
      >
        跳過本題（不計分）
      </button>
    </section>
  );
}

// ───────── 本題抽籤結果（重抽） ─────────

function DrawPanel({ view, act }: { view: AdminView; act: Act }) {
  const confirm = useConfirm();
  const board = view.mode === "board";
  return (
    <section className="panel">
      <h3>本題抽籤結果</h3>
      <table>
        <tbody>
          {GROUPS.map((g) => {
            const d = view.draws.find((x) => x.group === g.id);
            const canRedraw = d && d.candidates.length > 0 && (!board || view.phase === "draw");
            return (
              <tr key={g.id}>
                <td style={{ color: g.color }}>{g.name}</td>
                <td>{d ? (d.winnerName ?? (board ? "（沒有組員）" : "（無人作答）")) : "—"}</td>
                {/* 黑板模式抽代表時還沒作答，分數一律 0，不顯示 */}
                <td>{d && !(board && view.phase === "draw") ? d.score.toLocaleString() : ""}</td>
                <td>
                  {canRedraw && (
                    <button
                      className="secondary small"
                      onClick={async () => {
                        const ok = await confirm({
                          title: `重抽 ${g.name}？`,
                          body: (
                            <p>
                              {board
                                ? `${d.winnerName} 不在現場時使用。投影重新播放輪盤，盡量不抽到同一人。`
                                : `投影重新播放輪盤，盡量不抽到同一人；${g.name}這題的分數改成新抽到的人的分數。`}
                            </p>
                          ),
                          ok: "重抽",
                        });
                        if (ok) act("redraw", { group: g.id });
                      }}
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
  );
}

// ───────── 已出過的題目 ─────────

function PlayedPanel({ view, act }: { view: AdminView; act: Act }) {
  const confirm = useConfirm();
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
                  onClick={async () => {
                    const ok = await confirm(
                      p.voided
                        ? { title: `恢復第 ${p.qIndex + 1} 題的分數？`, body: <p>這題各組的分數重新算進總分。</p>, ok: "恢復" }
                        : {
                            title: `作廢第 ${p.qIndex + 1} 題？`,
                            body: <p>「{p.answerName}」各組的分數全部不計，之後可以再恢復。</p>,
                            ok: "作廢",
                            danger: true,
                          },
                    );
                    if (ok) act("toggleVoid", { qIndex: p.qIndex });
                  }}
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

// ───────── 玩家網址與新遊戲 ─────────

function ResetPanel({ view, act }: { view: AdminView; act: Act }) {
  const confirm = useConfirm();
  return (
    <section className="panel">
      <p className="hint">玩家網址：{joinUrl(view.join)}</p>
      <button
        className="danger"
        onClick={async () => {
          const ok = await confirm({
            title: "開新遊戲？",
            body: (
              <>
                <p>所有分數、進度、抽籤結果都會歸零，投影回到大廳。這個動作不能復原。</p>
                <p className="hint">名單、手機綁定和題庫會保留。</p>
              </>
            ),
            ok: "歸零，開新遊戲",
            danger: true,
          });
          if (ok) act("reset");
        }}
      >
        新遊戲（分數歸零）
      </button>
    </section>
  );
}
