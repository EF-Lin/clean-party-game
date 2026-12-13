import { useEffect, useRef, useState } from "react";
import { TIMING } from "../../../shared/config.ts";
import type { AdminView, QuizQuestion } from "../../../shared/types.ts";
import type { Act } from "./AdminApp.tsx";
import { useConfirm } from "./ConfirmDialog.tsx";
import { shrinkImage } from "./QuestionBank.tsx";

const imageUrl = (name: string) => `/images/${encodeURIComponent(name)}`;

/** 地質知識王題庫：列表 + 新增 / 修改 / 刪除 */
export function QuizBank({ view, act, password }: { view: AdminView; act: Act; password: string }) {
  const [editing, setEditing] = useState<Partial<QuizQuestion> | null>(null);
  const [expanded, setExpanded] = useState(view.quizBank.length === 0);
  const confirm = useConfirm();
  const inGame = view.phase !== "lobby" && view.phase !== "final";

  if (editing) {
    return (
      <QuizEditor
        initial={editing}
        password={password}
        onCancel={() => setEditing(null)}
        onSave={async (q) => {
          if (await act("saveQuiz", { question: q })) setEditing(null);
        }}
      />
    );
  }

  return (
    <section className="panel">
      <div className="row spread">
        <h3>知識王題庫（{view.quizBank.length} 題）</h3>
        <div className="row">
          <button className="secondary small" onClick={() => setExpanded(!expanded)}>
            {expanded ? "收起" : "展開"}
          </button>
          <button className="small" onClick={() => setEditing({})}>
            ＋ 新增題目
          </button>
        </div>
      </div>
      {expanded && (
        <ul className="bank-list">
          {view.quizBank.map((q) => {
            const locked = inGame && view.quizList.includes(q.id);
            return (
              <li key={q.id}>
                {q.image ? <img src={imageUrl(q.image)} alt="" loading="lazy" /> : <span />}
                <div className="bank-info">
                  <strong>{q.text}</strong>
                  <span className="hint">
                    答案：{q.answer}（{q.timeLimit ?? TIMING.defaultTimeLimit} 秒）{locked && "，本場使用中"}
                  </span>
                </div>
                <div className="bank-actions">
                  <button className="secondary small" disabled={locked} onClick={() => setEditing(q)}>
                    編輯
                  </button>
                  <button
                    className="danger small"
                    disabled={locked}
                    onClick={async () => {
                      const ok = await confirm({
                        title: "刪除這題？",
                        body: <p>「{q.text}」會被刪除，不能復原。</p>,
                        ok: "刪除",
                        danger: true,
                      });
                      if (ok) act("deleteQuiz", { id: q.id });
                    }}
                  >
                    刪除
                  </button>
                </div>
              </li>
            );
          })}
          {view.quizBank.length === 0 && <li className="hint">題庫是空的，按「＋ 新增題目」開始出題</li>}
        </ul>
      )}
    </section>
  );
}

/** 新增 / 修改一題知識王題目 */
function QuizEditor({
  initial,
  password,
  onSave,
  onCancel,
}: {
  initial: Partial<QuizQuestion>;
  password: string;
  onSave: (q: Partial<QuizQuestion>) => Promise<void>;
  onCancel: () => void;
}) {
  const [q, setQ] = useState<Partial<QuizQuestion>>({ timeLimit: TIMING.defaultTimeLimit, ...initial });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => ref.current?.scrollIntoView({ block: "start" }), []);

  async function upload(file: File) {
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
      setQ((old) => ({ ...old, image: data.image }));
    } catch (err) {
      setError(`上傳失敗：${(err as Error).message}`);
    }
    setUploading(false);
  }

  return (
    <section className="panel editor" ref={ref}>
      <h3>{initial.id ? "編輯知識王題目" : "新增知識王題目"}</h3>

      <label className="field">
        <span>1. 題目</span>
        <textarea
          value={q.text ?? ""}
          maxLength={300}
          rows={3}
          placeholder="例如：台灣最高的山是哪一座？"
          onChange={(e) => setQ({ ...q, text: e.target.value })}
        />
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
            if (f) upload(f);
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

      <label className="field">
        <span>3. 答案（揭曉時顯示）</span>
        <input
          value={q.answer ?? ""}
          maxLength={120}
          placeholder="例如：玉山"
          onChange={(e) => setQ({ ...q, answer: e.target.value })}
        />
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

      <label className="field">
        <span>5. 解說（選填，揭曉時顯示）</span>
        <textarea
          value={q.explanation ?? ""}
          maxLength={300}
          rows={2}
          onChange={(e) => setQ({ ...q, explanation: e.target.value })}
        />
      </label>

      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="secondary" onClick={onCancel} disabled={saving}>
          取消
        </button>
        <button
          disabled={saving || uploading}
          onClick={async () => {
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
