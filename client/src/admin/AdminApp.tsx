import { useEffect, useState } from "react";
import { GROUPS, QUIZ } from "../../../shared/config.ts";
import type { AdminView, SubmitAck, TunnelStatus } from "../../../shared/types.ts";
import { FloorMap } from "../components/FloorMap.tsx";
import { joinUrl, useCountdown, useGame } from "../connection.ts";
import { AdminConnBar, OfflineVeil } from "./AdminConnection.tsx";
import { BoardInputPanel } from "./BoardInputPanel.tsx";
import { ConfirmProvider, useConfirm } from "./ConfirmDialog.tsx";
import { ControlBar } from "./ControlBar.tsx";
import { GroupsPanel } from "./GroupsPanel.tsx";
import { PlayersPanel } from "./PlayersPanel.tsx";
import { QuestionBank } from "./QuestionBank.tsx";
import { QuizBank } from "./QuizBank.tsx";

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

/** Cloudflare tunnel 的狀態說明（沒有自動開 tunnel 時不顯示） */
const TUNNEL_TEXT: Record<TunnelStatus, string | null> = {
  off: null,
  starting: "Cloudflare tunnel 啟動中…網址出來前，QR code 先用區域網路 IP（只有同一個 Wi-Fi 連得到）",
  up: "Cloudflare tunnel 已連上，Wi-Fi 和 4G 都連得到",
  down: "Cloudflare tunnel 斷了，正在自動重開；重開後網址會換，已經進來的玩家要重新掃 QR code",
  missing: "這台電腦沒裝 cloudflared，只有同一個 Wi-Fi 的手機連得到（安裝：winget install --id Cloudflare.cloudflared）",
};

/** 知識王的判定按鈕：答對、各種部分給分（比例）、答錯 */
const JUDGE_OPTIONS: [number, string][] = [
  [1, "答對"],
  ...QUIZ.partialCredits.map((c): [number, string] => [c, `${Math.round(c * 100)}%`]),
  [0, "答錯"],
];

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
              {(state.join.tunnel === "down" || state.join.tunnel === "missing") && (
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
      {/* 地圖很佔空間，預設摺起來；要對答案時再打開 */}
      <details className="answer-map">
        <summary>看正解位置（{q.floor} 地圖）</summary>
        <FloorMap floor={q.floor} markers={[{ x: q.x, y: q.y, color: "var(--color-signal)", kind: "star" }]} />
      </details>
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

// ───────── 酒精知識王：本題（抽人、判對錯） ─────────

function QuizPanel({ view, act }: { view: AdminView; act: Act }) {
  const confirm = useConfirm();
  const q = view.quizQuestion;
  const groups = view.quiz?.groups ?? [];
  const canJudge = ["locked", "reveal", "leaderboard"].includes(view.phase);
  return (
    <section className="panel">
      <h3>本題（只有你看得到答案）</h3>
      {q && (
        <div className="row start">
          {q.image && <img className="thumb" src={`/images/${encodeURIComponent(q.image)}`} alt="" />}
          <div>
            <p>{q.text}</p>
            <p>
              答案：<strong>{q.answer}</strong>
            </p>
            {q.explanation && <p className="hint">{q.explanation}</p>}
          </div>
        </div>
      )}

      {groups.length > 0 && (
        <table>
          <tbody>
            {groups.map((gid) => {
              const g = GROUPS.find((x) => x.id === gid)!;
              const d = view.draws.find((x) => x.group === gid);
              const j = view.quizJudge[gid];
              return (
                <tr key={gid}>
                  <td style={{ color: g.color }}>{g.name}</td>
                  <td>{d ? (d.winnerName ?? "（沒有組員）") : "—"}</td>
                  <td>
                    {canJudge && d?.winnerId && (
                      <div className="row start" role="group" aria-label={`${g.name} 的判定`}>
                        {JUDGE_OPTIONS.map(([credit, label]) => (
                          <button
                            key={credit}
                            className={j === credit ? "small" : "secondary small"}
                            aria-pressed={j === credit}
                            title={`+${Math.round(QUIZ.correctScore * credit).toLocaleString()} 分`}
                            onClick={() => act("quizJudge", { group: gid, credit: j === credit ? null : credit })}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                    {view.phase === "draw" && d && d.candidates.length > 0 && (
                      <button
                        className="secondary small"
                        onClick={async () => {
                          const ok = await confirm({
                            title: `重抽 ${g.name}？`,
                            body: <p>{d.winnerName} 不在現場時使用。投影重新播放輪盤，盡量不抽到同一人。</p>,
                            ok: "重抽",
                          });
                          if (ok) act("redraw", { group: gid });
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
      )}
      {canJudge && (
        <p className="hint">
          答對 +{QUIZ.correctScore.toLocaleString()} 分；部分給分依比例
          （{QUIZ.partialCredits.map((c) => `${Math.round(c * 100)}% = ${Math.round(QUIZ.correctScore * c).toLocaleString()}`).join("、")}）；再按一次可以取消判定。
        </p>
      )}

      <div className="row start">
        {view.phase === "draw" && groups.length > 0 && (
          <button
            className="secondary"
            onClick={async () => {
              const ok = await confirm({
                title: "重新抽組？",
                body: <p>已抽出的組和代表都會清掉，依目前的抽組設定重新抽。</p>,
                ok: "重新抽組",
              });
              if (ok) act("quizRepick");
            }}
          >
            重新抽組
          </button>
        )}
        <button
          className="secondary"
          onClick={async () => {
            const ok = await confirm({
              title: `跳過知識王第 ${view.qIndex + 1} 題？`,
              body: <p>這題作廢、不計分，直接進入下一題。之後可以在「已出過的題目」恢復分數。</p>,
              ok: "跳過本題",
              danger: true,
            });
            if (ok) act("skip");
          }}
        >
          跳過本題（不計分）
        </button>
      </div>
    </section>
  );
}

/** 知識王抽組設定：從哪些組抽、每題抽幾組（下一次抽組時生效） */
function QuizPickPanel({ view, act }: { view: AdminView; act: Act }) {
  const { groups, count } = view.quizPick;
  const set = (patch: Partial<typeof view.quizPick>) => act("setQuizPick", { pick: { groups, count, ...patch } });
  return (
    <section className="panel">
      <h3>知識王抽組設定</h3>
      <p className="hint">勾選可以被抽的組；只勾兩組 = 指定這兩組上台。上台次數少的組優先被抽。</p>
      <div className="row start">
        {GROUPS.map((g) => (
          <label key={g.id} className="check">
            <input
              type="checkbox"
              checked={groups.includes(g.id)}
              onChange={(e) =>
                set({ groups: e.target.checked ? [...groups, g.id] : groups.filter((x) => x !== g.id) })
              }
            />
            <span style={{ color: g.color }}>{g.name}</span>
            <span className="hint">（上台 {view.quizAppearances[g.id] ?? 0} 次）</span>
          </label>
        ))}
      </div>
      <label className="check">
        每題抽
        <input
          type="number"
          min={1}
          max={GROUPS.length}
          className="narrow"
          value={count}
          onChange={(e) => e.target.value !== "" && set({ count: Number(e.target.value) })}
        />
        組
      </label>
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
                {/* 抽人一律在揭曉前，這時還沒有公開分數，不顯示 */}
                <td>{d && view.phase !== "draw" ? d.score.toLocaleString() : ""}</td>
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

function PlayedTable({ view, act }: { view: AdminView; act: Act }) {
  const confirm = useConfirm();
  if (view.played.length === 0) return <p className="hint">還沒有出過題目。</p>;
  return (
    <>
      <table>
        <tbody>
          {view.played.map((p) => (
            <tr key={p.key} className={p.voided ? "dim" : ""}>
              <td>
                {p.stage === "quiz" ? "知識王" : "探勘"}第 {p.qIndex + 1} 題
              </td>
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
                    if (ok) act("toggleVoid", { qIndex: p.key });
                  }}
                >
                  {p.voided ? "恢復" : "作廢"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

// ───────── 進階：不常用或危險的操作（預設摺起來） ─────────

function AdvancedPanel({ view, act }: { view: AdminView; act: Act }) {
  const confirm = useConfirm();
  const voided = view.played.filter((p) => p.voided).length;
  return (
    <details className="panel advanced">
      <summary>
        <h3>進階</h3>
        <span className="hint">
          已出過的題目（{view.played.length} 題{voided > 0 ? `，作廢 ${voided} 題` : ""}）、玩家網址、新遊戲
        </span>
      </summary>
      <h4>已出過的題目</h4>
      <PlayedTable view={view} act={act} />
      <h4>玩家網址</h4>
      <p className="hint">{joinUrl(view.join)}</p>
      {TUNNEL_TEXT[view.join.tunnel] && <p className="hint">{TUNNEL_TEXT[view.join.tunnel]}</p>}
      <h4>新遊戲</h4>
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
    </details>
  );
}
