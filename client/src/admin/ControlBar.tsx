import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { GROUPS, TIMING, type GroupId } from "../../../shared/config.ts";
import type { AdminView } from "../../../shared/types.ts";
import { groupColor, groupName } from "../groups.ts";
import type { Act } from "./AdminApp.tsx";

const PHASE_LABEL: Record<AdminView["phase"], string> = {
  lobby: "大廳",
  question: "作答中",
  locked: "已鎖定",
  reveal: "揭曉",
  draw: "抽人",
  leaderboard: "排行榜",
  final: "總結算",
};

/** 黑板模式：有代表、需要輸入答案的組別，以及還沒輸入的組別 */
export function boardProgress(v: AdminView) {
  const groups = GROUPS.filter((g) => v.draws.some((d) => d.group === g.id && d.winnerId));
  const missing = groups.filter((g) => !(g.id in v.boardEntries));
  return { groups, missing };
}

/** 總結算：由最後一名往前，下一個要揭曉的名次與並列組數；全部揭曉完為 null */
function nextFinal(v: AdminView) {
  const order = [...v.standings].sort((a, b) => b.rank - a.rank);
  if (v.finalRevealed >= order.length) return null;
  const rank = order[v.finalRevealed].rank;
  return { rank, tied: order.filter((x) => x.rank === rank).length, left: order.length - v.finalRevealed };
}

/** 「下一步」按鈕上要寫什麼；沒有下一步時為 null */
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
      return v.qIndex + 1 < v.qTotal ? `下一題（第 ${v.qIndex + 2} 題）${nextBoard}` : "進入總結算";
    case "final": {
      const f = nextFinal(v);
      if (!f) return null;
      return `揭曉下一名（第 ${f.rank} 名${f.tied > 1 ? `，${f.tied} 組並列` : ""}）`;
    }
  }
}

/** 按鈕下面的一句話：按下去之後會發生什麼，或還在等什麼 */
function nextHint(v: AdminView): string | null {
  const board = v.mode === "board";
  switch (v.phase) {
    case "lobby":
      return v.planCount === 0 ? "題庫是空的，先到「題庫」新增題目" : "按下後投影開始第 1 題";
    case "question":
      return board ? "代表在黑板上標記；可以邊倒數邊輸入答案" : "倒數結束會自動鎖定";
    case "locked":
      return board ? "按下後投影顯示正解與各組代表的標記" : "按下後投影顯示正解與所有人的落點";
    case "reveal":
      return board ? null : `接著一組一組抽人（每組輪盤約 ${Math.round(TIMING.rouletteMs / 1000)} 秒）`;
    case "draw": {
      const left = GROUPS.filter((g) => !v.draws.some((d) => d.group === g.id)).length;
      if (left > 0) return `還有 ${left} 組沒抽`;
      return board ? "代表不在現場？在下面「本題抽籤結果」按重抽" : null;
    }
    case "leaderboard": {
      if (v.qIndex + 1 >= v.qTotal) return "這是最後一題，接著由最後一名往前揭曉名次";
      const id = v.playlist[v.qIndex + 1];
      const q = v.bank.find((x) => x.id === id);
      return q ? `下一題：${q.answerName}（${q.floor}）` : null;
    }
    case "final": {
      const f = nextFinal(v);
      return f ? `還剩 ${f.left} 組沒揭曉` : "名次全部揭曉完畢";
    }
  }
}

/** 每隔一段時間重畫一次（只有需要時才跑） */
function useTick(active: boolean, ms = 250) {
  const [, setN] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setN((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [active, ms]);
}

/**
 * 主持人控制列：目前階段、下一步按鈕、這個階段最需要看的資訊。
 * - 送出中、或伺服器還沒送來新畫面前，按鈕停用（避免連按跳兩步）。
 * - 抽籤後等投影輪盤播完（TIMING.rouletteMs）才能抽下一組。
 */
export function ControlBar({
  view,
  act,
  left,
  clockOffset,
  error,
  sticky,
  onLogout,
  children,
}: {
  view: AdminView;
  act: Act;
  left: number | null;
  clockOffset: number;
  error: string | null;
  sticky: boolean;
  onLogout: () => void;
  /** 控制列最下面的內容（手機版的分頁） */
  children?: ReactNode;
}) {
  const [sent, setSent] = useState<string | null>(null);
  // 伺服器送來新的進度 = 上一次按的已經生效
  useEffect(() => setSent(null), [view.step]);

  const lastDrawAt = view.draws.reduce((m, d) => Math.max(m, d.at), 0);
  const coolUntil = view.phase === "draw" && lastDrawAt ? lastDrawAt + TIMING.rouletteMs : 0;
  const serverNow = Date.now() + clockOffset;
  const cooling = coolUntil > serverNow;
  useTick(cooling);

  const label = nextLabel(view);
  const board = view.mode === "board";
  const inQuestion = view.phase !== "lobby" && view.phase !== "final";
  const { missing } = boardProgress(view);
  const boardBlocked = board && view.phase === "locked" && missing.length > 0;
  const busy = sent === view.step;

  async function next() {
    const step = view.step;
    setSent(step);
    const ok = await act("advance", { expect: step });
    if (!ok) setSent(null);
    // 保險：萬一新畫面一直沒來，幾秒後讓按鈕恢復
    else setTimeout(() => setSent((s) => (s === step ? null : s)), 4000);
  }

  let buttonText = label;
  if (busy) buttonText = "處理中…";
  else if (cooling) buttonText = `${label}（輪盤轉動中 ${Math.ceil((coolUntil - serverNow) / 1000)} 秒）`;

  const hint = boardBlocked ? `還沒輸入答案：${missing.map((g) => g.name).join("、")}` : nextHint(view);

  return (
    <section className={`panel control ${sticky ? "sticky" : ""}`} aria-label="流程控制">
      <div className="row spread">
        <strong className="control-status">
          {board && inQuestion && <span className="tag">黑板</span>}
          <span>{board && view.phase === "draw" ? "抽代表" : PHASE_LABEL[view.phase]}</span>
          {inQuestion && (
            <span>
              第 {view.qIndex + 1}/{view.qTotal} 題
            </span>
          )}
          {view.phase === "question" && left !== null && (
            <span className={left <= 5 ? "control-urgent" : ""}>剩 {left} 秒</span>
          )}
        </strong>
        <button className="secondary small" onClick={onLogout}>
          登出
        </button>
      </div>

      {label && (
        <button className="big" disabled={busy || cooling || boardBlocked} onClick={next}>
          {buttonText}
        </button>
      )}
      {hint && <p className={`control-hint ${boardBlocked ? "warn" : ""}`}>{hint}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <PhaseSummary view={view} />
      {children}
    </section>
  );
}

/** 這個階段最需要看的資訊（精簡版，詳細的在下面的面板） */
function PhaseSummary({ view }: { view: AdminView }) {
  const board = view.mode === "board";

  if (view.phase === "lobby") {
    const joined = view.groups.reduce((n, g) => n + g.joined, 0);
    const total = view.groups.reduce((n, g) => n + g.total, 0);
    return (
      <ul className="chips" aria-label="各組加入人數">
        <li className="chip-total">
          已加入 {joined}/{total}
        </li>
        {view.groups.map((g) => (
          <Chip key={g.group} group={g.group}>
            {g.joined}/{g.total}
          </Chip>
        ))}
      </ul>
    );
  }

  if ((view.phase === "question" || view.phase === "locked") && !board) {
    const answered = view.groups.reduce((n, g) => n + g.answered, 0);
    const online = view.players.filter((p) => p.online && !p.kicked).length;
    return (
      <ul className="chips" aria-label="各組作答人數">
        <li className="chip-total">
          已作答 {answered} 人・在線 {online} 人
        </li>
        {view.groups.map((g) => (
          <Chip key={g.group} group={g.group}>
            {g.answered}/{g.joined}
          </Chip>
        ))}
      </ul>
    );
  }

  if ((view.phase === "question" || view.phase === "locked") && board) {
    const { groups } = boardProgress(view);
    return (
      <ul className="chips" aria-label="各組黑板答案">
        {groups.map((g) => {
          const e = view.boardEntries[g.id];
          return (
            <Chip key={g.id} group={g.id} dim={e === undefined}>
              {e === undefined ? "未輸入" : e === null ? "放棄" : e.floor}
            </Chip>
          );
        })}
      </ul>
    );
  }

  if (view.phase === "reveal" && !board && view.reveal && view.reveal.best.length > 0) {
    return (
      <p className="control-best">
        最接近：
        {view.reveal.best.map((b, i) => (
          <span key={i}>
            {i > 0 && "、"}
            <span style={{ color: groupColor(b.group) }}>{b.name}</span> {b.score.toLocaleString()}
          </span>
        ))}
      </p>
    );
  }

  if (view.phase === "draw" || (view.phase === "reveal" && view.draws.length > 0)) {
    return (
      <ul className="chips" aria-label="本題抽籤結果">
        {GROUPS.map((g) => {
          const d = view.draws.find((x) => x.group === g.id);
          const name = d ? (d.winnerName ?? (board ? "沒有組員" : "無人作答")) : "—";
          return (
            <Chip key={g.id} group={g.id} dim={!d}>
              {name}
              {d && !board && ` ${d.score.toLocaleString()}`}
            </Chip>
          );
        })}
      </ul>
    );
  }

  if (view.phase === "leaderboard" || view.phase === "final") {
    const rows = [...view.standings].sort((a, b) => a.rank - b.rank);
    // 總結算：只列出已揭曉的（由最後一名往前），沒揭曉的顯示「？」
    const hiddenCount = view.phase === "final" ? rows.length - view.finalRevealed : 0;
    return (
      <ol className="chips" aria-label="名次">
        {rows.map((s, i) => {
          const delta = view.lastRound?.find((r) => r.group === s.group)?.delta ?? 0;
          const hidden = i < hiddenCount;
          return (
            <Chip key={s.group} group={s.group} dim={hidden}>
              第 {s.rank} 名 {s.total.toLocaleString()}
              {view.phase === "leaderboard" && delta > 0 && ` (+${delta.toLocaleString()})`}
              {hidden && "（未揭曉）"}
            </Chip>
          );
        })}
      </ol>
    );
  }

  return null;
}

function Chip({ group, dim, children }: { group: GroupId; dim?: boolean; children: ReactNode }) {
  return (
    <li className={`chip ${dim ? "dim" : ""}`} style={{ "--g": groupColor(group) } as CSSProperties}>
      <span className="chip-name">{groupName(group)}</span> {children}
    </li>
  );
}
