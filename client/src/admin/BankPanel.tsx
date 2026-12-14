import { useEffect, useState, type ReactNode } from "react";
import type { AdminView, QuestionPlan } from "../../../shared/types.ts";
import type { Act } from "./AdminApp.tsx";

/** 題庫列表上的一題（地質探勘、知識王共用） */
export interface BankItem {
  id: string;
  image?: string;
  title: string;
  sub: string;
}

const imageUrl = (name: string) => `/images/${encodeURIComponent(name)}`;

/** 隨機產生題目 id（格式和伺服器一樣），新增題目時先決定好，存完才能把它加進出題順序 */
export const newQuestionId = (prefix: string) =>
  `${prefix}_${Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("")}`;

/**
 * 題庫 + 出題設定合在一起：
 * - 大廳：勾選「出這題」= 本場會出；取消 = 隱藏（題目還在題庫，只是不出）；▲▼ 調整出題順序。
 * - 遊戲中、總結算：依本場出題順序列出，不能改設定。
 *
 * 伺服器的出題設定 plan.ids 空陣列代表「整個題庫依題庫順序」，
 * 這裡把它當成「全部都出」顯示；一旦隱藏或排序過，就改存完整的 id 清單。
 */
export function BankPanel({
  view,
  act,
  stage,
  items,
  onAdd,
  onEdit,
  onDelete,
}: {
  view: AdminView;
  act: Act;
  stage: "explore" | "quiz";
  items: BankItem[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const quiz = stage === "quiz";
  const plan = quiz ? view.quizPlan : view.plan;
  const planCount = quiz ? view.quizPlanCount : view.planCount;
  const playlist = quiz ? view.quizList : view.playlist;
  const lobby = view.phase === "lobby";
  const inGame = !lobby && view.phase !== "final";
  const [expanded, setExpanded] = useState(lobby || items.length === 0);

  const setPlan = (patch: Partial<QuestionPlan>) =>
    act(quiz ? "setQuizPlan" : "setPlan", { plan: { ...plan, ...patch } });

  const byId = new Map(items.map((q) => [q.id, q]));
  const custom = plan.ids.length > 0;
  const shownIds = custom ? plan.ids.filter((id) => byId.has(id)) : items.map((q) => q.id);
  // 「不出的題目」只在大廳另外列；遊戲中它們已經排在本場清單後面
  const hiddenIds = lobby && custom ? items.filter((q) => !plan.ids.includes(q.id)).map((q) => q.id) : [];

  function move(id: string, delta: -1 | 1) {
    const ids = [...shownIds];
    const i = ids.indexOf(id);
    const j = i + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setPlan({ ids });
  }

  // 題數先放在本機，打完（離開欄位或按 Enter）才送出：不然輸入 12 會先送出 1
  const [countDraft, setCountDraft] = useState(plan.count === null ? "" : String(plan.count));
  const [editingCount, setEditingCount] = useState(false);
  useEffect(() => {
    if (!editingCount) setCountDraft(plan.count === null ? "" : String(plan.count));
  }, [plan.count, editingCount]);
  function commitCount() {
    setEditingCount(false);
    const n = Math.floor(Number(countDraft));
    const count = countDraft.trim() === "" || !(n >= 1) ? null : n;
    if (count !== plan.count) setPlan({ count });
    else setCountDraft(count === null ? "" : String(count));
  }

  const name = quiz ? "知識王題庫" : "地質探勘題庫";
  const headline = lobby
    ? `${name}（${items.length} 題，將出 ${planCount} 題）`
    : `${name}（${items.length} 題，本場出 ${playlist.length} 題）`;

  // 遊戲中 / 總結算：本場的題目依順序在前，其他排後面
  const listIds = lobby ? shownIds : [...playlist.filter((id) => byId.has(id)), ...items.map((q) => q.id).filter((id) => !playlist.includes(id))];

  function row(id: string, i: number, hidden: boolean): ReactNode {
    const q = byId.get(id)!;
    const order = lobby ? (hidden ? null : i + 1) : playlist.indexOf(id) + 1 || null;
    const locked = inGame && playlist.includes(id);
    const lastShown = !hidden && shownIds.length === 1;
    return (
      <li key={id} className={`${hidden || (!lobby && !order) ? "dim" : ""} ${q.image ? "" : "no-img"}`}>
        <span className="order">{order ? `${order}.` : "—"}</span>
        {q.image && <img src={imageUrl(q.image)} alt="" loading="lazy" />}
        <div className="bank-info">
          <strong>{q.title}</strong>
          <span className="hint">
            {q.sub}
            {locked && "，本場使用中"}
            {!lobby && !order && "，本場不出"}
          </span>
        </div>
        <div className="bank-actions">
          {lobby && (
            <label className="check" title={lastShown ? "至少要出一題" : undefined}>
              <input
                type="checkbox"
                checked={!hidden}
                disabled={lastShown}
                onChange={() =>
                  setPlan({ ids: hidden ? [...shownIds, id] : shownIds.filter((x) => x !== id) })
                }
              />
              出這題
            </label>
          )}
          {lobby && !hidden && !plan.shuffle && (
            <>
              <button className="secondary small" aria-label="往前移" disabled={i === 0} onClick={() => move(id, -1)}>
                ▲
              </button>
              <button
                className="secondary small"
                aria-label="往後移"
                disabled={i === shownIds.length - 1}
                onClick={() => move(id, 1)}
              >
                ▼
              </button>
            </>
          )}
          <button className="secondary small" disabled={locked} onClick={() => onEdit(id)}>
            編輯
          </button>
          <button className="danger small" disabled={locked} onClick={() => onDelete(id)}>
            刪除
          </button>
        </div>
      </li>
    );
  }

  return (
    <section className="panel bank-panel">
      <div className="row spread">
        <h3>{headline}</h3>
        <div className="row">
          <button className="secondary small" onClick={() => setExpanded(!expanded)}>
            {expanded ? "收起" : "展開"}
          </button>
          <button className="small" onClick={onAdd}>
            ＋ 新增題目
          </button>
        </div>
      </div>

      {lobby && (
        <>
          <div className="row" style={{ justifyContent: "flex-start" }}>
            <label className="check">
              <input type="checkbox" checked={plan.shuffle} onChange={(e) => setPlan({ shuffle: e.target.checked })} />
              隨機打亂順序
            </label>
            <label className="check">
              只出
              <input
                type="number"
                min={1}
                className="narrow"
                placeholder="全部"
                enterKeyHint="done"
                value={countDraft}
                onFocus={() => setEditingCount(true)}
                onChange={(e) => setCountDraft(e.target.value)}
                onBlur={commitCount}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
              題
            </label>
          </div>
          {editingCount && <p className="hint">打完題數後按 Enter 或點別的地方，才會送出。</p>}
          <p className="hint">
            {plan.shuffle
              ? `開始時從要出的 ${shownIds.length} 題隨機${plan.count ? `抽 ${plan.count} 題` : "排順序"}。`
              : `依下面的順序出題${plan.count ? `，只出前 ${plan.count} 題` : ""}。`}
            取消「出這題」= 隱藏，題目還留在題庫裡。
          </p>
        </>
      )}

      {expanded && (
        <>
          <ul className="bank-list">
            {listIds.map((id, i) => row(id, i, false))}
            {items.length === 0 && <li className="hint">題庫是空的，按「＋ 新增題目」開始出題</li>}
          </ul>
          {hiddenIds.length > 0 && (
            <>
              <div className="row spread bank-hidden-head">
                <h4>不出的題目（{hiddenIds.length} 題）</h4>
                <button className="secondary small" onClick={() => setPlan({ ids: [...shownIds, ...hiddenIds] })}>
                  全部都出
                </button>
              </div>
              <ul className="bank-list">{hiddenIds.map((id, i) => row(id, i, true))}</ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
