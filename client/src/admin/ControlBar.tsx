import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { GROUPS, TIMING, type GroupId } from "../../../shared/config.ts";
import type { AdminView, FinalScene, Stage } from "../../../shared/types.ts";
import { creditLabel } from "../../../shared/scoring.ts";
import { groupColor, groupName } from "../groups.ts";
import type { Act } from "./AdminApp.tsx";

const STAGE_NAME: Record<Stage, string> = { quiz: "酒精知識王", explore: "地質探勘" };

const PHASE_LABEL: Record<AdminView["phase"], string> = {
  lobby: "大廳",
  question: "作答中",
  locked: "已鎖定",
  reveal: "揭曉",
  draw: "抽人",
  leaderboard: "排行榜",
  break: "中場休息",
  final: "總結算",
};

/** 黑板模式：有代表、需要輸入答案的組別，以及還沒輸入的組別 */
export function boardProgress(v: AdminView) {
  const groups = GROUPS.filter((g) => v.draws.some((d) => d.group === g.id && d.winnerId));
  const missing = groups.filter((g) => !(g.id in v.boardEntries));
  return { groups, missing };
}

/** 知識王：被抽中、有代表但還沒判對錯的組 */
export function quizMissing(v: AdminView) {
  return GROUPS.filter((g) => v.draws.some((d) => d.group === g.id && d.winnerId) && !(g.id in v.quizJudge));
}

/** 「下一題」按鈕要寫什麼：同階段下一題、進入地質探勘、或總結算 */
function nextQuestionLabel(v: AdminView) {
  const { next, current, breakAt, breakDone } = v.timeline;
  if (v.phase !== "break" && breakAt !== null && !breakDone && current < breakAt && (next ?? Infinity) >= breakAt) {
    return "進入中場休息";
  }
  const it = next === null ? null : v.timeline.items.find((x) => x.pos === next);
  if (!it) return "進入總結算";
  const nextBoard = it.stage === "explore" && v.boardMode ? "（黑板模式）" : "";
  if (it.stage !== v.stage || v.phase === "break") {
    return `開始${STAGE_NAME[it.stage]}第 ${it.number} 題${nextBoard}`;
  }
  return `下一題（第 ${it.number} 題）${nextBoard}`;
}

/** 知識王的「下一步」 */
function quizLabel(v: AdminView): string | null {
  const groups = v.quiz?.groups ?? [];
  switch (v.phase) {
    case "draw": {
      if (groups.length === 0) return `抽出上台的組（${Math.min(v.quizPick.count, v.quizPick.groups.length)} 組）`;
      // 和伺服器同一個規則：推派的組不抽籤，只抽還沒推派的組；剩下的組都推派好了就直接進到齊頁
      const remaining = GROUPS.filter((g) => groups.includes(g.id) && !v.draws.some((d) => d.group === g.id));
      if (remaining.length === 0) return "顯示題目，開始倒數";
      const pending = remaining.filter((g) => !v.quizNominees[g.id]);
      if (pending.length === 0) return "顯示代表集合";
      return `抽 ${pending[0].name} 代表`;
    }
    case "question":
      return "提早結束倒數";
    case "locked":
      return "顯示答案";
    case "reveal":
      return v.timeline.next === null ? nextQuestionLabel(v) : "顯示排行榜";
    case "leaderboard":
      return nextQuestionLabel(v);
    default:
      return null;
  }
}

function quizHint(v: AdminView): string | null {
  const groups = v.quiz?.groups ?? [];
  switch (v.phase) {
    case "draw": {
      if (groups.length === 0) return "依下面「抽組設定」抽組；上台次數少的組優先";
      const remaining = GROUPS.filter((g) => groups.includes(g.id) && !v.draws.some((d) => d.group === g.id));
      if (remaining.length === 0) {
        return "投影停在「本題代表到齊」；準備好再按，按下後顯示題目並立刻開始倒數";
      }
      if (remaining.every((g) => v.quizNominees[g.id])) {
        return "所有上台的組都已推派完成，按下後直接進「本題代表到齊」（不播抽籤動畫）";
      }
      if (v.draws.length === 0) {
        return "各組有推派就在下面「本題」選人；推派的組不抽籤，按下一步只抽沒推派的組";
      }
      return "代表不在現場？在下面按重抽；還沒抽的組現在仍可改為推派";
    }
    case "question":
      return "倒數結束會自動停止";
    case "locked":
      return "可以先在下面判定對錯，再顯示答案";
    case "reveal":
      return v.timeline.next === null ? "這是最後一題，接著直接進入總結算（由最後一名往前揭曉名次）" : null;
    case "leaderboard":
      return v.timeline.next === null ? "這是最後一題，接著由最後一名往前揭曉名次" : null;
    default:
      return null;
  }
}

/** 總結算：由最後一名往前，下一個要揭曉的名次與並列組數；全部揭曉完為 null */
function nextFinal(v: AdminView) {
  const order = [...v.standings].sort((a, b) => b.rank - a.rank);
  if (v.finalRevealed >= order.length) return null;
  const rank = order[v.finalRevealed].rank;
  return { rank, tied: order.filter((x) => x.rank === rank).length, left: order.length - v.finalRevealed };
}

/** 名次都揭曉後，片尾每一段的「下一步」按鈕（null = 已經播完最後一段） */
const FINAL_LABEL: Record<FinalScene, string | null> = {
  standings: "播製作名單",
  roll: "播老胡的退休動畫",
  farewell: "顯示專案 QR code（歡迎賜予 Star）",
  star: null,
};

/** 片尾每一段的說明 */
const FINAL_HINT: Record<FinalScene, string> = {
  standings: "名次全部揭曉完畢；冠軍和彩帶會一直停著，準備好再按",
  roll: "製作名單捲完會停在夜空，準備好再按（老胡的退休動畫有配樂）",
  farewell: "退休動畫播完再按",
  star: "片尾播完了，遊戲結束",
};

/** 「下一步」按鈕上要寫什麼；沒有下一步時為 null */
function nextLabel(v: AdminView): string | null {
  const board = v.mode === "board";
  const nextBoard = v.boardMode ? "（黑板模式）" : "";
  if (v.frozen) return "解除冰封";
  if (v.interlude) return "返回遊戲";
  if (v.mode === "quiz" && v.phase !== "lobby" && v.phase !== "final" && v.phase !== "break") return quizLabel(v);
  switch (v.phase) {
    case "lobby": {
      const { quiz, explore } = v.stageTotals;
      if (explore > 0) return `開始地質探勘（${explore} 題${quiz ? `，接著酒精知識王 ${quiz} 題` : ""}）${nextBoard}`;
      return `開始酒精知識王（${quiz} 題）`;
    }
    case "question":
      return v.deadline === null && !board ? "顯示照片，開始倒數" : "提早鎖定";
    case "locked":
      return board ? "揭曉答案" : `開始抽人（抽 ${GROUPS[0].name}）`;
    case "reveal":
      if (v.explanationNext) return "顯示解說圖片";
      return v.best.length > 0 && !v.bestShown ? "顯示本題最佳" : "顯示排行榜";
    case "draw": {
      const next = GROUPS.find((g) => !v.draws.some((d) => d.group === g.id));
      if (next) return board ? `抽 ${next.name} 代表` : `抽 ${next.name}`;
      return board ? "出題，開始倒數" : "揭曉答案";
    }
    case "leaderboard":
      return nextQuestionLabel(v);
    case "break":
      return v.stageLobbyNext ? `進入${STAGE_NAME[v.stageLobbyNext]}大廳` : nextQuestionLabel(v);
    case "final": {
      const f = nextFinal(v);
      if (f) return `揭曉下一名（第 ${f.rank} 名${f.tied > 1 ? `，${f.tied} 組並列` : ""}）`;
      // 探勘結算揭完名次：繼續下一關
      if (v.finalKind === "explore") return nextQuestionLabel(v);
      return FINAL_LABEL[v.finalScene];
    }
  }
}

/** 按鈕下面的一句話：按下去之後會發生什麼，或還在等什麼 */
function nextHint(v: AdminView): string | null {
  const board = v.mode === "board";
  if (v.frozen) {
    return "投影和手機都凍住了，倒數停在原處、不能作答。冰封中只能解除冰封、排時間軸、管理玩家和題庫";
  }
  if (v.interlude) return "投影正在插播；按下後回到原本那一步，倒數從剩下的秒數繼續";
  if (v.mode === "quiz" && v.phase !== "lobby" && v.phase !== "final" && v.phase !== "break") return quizHint(v);
  switch (v.phase) {
    case "lobby":
      return v.stageTotals.quiz + v.stageTotals.explore === 0
        ? "題庫是空的，先到「題庫」新增題目"
        : "按下後投影開始第 1 題";
    case "question":
      if (v.deadline === null && !board) return "投影顯示待機畫面（第幾題），照片還沒出來；大家準備好再按";
      return board ? "代表在黑板上標記；可以邊倒數邊輸入答案" : "倒數結束會自動鎖定";
    case "locked":
      return board
        ? "按下後投影顯示正解與各組代表的標記"
        : `接著一組一組抽人（每組抽籤動畫約 ${Math.round(TIMING.rouletteMs / 1000)} 秒），抽完才揭曉分數`;
    case "reveal":
      if (v.best.length === 0) return null;
      return `本題最佳${v.bestShown ? "" : "（投影還沒顯示）"}：${v.best.map((b) => `${b.name} ${b.score.toLocaleString()}`).join("、")}`;
    case "draw": {
      const left = GROUPS.filter((g) => !v.draws.some((d) => d.group === g.id)).length;
      if (left > 0) return `還有 ${left} 組沒抽`;
      return board
        ? "代表不在現場？在下面「本題抽籤結果」按重抽"
        : "按下後投影顯示正解、所有人的落點和各組代表的分數";
    }
    case "leaderboard": {
      const next = v.timeline.next;
      if (next === null) return "這是最後一題，接著由最後一名往前揭曉名次";
      const item = v.timeline.items.find((x) => x.pos === next);
      if (item?.stage !== "explore") return null;
      const id = v.playlist[item.number - 1];
      const q = v.bank.find((x) => x.id === id);
      return q ? `下一題：${q.answerName}（${q.floor}）` : null;
    }
    case "break":
      if (v.stageLobby) return `投影顯示${STAGE_NAME[v.stage]}大廳和 QR code。準備好再按，按下後開始第一題`;
      return "休息時間：投影顯示營地和 QR code，還沒加入的人可以先掃碼。準備好再按";
    case "final": {
      const f = nextFinal(v);
      if (f) return `還剩 ${f.left} 組沒揭曉${v.finalKind === "explore" ? "（只算地質探勘的分數，不宣布冠軍）" : ""}`;
      if (v.finalKind === "explore") return "地質探勘的名次都揭曉了；準備好再按";
      if (v.finalScene === "star" && v.starSeconds > 0) {
        return `片尾播完了；${v.starSeconds} 秒後投影和手機自動回到排行榜（秒數在「進階」改）`;
      }
      return FINAL_HINT[v.finalScene];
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
 * - 抽籤後等投影的抽籤動畫播完（TIMING.rouletteMs）才能抽下一組。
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

  // 把控制列的高度告訴整個管理畫面：固定在上方時，捲動到某個面板要留出這段空間，免得被蓋住
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    const main = el?.closest<HTMLElement>(".admin-main");
    if (!el || !main) return;
    if (!sticky) {
      main.style.setProperty("--admin-control-h", "0px");
      return;
    }
    const update = () => main.style.setProperty("--admin-control-h", `${el.offsetHeight}px`);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sticky]);

  // 推派的代表不播抽籤動畫，不用等
  const lastDrawAt = view.draws.reduce((m, d) => (d.nominated ? m : Math.max(m, d.at)), 0);
  const coolUntil = view.phase === "draw" && lastDrawAt ? lastDrawAt + TIMING.rouletteMs : 0;
  const serverNow = Date.now() + clockOffset;
  // 冰封時「下一步」是解除冰封，不用等抽籤動畫
  const cooling = coolUntil > serverNow && !view.frozen;
  useTick(cooling);

  const label = nextLabel(view);
  const board = view.mode === "board";
  const inQuestion = !["lobby", "break", "final"].includes(view.phase);
  const { missing } = boardProgress(view);
  const quizBlockedBy = view.mode === "quiz" && view.phase === "reveal" ? quizMissing(view) : [];
  const boardBlocked =
    !view.frozen && ((board && view.phase === "locked" && missing.length > 0) || quizBlockedBy.length > 0);
  const busy = sent === view.step;

  async function next() {
    const step = view.step;
    setSent(step);
    const ok = await act(view.frozen ? "unfreeze" : "advance", { expect: step });
    if (!ok) setSent(null);
    // 保險：萬一新畫面一直沒來，幾秒後讓按鈕恢復
    else setTimeout(() => setSent((s) => (s === step ? null : s)), 4000);
  }

  // 鍵盤 Enter = 按「下一步」（見 useEnterToAdvance）
  const canAdvance = !!label && !busy && !cooling && !boardBlocked;
  useEnterToAdvance(canAdvance, next);

  let buttonText = label;
  if (busy) buttonText = "處理中…";
  else if (cooling) buttonText = `${label}（抽籤動畫播放中 ${Math.ceil((coolUntil - serverNow) / 1000)} 秒）`;

  const hint = view.frozen
    ? nextHint(view)
    : quizBlockedBy.length
      ? `還沒判定對錯：${quizBlockedBy.map((g) => g.name).join("、")}`
      : boardBlocked
        ? `還沒輸入答案：${missing.map((g) => g.name).join("、")}`
        : nextHint(view);
  const quiz = view.mode === "quiz";
  let status: string = PHASE_LABEL[view.phase];
  if (board && view.phase === "draw") status = "抽代表";
  if (quiz && view.phase === "question") status = "作答中";
  if (!quiz && !board && view.phase === "question" && view.deadline === null && !view.interlude) status = "待機";
  if (quiz && view.phase === "locked") status = "時間到";
  if (view.stageLobby) status = `${STAGE_NAME[view.stage]}大廳`;
  if (view.phase === "final" && view.finalKind === "explore") status = "地質探勘結算";
  if (view.frozen) status = "冰封中";

  return (
    <section ref={ref} className={`panel control ${sticky ? "sticky" : ""}`} aria-label="流程控制">
      <div className="row spread">
        <strong className="control-status">
          {board && inQuestion && <span className="tag">黑板</span>}
          {quiz && inQuestion && <span className="tag">知識王</span>}
          <span>{status}</span>
          {inQuestion && (
            <span>
              第 {view.qIndex + 1}/{view.qTotal} 題
            </span>
          )}
          {view.phase === "question" && left !== null && (
            <span className={left <= 5 ? "control-urgent" : ""}>剩 {left} 秒</span>
          )}
        </strong>
        <div className="control-actions">
          {view.phase !== "final" && (
            <button
              className={`small board-switch ${view.boardMode ? "" : "secondary"}`}
              aria-pressed={view.boardMode}
              aria-label="黑板模式（網路不行時用，地質探勘從下一題開始生效）"
              onClick={() => act("setBoardMode", { on: !view.boardMode })}
            >
              黑板<span className="board-switch-long">模式</span>：{view.boardMode ? "開" : "關"}
            </button>
          )}
          <button className="secondary small" onClick={onLogout}>
            登出
          </button>
        </div>
      </div>

      <div className="control-next">
        {label && (
          <button className="big" disabled={busy || cooling || boardBlocked} onClick={next} aria-keyshortcuts="Enter" title="快捷鍵：Enter">
            {buttonText}
          </button>
        )}
        {/* 冰封：隨時把投影和手機凍住（倒數停住）；冰封中這顆按鈕不顯示，「下一步」就是解除冰封 */}
        {!view.frozen && (
          <button className="secondary control-freeze" onClick={() => void act("freeze")} title="投影和手機蓋上冰封畫面，倒數停住">
            冰封
          </button>
        )}
      </div>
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

/**
 * 在管理畫面任何地方按 Enter 都等於按「下一步」，但下列情況不算：
 * - 焦點在輸入框、選單、文字區塊或按鈕上（Enter 照常輸入或按那顆按鈕）；
 * - 輸入法正在選字；
 * - 按住不放的連發；
 * - 確認對話框開著（Enter 只給對話框用）。
 * 送出時一樣帶 expect，網路重送也不會連跳兩步。
 */
function useEnterToAdvance(enabled: boolean, advance: () => void) {
  const latest = useRef({ enabled, advance });
  latest.current = { enabled, advance };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, button, a, [contenteditable], dialog")) return;
      if (document.querySelector("dialog[open]")) return;
      if (!latest.current.enabled) return;
      e.preventDefault();
      latest.current.advance();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

/** 這個階段最需要看的資訊（精簡版，詳細的在下面的面板） */
function PhaseSummary({ view }: { view: AdminView }) {
  const board = view.mode === "board";

  if (view.mode === "quiz" && !["lobby", "break", "final", "leaderboard"].includes(view.phase)) {
    const groups = view.quiz?.groups ?? [];
    if (groups.length === 0) return null;
    return (
      <ul className="chips" aria-label="本題上台的組">
        {groups.map((g) => {
          const d = view.draws.find((x) => x.group === g);
          const j = view.quizJudge[g];
          return (
            <Chip key={g} group={g} dim={!d}>
              {d ? (d.winnerName ?? "沒有組員") : "—"}
              {j !== undefined && `（${creditLabel(j)}）`}
            </Chip>
          );
        })}
      </ul>
    );
  }

  if (view.phase === "lobby" || view.stageLobby) {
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

  if (view.phase === "draw" || (view.phase === "reveal" && view.draws.length > 0)) {
    return (
      <ul className="chips" aria-label="本題抽籤結果">
        {GROUPS.map((g) => {
          const d = view.draws.find((x) => x.group === g.id);
          const name = d ? (d.winnerName ?? (board ? "沒有組員" : "無人作答")) : "—";
          return (
            <Chip key={g.id} group={g.id} dim={!d}>
              {name}
              {/* 一般模式：分數揭曉後才有 */}
              {d && !board && view.phase === "reveal" && ` ${d.score.toLocaleString()}`}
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
