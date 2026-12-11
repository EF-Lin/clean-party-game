import { useState } from "react";
import type { Socket } from "socket.io-client";
import { GROUPS } from "../../../shared/config.ts";
import type { AdminView, SubmitAck } from "../../../shared/types.ts";
import { ConnectionBar } from "../components/ConnectionBar.tsx";
import { FloorMap } from "../components/FloorMap.tsx";
import { joinUrl, useCountdown, useGame } from "../connection.ts";
import { groupColor, groupName } from "../groups.ts";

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
  switch (v.phase) {
    case "lobby":
      return `開始遊戲（共 ${v.bankSize} 題）`;
    case "question":
      return "提早鎖定";
    case "locked":
      return "揭曉答案";
    case "reveal":
    case "draw": {
      const next = GROUPS.find((g) => !v.draws.some((d) => d.group === g.id));
      return next ? `抽 ${next.name}` : "顯示排行榜";
    }
    case "leaderboard":
      return v.qIndex + 1 < v.qTotal ? `下一題（第 ${v.qIndex + 2} 題）` : "總結算";
    case "final":
      return null;
  }
}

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

  const label = nextLabel(state);
  const q = state.question;
  const onlineCount = state.players.filter((p) => p.online).length;

  return (
    <div className="page admin">
      <ConnectionBar status={status} />
      <main className="admin-main">
        <section className="panel">
          <div className="row spread">
            <strong>
              {PHASE_LABEL[state.phase]}
              {state.qIndex >= 0 && state.phase !== "final" && ` · 第 ${state.qIndex + 1}/${state.qTotal} 題`}
              {state.phase === "question" && ` · ⏱ ${left}`}
            </strong>
            <button className="secondary small" onClick={onLogout}>
              登出
            </button>
          </div>
          {label && (
            <button className="big" onClick={() => act(socket, "advance", setError, stepKey(state))}>
              {label} ▶
            </button>
          )}
          {error && <p className="error">{error}</p>}
          <p className="hint">玩家網址：{joinUrl(state.join)}</p>
        </section>

        {q && state.phase !== "final" && (
          <section className="panel">
            <h3>本題（只有你看得到正解）</h3>
            <div className="row">
              <img className="thumb" src={`/images/${encodeURIComponent(q.image)}`} alt="" />
              <div>
                <p>
                  <strong>{q.answerName}</strong>（{q.floor}）
                </p>
                {q.note && <p className="hint">{q.note}</p>}
              </div>
            </div>
            <FloorMap floor={q.floor} markers={[{ x: q.x, y: q.y, color: "#ffd34e", kind: "star" }]} />
          </section>
        )}

        <section className="panel">
          <h3>各組</h3>
          <table>
            <thead>
              <tr>
                <th>組別</th>
                <th>已加入</th>
                <th>已作答</th>
                <th>總分</th>
              </tr>
            </thead>
            <tbody>
              {state.groups.map((g) => (
                <tr key={g.group}>
                  <td style={{ color: groupColor(g.group) }}>{groupName(g.group)}</td>
                  <td>
                    {g.joined}/{g.total}
                  </td>
                  <td>{g.answered}</td>
                  <td>{state.standings.find((s) => s.group === g.group)?.total.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel">
          <h3>
            玩家（在線 {onlineCount} / {state.players.length}）
          </h3>
          <table>
            <thead>
              <tr>
                <th>姓名</th>
                <th>組別</th>
                <th>狀態</th>
                <th>本題</th>
              </tr>
            </thead>
            <tbody>
              {state.players.map((p) => (
                <tr key={p.id} className={p.bound ? "" : "dim"}>
                  <td>{p.name}</td>
                  <td style={{ color: groupColor(p.group) }}>{groupName(p.group)}</td>
                  <td>{!p.bound ? "未加入" : p.online ? "🟢 在線" : "🔴 離線"}</td>
                  <td>{p.answered ? "✓" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel danger-zone">
          <button
            className="danger"
            onClick={() => {
              if (confirm("確定要開新遊戲嗎？所有分數和進度都會歸零（名單綁定保留）。")) {
                act(socket, "reset", setError);
              }
            }}
          >
            新遊戲（分數歸零）
          </button>
        </section>
      </main>
    </div>
  );
}

/** 目前進度的識別字串；伺服器用來確認主持人按的是「現在這一步」 */
function stepKey(v: AdminView) {
  return `${v.phase}:${v.qIndex}:${v.draws.length}`;
}

async function act(socket: Socket, name: string, setError: (e: string | null) => void, expect?: string) {
  setError(null);
  try {
    const res: SubmitAck = await socket.timeout(5000).emitWithAck("admin:action", name, expect);
    if (!res.ok) setError(res.error);
  } catch {
    setError("沒有收到伺服器回應，請檢查連線後再按一次");
  }
}
