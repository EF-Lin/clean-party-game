import type { AdminView, QuestionPlan } from "../../../shared/types.ts";
import type { Act } from "./AdminApp.tsx";

/** 本場出題設定（只在大廳顯示）。stage：地質探勘或地質知識王 */
export function PlanPanel({ view, act, stage = "explore" }: { view: AdminView; act: Act; stage?: "explore" | "quiz" }) {
  const quiz = stage === "quiz";
  const plan = quiz ? view.quizPlan : view.plan;
  const bank = quiz
    ? view.quizBank.map((q) => ({ id: q.id, label: q.text }))
    : view.bank.map((q) => ({ id: q.id, label: `${q.answerName}（${q.floor}）` }));
  const planCount = quiz ? view.quizPlanCount : view.planCount;
  const setPlan = (patch: Partial<QuestionPlan>) =>
    act(quiz ? "setQuizPlan" : "setPlan", { plan: { ...plan, ...patch } });

  const checked = plan.ids.map((id) => bank.find((q) => q.id === id)).filter((q) => q !== undefined);
  const unchecked = bank.filter((q) => !plan.ids.includes(q.id));

  function move(id: string, delta: -1 | 1) {
    const ids = [...plan.ids];
    const i = ids.indexOf(id);
    const j = i + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setPlan({ ids });
  }

  return (
    <section className="panel">
      <h3>
        {quiz ? "地質知識王" : "地質探勘"}出題（將出 {planCount} 題）
      </h3>
      <p className="hint">
        {plan.ids.length === 0
          ? "目前沒有勾選 = 使用整個題庫（依題庫順序）。"
          : `已勾選 ${plan.ids.length} 題，依下面的順序出題。`}
      </p>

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
            value={plan.count ?? ""}
            onChange={(e) => setPlan({ count: e.target.value === "" ? null : Number(e.target.value) })}
          />
          題
        </label>
      </div>
      {plan.shuffle && plan.count && (
        <p className="hint">開始時會從{plan.ids.length ? "勾選的題目" : "整個題庫"}隨機抽 {plan.count} 題。</p>
      )}

      <div className="row" style={{ justifyContent: "flex-start" }}>
        <button className="secondary small" onClick={() => setPlan({ ids: bank.map((q) => q.id) })}>
          全部勾選
        </button>
        <button className="secondary small" onClick={() => setPlan({ ids: [] })}>
          全部取消
        </button>
      </div>

      <ul className="plan-list">
        {checked.map((q, i) => (
          <li key={q.id}>
            <input type="checkbox" checked onChange={() => setPlan({ ids: plan.ids.filter((x) => x !== q.id) })} />
            <span className="order">{i + 1}.</span>
            <span className="name">{q.label}</span>
            {!plan.shuffle && (
              <>
                <button className="secondary small" aria-label="往前移" disabled={i === 0} onClick={() => move(q.id, -1)}>
                  ▲
                </button>
                <button
                  className="secondary small"
                  aria-label="往後移"
                  disabled={i === checked.length - 1}
                  onClick={() => move(q.id, 1)}
                >
                  ▼
                </button>
              </>
            )}
          </li>
        ))}
        {unchecked.map((q) => (
          <li key={q.id} className="dim">
            <input type="checkbox" checked={false} onChange={() => setPlan({ ids: [...plan.ids, q.id] })} />
            <span className="order" />
            <span className="name">{q.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
