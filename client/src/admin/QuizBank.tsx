import { useEffect, useRef, useState } from "react";
import { GROUPS, TIMING, type GroupId } from "../../../shared/config.ts";
import type { AdminView, QuizPick, QuizQuestion } from "../../../shared/types.ts";
import { TOPIC_MAX_LENGTH, topicOrder } from "../../../shared/quizTopics.ts";
import type { Act } from "./AdminApp.tsx";
import { useConfirm } from "./ConfirmDialog.tsx";
import { BankPanel, PracticeField, newQuestionId } from "./BankPanel.tsx";
import { shrinkImage } from "./QuestionBank.tsx";
import { isDirty, useUnsavedGuard } from "./useUnsaved.tsx";
import { MathText, hasMath } from "../components/MathText.tsx";

/** 有數學式（$...$）時，在輸入框下面即時顯示排版結果，打錯的地方會是紅字 */
function MathPreview({ text }: { text?: string }) {
  if (!text || !hasMath(text)) return null;
  return (
    <span className="math-preview" aria-label="數學式預覽">
      <MathText text={text} />
    </span>
  );
}

const imageUrl = (name: string) => `/images/${encodeURIComponent(name)}`;

/** 酒精知識王題庫：列表、出題順序、隱藏，加上新增 / 修改 / 刪除 */
export function QuizBank({ view, act, password }: { view: AdminView; act: Act; password: string }) {
  const [editing, setEditing] = useState<Partial<QuizQuestion> | null>(null);
  const confirm = useConfirm();
  const order = topicOrder(view.quizBank, view.quizTopics);
  const named = order.filter((t) => t !== "");

  if (editing) {
    return (
      <QuizEditor
        initial={editing}
        topics={named}
        pick={view.quizPick}
        password={password}
        onCancel={() => setEditing(null)}
        onSave={async (q) => {
          const isNew = !q.id;
          const id = q.id ?? newQuestionId("k");
          if (!(await act("saveQuiz", { question: { ...q, id } }))) return;
          setEditing(null);
          // 已經自訂過出題清單時，新題目要加到最後，不然會變成「不出」
          if (isNew && view.phase === "lobby" && view.quizPlan.ids.some((x) => view.quizBank.some((b) => b.id === x))) {
            act("setQuizPlan", { plan: { ...view.quizPlan, ids: [...view.quizPlan.ids, id] } });
          }
        }}
      />
    );
  }

  return (
    <BankPanel
      view={view}
      act={act}
      stage="quiz"
      items={view.quizBank.map((q) => ({
        id: q.id,
        image: q.image,
        title: q.text,
        sub: `答案：${q.answer}（${q.timeLimit ?? TIMING.defaultTimeLimit} 秒）`,
        tags: [
          ...(q.practice ? ["測試題"] : []),
          ...(q.exclude?.length ? [`不抽 ${groupNames(q.exclude)}`] : []),
        ],
      }))}
      topics={{
        of: (id) => view.quizBank.find((q) => q.id === id)?.topic ?? "",
        order,
        onReorder: (topics) => act("setQuizTopics", { topics }),
      }}
      onAdd={() => setEditing({})}
      onEdit={(id) => setEditing(view.quizBank.find((q) => q.id === id) ?? null)}
      onDelete={async (id) => {
        const q = view.quizBank.find((x) => x.id === id);
        if (!q) return;
        const ok = await confirm({
          title: "刪除這題？",
          body: <p>「{q.text}」會被刪除，不能復原。{view.phase === "lobby" ? "只是這場不想出的話，取消勾選「出這題」就好。" : "只是這場不想出的話，在時間軸上隱藏或移除就好。"}</p>,
          ok: "刪除",
          danger: true,
        });
        if (ok) act("deleteQuiz", { id });
      }}
    />
  );
}

const groupNames = (ids: readonly GroupId[]) =>
  GROUPS.filter((g) => ids.includes(g.id))
    .map((g) => g.name)
    .join("、");

/** 新增 / 修改一題知識王題目 */
function QuizEditor({
  initial,
  topics,
  pick,
  password,
  onSave,
  onCancel,
}: {
  initial: Partial<QuizQuestion>;
  /** 題庫裡已有的主題，輸入時可以直接選 */
  topics: string[];
  /** 目前的抽組設定：算這題排除後還能抽幾組 */
  pick: QuizPick;
  password: string;
  onSave: (q: Partial<QuizQuestion>) => Promise<void>;
  onCancel: () => void;
}) {
  const [start] = useState<Partial<QuizQuestion>>(() => ({ timeLimit: TIMING.defaultTimeLimit, ...initial }));
  const [q, setQ] = useState<Partial<QuizQuestion>>(start);
  const [tried, setTried] = useState(false);
  const cancel = useUnsavedGuard(isDirty(q, start), onCancel);
  // 和伺服器的檢查一致，先在這裡列出還缺什麼
  const missing = [
    !q.text?.trim() && "題目",
    !q.answer?.trim() && "答案",
    q.timeLimit !== undefined && (q.timeLimit < 5 || q.timeLimit > 300) && "倒數秒數（5～300）",
  ].filter((x): x is string => !!x);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);
  // 用大括號包起來：新版瀏覽器的 scrollIntoView 會回傳 Promise，直接回傳會被 React 當成清除函式而當掉
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "start" });
  }, []);

  const exclude = q.exclude ?? [];
  // 和伺服器抽組一致：抽組設定的組扣掉排除的組；扣完沒有組時改從所有沒排除的組抽
  const fromPick = pick.groups.filter((g) => !exclude.includes(g));
  const eligible = fromPick.length > 0 ? fromPick : GROUPS.map((g) => g.id).filter((g) => !exclude.includes(g));

  async function upload(file: File, field: "image" | "explanationImage") {
    setUploading(true);
    setError(null);
    try {
      const blob = await shrinkImage(file);
      const res = await fetch("/api/admin/images", {
        method: "POST",
        headers: { "Content-Type": blob.type, "x-admin-password": password },
        body: blob,
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);
      setQ((old) => ({ ...old, [field]: data.image }));
    } catch (err) {
      setError(`上傳失敗：${(err as Error).message}`);
    }
    setUploading(false);
  }

  return (
    <section className="panel editor" ref={ref}>
      <h3>{initial.id ? "編輯知識王題目" : "新增知識王題目"}</h3>

      <label className={`field ${tried && !q.text?.trim() ? "invalid" : ""}`}>
        <span>1. 題目</span>
        <textarea
          value={q.text ?? ""}
          maxLength={300}
          rows={3}
          placeholder="例如：台灣最高的山是哪一座？數學式用 $ 包起來，例如 $\int_0^1 x^2\,dx$"
          onChange={(e) => setQ({ ...q, text: e.target.value })}
        />
        <MathPreview text={q.text} />
      </label>

      <label className="field">
        <span>2. 圖片（選填）</span>
        {q.image && <img className="editor-photo" src={imageUrl(q.image)} alt="題目圖片" />}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={uploading}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f, "image");
            e.target.value = "";
          }}
        />
        {uploading && <span className="hint">上傳中…</span>}
        {q.image && (
          <button className="secondary small" onClick={() => setQ({ ...q, image: undefined })}>
            不用圖片
          </button>
        )}
      </label>

      <label className={`field ${tried && !q.answer?.trim() ? "invalid" : ""}`}>
        <span>3. 答案（揭曉時顯示）</span>
        <input
          value={q.answer ?? ""}
          maxLength={120}
          placeholder="例如：玉山"
          onChange={(e) => setQ({ ...q, answer: e.target.value })}
        />
        <MathPreview text={q.answer} />
      </label>

      <label className="field">
        <span>4. 倒數秒數</span>
        <input
          type="number"
          min={5}
          max={300}
          value={q.timeLimit ?? ""}
          onChange={(e) => setQ({ ...q, timeLimit: e.target.value === "" ? undefined : Number(e.target.value) })}
        />
      </label>

      <div className="field">
        <label htmlFor="quiz-topic">5. 主題（選填）</label>
        <input
          id="quiz-topic"
          value={q.topic ?? ""}
          maxLength={TOPIC_MAX_LENGTH}
          placeholder="例如：啤酒；同一主題的題目會連在一起出"
          onChange={(e) => setQ({ ...q, topic: e.target.value })}
        />
        {topics.length > 0 ? (
          <div className="row topic-picks" role="group" aria-label="選擇已有的主題">
            <span className="hint">已有：</span>
            {topics.map((t) => (
              <button
                key={t}
                type="button"
                className={`small ${q.topic?.trim() === t ? "" : "secondary"}`}
                aria-pressed={q.topic?.trim() === t}
                onClick={() => setQ({ ...q, topic: t })}
              >
                {t}
              </button>
            ))}
            {q.topic?.trim() && (
              <button type="button" className="secondary small" onClick={() => setQ({ ...q, topic: "" })}>
                不分類
              </button>
            )}
          </div>
        ) : (
          <span className="hint">還沒有主題；不填的題目歸在「未分類」</span>
        )}
      </div>

      <label className="field">
        <span>6. 解說（選填，揭曉時顯示）</span>
        <textarea
          value={q.explanation ?? ""}
          maxLength={300}
          rows={2}
          onChange={(e) => setQ({ ...q, explanation: e.target.value })}
        />
        <MathPreview text={q.explanation} />
      </label>

      <label className="field">
        <span>7. 解說圖片（選填，揭曉時取代題目圖片）</span>
        {q.explanationImage && <img className="editor-photo" src={imageUrl(q.explanationImage)} alt="解說圖片" />}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={uploading}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f, "explanationImage");
            e.target.value = "";
          }}
        />
        {q.explanationImage && (
          <button className="secondary small" onClick={() => setQ({ ...q, explanationImage: undefined })}>
            不用解說圖片
          </button>
        )}
      </label>

      <fieldset className="field">
        <legend>8. 這題不抽的組（選填）</legend>
        <div className="row start">
          {GROUPS.map((g) => (
            <label key={g.id} className="check">
              <input
                type="checkbox"
                checked={exclude.includes(g.id)}
                disabled={!exclude.includes(g.id) && exclude.length >= GROUPS.length - 1}
                onChange={(e) =>
                  setQ({
                    ...q,
                    exclude: e.target.checked ? [...exclude, g.id] : exclude.filter((x) => x !== g.id),
                  })
                }
              />
              <span style={{ color: g.color }}>{g.name}</span>
            </label>
          ))}
        </div>
        <span className="hint">
          {exclude.length === 0
            ? "不勾 = 依抽組設定抽。"
            : `從 ${groupNames(eligible)} 裡抽，上台次數少的組優先。`}
          {eligible.length < pick.count && ` 抽組設定是每題 ${pick.count} 組，這題最多只能抽 ${eligible.length} 組。`}
        </span>
      </fieldset>

      <PracticeField checked={!!q.practice} onChange={(practice) => setQ({ ...q, practice })} />

      {error && <p className="error">{error}</p>}
      {tried && missing.length > 0 && <p className="error">還沒填：{missing.join("、")}</p>}
      <div className="row">
        <button className="secondary" onClick={cancel} disabled={saving}>
          取消
        </button>
        <button
          disabled={saving || uploading}
          onClick={async () => {
            setTried(true);
            if (missing.length > 0) return;
            setSaving(true);
            await onSave(q);
            setSaving(false);
          }}
        >
          {saving ? "儲存中…" : "儲存"}
        </button>
      </div>
    </section>
  );
}
