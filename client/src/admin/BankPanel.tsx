import { useEffect, useState, type ReactNode } from "react";
import type { AdminView, QuestionPlan } from "../../../shared/types.ts";
import { sortByTopic, topicLabel } from "../../../shared/quizTopics.ts";
import type { Act } from "./AdminApp.tsx";
import { MathText } from "../components/MathText.tsx";

/** 題庫列表上的一題（地質探勘、知識王共用） */
export interface BankItem {
  id: string;
  image?: string;
  title: string;
  sub: string;
  /** 題目後面的小標籤（測試題、排除的組） */
  tags?: string[];
}

/** 題目編輯器：測試題（流程照常，但不計分） */
export function PracticeField({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="field">
      <label className="check">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        測試題（不計分）
      </label>
      <span className="hint">流程照常（抽組、抽人、作答、揭曉），但分數不加進總分，也不算上台次數。遊戲中也可以改，總分會馬上重算。</span>
    </div>
  );
}

const imageUrl = (name: string) => `/images/${encodeURIComponent(name)}`;

/** 隨機產生題目 id（格式和伺服器一樣），新增題目時先決定好，存完才能把它加進出題順序 */
export const newQuestionId = (prefix: string) =>
  `${prefix}_${Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("")}`;

/** 知識王的主題分組：每題的主題、主題順序、調整順序 */
export interface BankTopics {
  of: (id: string) => string;
  order: string[];
  onReorder: (order: string[]) => void;
}

/** 題庫面板展開、收起的狀態；expanded 沒有值 = 還沒按過，用預設 */
interface FoldState {
  expanded?: boolean;
  /** 收起來的主題 */
  folded: string[];
}

const foldKey = (stage: string) => `admin-bank-fold:${stage}`;

function loadFold(stage: string): FoldState {
  try {
    const saved = JSON.parse(localStorage.getItem(foldKey(stage)) ?? "null");
    return {
      expanded: typeof saved?.expanded === "boolean" ? saved.expanded : undefined,
      folded: Array.isArray(saved?.folded) ? saved.folded : [],
    };
  } catch {
    // 不能用 localStorage 或內容壞掉就用預設
    return { folded: [] };
  }
}

/**
 * 題庫 + 出題設定合在一起：
 * - 大廳：勾選「出這題」= 本場會出；取消 = 隱藏（題目還在題庫，只是不出）；▲▼ 調整出題順序。
 * - 遊戲中、總結算：依本場出題順序列出，不能改出題設定，但可以編輯、刪除題目（出過的題目不能刪）。
 *
 * 伺服器的出題設定 plan.ids 空陣列代表「整個題庫依題庫順序」，
 * 這裡把它當成「全部都出」顯示；一旦隱藏或排序過，就改存完整的 id 清單。
 *
 * 有 topics（知識王）時，題目依主題分組顯示、出題，每組前面有主題標題列，可以調整主題順序；
 * 題目的 ▲▼ 只在同一主題內移動。
 */
export function BankPanel({
  view,
  act,
  stage,
  items,
  onAdd,
  onEdit,
  onDelete,
  topics,
}: {
  view: AdminView;
  act: Act;
  stage: "explore" | "quiz";
  items: BankItem[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  topics?: BankTopics;
}) {
  const quiz = stage === "quiz";
  const plan = quiz ? view.quizPlan : view.plan;
  const planCount = quiz ? view.quizPlanCount : view.planCount;
  const playlist = quiz ? view.quizList : view.playlist;
  const lobby = view.phase === "lobby";
  // 展開、收起的狀態存在這台裝置的瀏覽器：重新整理、編輯完題目回到列表、換階段都保留
  const [fold, setFold] = useState(() => loadFold(stage));
  const expanded = fold.expanded ?? (lobby || items.length === 0);
  function saveFold(next: FoldState) {
    setFold(next);
    try {
      localStorage.setItem(foldKey(stage), JSON.stringify(next));
    } catch { /* 存不了就只在這次有效 */ }
  }
  const toggleFold = (topic: string) =>
    saveFold({
      ...fold,
      folded: fold.folded.includes(topic) ? fold.folded.filter((t) => t !== topic) : [...fold.folded, topic],
    });

  const setPlan = (patch: Partial<QuestionPlan>) =>
    act(quiz ? "setQuizPlan" : "setPlan", { plan: { ...plan, ...patch } });

  const byId = new Map(items.map((q) => [q.id, q]));
  // 和伺服器一致：勾選的題目全都不在題庫裡時，當成沒設定過（整個題庫都出）
  const custom = plan.ids.some((id) => byId.has(id));
  const planIds = custom ? plan.ids.filter((id) => byId.has(id)) : items.map((q) => q.id);
  // 知識王：依主題分組（和伺服器排出題順序的規則一樣）
  const shownIds = topics ? sortByTopic(planIds, topics.of, topics.order) : planIds;
  // 有任何一題填了主題才分組顯示
  const grouped = !!topics && items.some((q) => topics.of(q.id) !== "");
  // 「不出的題目」只在大廳另外列；遊戲中它們已經排在本場清單後面
  const hiddenIds = lobby && custom ? items.filter((q) => !plan.ids.includes(q.id)).map((q) => q.id) : [];

  function move(id: string, delta: -1 | 1) {
    const ids = [...shownIds];
    const i = ids.indexOf(id);
    const j = i + delta;
    if (j < 0 || j >= ids.length) return;
    if (topics && topics.of(ids[i]) !== topics.of(ids[j])) return;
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

  /** 這題在本主題的頭尾：▲▼ 不能跨主題 */
  const sameTopic = (a: string | undefined, b: string | undefined) =>
    !!a && !!b && (!topics || topics.of(a) === topics.of(b));

  function moveTopic(topic: string, delta: -1 | 1) {
    if (!topics) return;
    const order = [...topics.order];
    const i = order.indexOf(topic);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    topics.onReorder(order);
  }

  /** 主題標題列：放在每個主題的第一題前面 */
  function topicHead(topic: string, ids: string[]): ReactNode {
    if (!topics) return null;
    const i = topics.order.indexOf(topic);
    const n = ids.filter((id) => topics.of(id) === topic).length;
    const isFolded = fold.folded.includes(topic);
    return (
      <li key={`topic-${topic}`} className="bank-topic">
        <button
          type="button"
          className="bank-topic-toggle"
          aria-expanded={!isFolded}
          onClick={() => toggleFold(topic)}
        >
          <span aria-hidden="true">{isFolded ? "▸" : "▾"}</span>
          <strong>{topicLabel(topic)}</strong>
        </button>
        <span className="hint">{n} 題</span>
        {lobby && (
          <div className="bank-actions">
            <button className="secondary small" aria-label="主題往前移" disabled={i <= 0} onClick={() => moveTopic(topic, -1)}>
              ▲
            </button>
            <button
              className="secondary small"
              aria-label="主題往後移"
              disabled={i < 0 || i === topics.order.length - 1}
              onClick={() => moveTopic(topic, 1)}
            >
              ▼
            </button>
          </div>
        )}
      </li>
    );
  }

  /** 列出題目；分組時在主題改變的地方插入主題標題列 */
  function rows(ids: string[], hidden: boolean): ReactNode[] {
    const out: ReactNode[] = [];
    ids.forEach((id, i) => {
      if (grouped && !hidden && (i === 0 || topics!.of(ids[i - 1]) !== topics!.of(id))) {
        out.push(topicHead(topics!.of(id), ids));
      }
      // 收起來的主題只留標題列
      if (grouped && !hidden && fold.folded.includes(topics!.of(id))) return;
      out.push(row(id, i, hidden));
    });
    return out;
  }

  function row(id: string, i: number, hidden: boolean): ReactNode {
    const q = byId.get(id)!;
    const order = lobby ? (hidden ? null : i + 1) : playlist.indexOf(id) + 1 || null;
    const inList = !lobby && playlist.includes(id);
    const lastShown = !hidden && shownIds.length === 1;
    return (
      <li key={id} className={`${hidden || (!lobby && !order) ? "dim" : ""} ${q.image ? "" : "no-img"}`}>
        <span className="order">{order ? `${order}.` : "—"}</span>
        {q.image && <img src={imageUrl(q.image)} alt="" loading="lazy" />}
        <div className="bank-info">
          <strong>
            <MathText text={q.title} />
          </strong>
          {q.tags && q.tags.length > 0 && (
            <span className="bank-tags">
              {q.tags.map((t) => (
                <span key={t} className="tag">
                  {t}
                </span>
              ))}
            </span>
          )}
          <span className="hint">
            <MathText text={q.sub} />
            {inList && "，本場使用中"}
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
              <button
                className="secondary small"
                aria-label="往前移"
                disabled={!sameTopic(shownIds[i - 1], id)}
                onClick={() => move(id, -1)}
              >
                ▲
              </button>
              <button
                className="secondary small"
                aria-label="往後移"
                disabled={!sameTopic(shownIds[i + 1], id)}
                onClick={() => move(id, 1)}
              >
                ▼
              </button>
            </>
          )}
          <button className="secondary small" onClick={() => onEdit(id)}>
            編輯
          </button>
          <button className="danger small" onClick={() => onDelete(id)}>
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
          <button className="secondary small" onClick={() => saveFold({ ...fold, expanded: !expanded })}>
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
            {grouped
              ? `依主題順序出題，同一主題的題目連在一起${plan.shuffle ? "，主題內隨機排順序" : ""}${plan.count ? `，只出前 ${plan.count} 題` : ""}。`
              : plan.shuffle
                ? `開始時從要出的 ${shownIds.length} 題隨機${plan.count ? `抽 ${plan.count} 題` : "排順序"}。`
                : `依下面的順序出題${plan.count ? `，只出前 ${plan.count} 題` : ""}。`}
            取消「出這題」= 隱藏，題目還留在題庫裡。
          </p>
        </>
      )}

      {expanded && (
        <>
          <ul className="bank-list">
            {rows(listIds, false)}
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
              <ul className="bank-list">{rows(hiddenIds, true)}</ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
