import { useEffect, useState } from "react";
import type { AdminView, SubmitAck } from "../../../shared/types.ts";
import { useCountdown, useGame } from "../connection.ts";
import { AdminConnBar, OfflineVeil } from "./AdminConnection.tsx";
import { ConfirmProvider } from "./ConfirmDialog.tsx";
import { BoardInputPanel } from "./BoardInputPanel.tsx";
import { ControlBar } from "./ControlBar.tsx";
import { GroupsPanel } from "./GroupsPanel.tsx";
import { PlayersPanel } from "./PlayersPanel.tsx";
import { QuestionBank } from "./QuestionBank.tsx";
import { QuizBank } from "./QuizBank.tsx";
import { Timeline } from "./Timeline.tsx";
import { QuizPanel, QuizPickPanel } from "./QuizPanels.tsx";
import { AdvancedPanel, DrawPanel, QuestionPanel, TUNNEL_TEXT } from "./RoundPanels.tsx";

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

/** 筆電兩欄時右欄的分頁：玩家名單和題庫都很長，一次只顯示一個 */
type SidePane = "players" | "bank";
/** 題庫分頁裡的兩個題庫（所有尺寸都分頁） */
type BankTab = "quiz" | "explore";

function AdminConsole({ password, onLogout }: { password: string; onLogout: () => void }) {
  const { socket, status, state, authError, clockOffset } = useGame<AdminView>("admin", { password });
  const [error, setError] = useState<string | null>(null);
  const [pane, setPane] = useState<Pane>("flow");
  const [side, setSide] = useState<SidePane>("players");
  const [bankTab, setBankTab] = useState<BankTab>("quiz");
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
      if (!res.ok) setError(res.error === "這題不是地質知識王" ? "這題不是酒精知識王" : res.error);
      return res.ok;
    } catch {
      setError("沒有收到伺服器回應，請檢查連線後再按一次");
      return false;
    }
  };

  const offline = status !== "online";
  const inQuestion = !["lobby", "break", "final"].includes(state.phase);

  return (
    <div className="page admin">
      <AdminConnBar status={status} screens={state.screens} />
      <OfflineVeil status={status} lastUpdate={lastUpdate} />
      <main className="admin-main" inert={offline}>
        <div className="admin-cols" data-active={pane} data-side={side}>
          {/* 時間軸（遊戲開始後才有）：筆電時橫跨兩欄放在最上面；手機屬於「流程」分頁，排在控制列下面 */}
          {state.phase !== "lobby" && (
            <div className="admin-pane admin-timeline" data-pane="flow">
              <Timeline view={state} act={act} />
            </div>
          )}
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

            <div className="admin-pane" data-pane="flow">
              {/* tunnel 出問題時外網的玩家連不進來，放在流程分頁最上面提醒主持人 */}
              {(state.join.tunnel === "down" || state.join.tunnel === "missing" || state.join.tunnel === "unreachable") && (
                <p className="error" role="status">{TUNNEL_TEXT[state.join.tunnel]}</p>
              )}
              {state.mode === "board" && (state.phase === "question" || state.phase === "locked") && (
                <BoardInputPanel key={`${state.stage}-${state.qIndex}`} view={state} act={act} />
              )}
              {state.mode === "quiz" && inQuestion && <QuizPanel view={state} act={act} />}
              {state.mode !== "quiz" &&
                ["draw", "reveal", "leaderboard"].includes(state.phase) &&
                state.draws.length > 0 && <DrawPanel view={state} act={act} />}
              {inQuestion && <QuestionPanel view={state} act={act} />}
              {/* 抽組設定只有知識王階段用得到（大廳時 stage 是接下來要開始的階段） */}
              {state.stage === "quiz" && state.phase !== "final" && (
                <QuizPickPanel view={state} act={act} />
              )}
              <GroupsPanel view={state} act={act} />
              <AdvancedPanel view={state} act={act} />
            </div>
          </div>

          <div className="admin-col">
            <nav className="tabs side-tabs" aria-label="右欄分頁">
              {(
                [
                  ["players", `玩家（${state.players.length}）`],
                  ["bank", "題庫"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  className={side === id ? "active" : ""}
                  aria-current={side === id ? "page" : undefined}
                  onClick={() => setSide(id)}
                >
                  {label}
                </button>
              ))}
            </nav>
            <div className="admin-pane" data-pane="players">
              <PlayersPanel view={state} act={act} clockOffset={clockOffset} />
            </div>
            <div className="admin-pane" data-pane="bank">
              <nav className="tabs bank-tabs" aria-label="題庫分頁">
                {(
                  [
                    ["quiz", `知識王（${state.quizBank.length}）`],
                    ["explore", `地質探勘（${state.bank.length}）`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    className={bankTab === id ? "active" : ""}
                    aria-current={bankTab === id ? "page" : undefined}
                    onClick={() => setBankTab(id)}
                  >
                    {label}
                  </button>
                ))}
              </nav>
              {/* 用 hidden 藏起來而不是不畫：切換分頁時，編輯到一半的題目不會不見 */}
              <div className="bank-pane" hidden={bankTab !== "quiz"}>
                <QuizBank view={state} act={act} password={password} />
              </div>
              <div className="bank-pane" hidden={bankTab !== "explore"}>
                <QuestionBank view={state} act={act} password={password} />
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
