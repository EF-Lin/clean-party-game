import { useEffect, useRef, useState } from "react";
import { FLOORS, TIMING, type Floor } from "../../../shared/config.ts";
import type { AdminView, Question } from "../../../shared/types.ts";
import { FloorMap } from "../components/FloorMap.tsx";
import type { Act } from "./AdminApp.tsx";
import { useConfirm } from "./ConfirmDialog.tsx";
import { BankPanel, PracticeField, newQuestionId } from "./BankPanel.tsx";
import { isDirty, useUnsavedGuard } from "./useUnsaved.tsx";

const imageUrl = (name: string) => `/images/${encodeURIComponent(name)}`;

/** 地質探勘題庫：列表、出題順序、隱藏，加上新增 / 修改 / 刪除 */
export function QuestionBank({ view, act, password }: { view: AdminView; act: Act; password: string }) {
  const [editing, setEditing] = useState<Partial<Question> | null>(null);
  const confirm = useConfirm();

  if (editing) {
    return (
      <QuestionEditor
        initial={editing}
        password={password}
        onCancel={() => setEditing(null)}
        onSave={async (q) => {
          const isNew = !q.id;
          const id = q.id ?? newQuestionId("q");
          if (!(await act("saveQuestion", { question: { ...q, id } }))) return;
          setEditing(null);
          // 已經自訂過出題清單時，新題目要加到最後，不然會變成「不出」
          if (isNew && view.phase === "lobby" && view.plan.ids.some((x) => view.bank.some((b) => b.id === x))) {
            act("setPlan", { plan: { ...view.plan, ids: [...view.plan.ids, id] } });
          }
        }}
      />
    );
  }

  return (
    <BankPanel
      view={view}
      act={act}
      stage="explore"
      items={view.bank.map((q) => ({
        id: q.id,
        image: q.image,
        title: q.answerName,
        sub: `${q.floor} · ${q.timeLimit ?? TIMING.defaultTimeLimit} 秒`,
        tags: q.practice ? ["測試題"] : [],
      }))}
      onAdd={() => setEditing({})}
      onEdit={(id) => setEditing(view.bank.find((q) => q.id === id) ?? null)}
      onDelete={async (id) => {
        const q = view.bank.find((x) => x.id === id);
        if (!q) return;
        const ok = await confirm({
          title: `刪除「${q.answerName}」？`,
          body: <p>題目和照片會一起刪除，不能復原。{view.phase === "lobby" ? "只是這場不想出的話，取消勾選「出這題」就好。" : "只是這場不想出的話，在時間軸上隱藏或移除就好。"}</p>,
          ok: "刪除",
          danger: true,
        });
        if (ok) act("deleteQuestion", { id });
      }}
    />
  );
}

/** 新增 / 修改一題 */
function QuestionEditor({
  initial,
  password,
  onSave,
  onCancel,
}: {
  initial: Partial<Question>;
  password: string;
  onSave: (q: Partial<Question>) => Promise<void>;
  onCancel: () => void;
}) {
  const [start] = useState<Partial<Question>>(() => ({ timeLimit: TIMING.defaultTimeLimit, ...initial }));
  const [q, setQ] = useState<Partial<Question>>(start);
  const [tried, setTried] = useState(false);
  const cancel = useUnsavedGuard(isDirty(q, start), onCancel);
  const [floor, setFloor] = useState<Floor>(initial.floor ?? "1F");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);
  // 打開編輯器時捲到它的位置（題庫在頁面最下面）
  // 用大括號包起來：新版瀏覽器的 scrollIntoView 會回傳 Promise，直接回傳會被 React 當成清除函式而當掉
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "start" });
  }, []);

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

  const hasPoint = q.floor !== undefined && q.x !== undefined && q.y !== undefined;
  // 和伺服器的檢查一致，先在這裡列出還缺什麼，不用按了儲存才看到錯誤
  const missing = [
    !q.image && "照片",
    !hasPoint && "地圖上的位置",
    !q.answerName?.trim() && "正解名稱",
    q.timeLimit !== undefined && (q.timeLimit < 5 || q.timeLimit > 300) && "倒數秒數（5～300）",
  ].filter((x): x is string => !!x);

  return (
    <section className="panel editor" ref={ref}>
      <h3>{initial.id ? "編輯題目" : "新增題目"}</h3>

      <label className={`field ${tried && !q.image ? "invalid" : ""}`}>
        <span>1. 題目照片</span>
        {q.image && <img className="editor-photo" src={imageUrl(q.image)} alt="題目照片" />}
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
      </label>

      <div className={`field ${tried && !hasPoint ? "invalid" : ""}`}>
        <span>2. 在地圖上點出拍攝地點{hasPoint && `（目前：${q.floor}）`}</span>
        <div className="tabs floors">
          {FLOORS.map((f) => (
            <button key={f} className={floor === f ? "active" : ""} onClick={() => setFloor(f)}>
              {f}
              {q.floor === f && "（正解）"}
            </button>
          ))}
        </div>
        <FloorMap
          floor={floor}
          zoomable
          markers={hasPoint && q.floor === floor ? [{ x: q.x!, y: q.y!, color: "#ffd34e", kind: "star" }] : []}
          onPick={(x, y) => setQ((old) => ({ ...old, floor, x, y }))}
        />
      </div>

      <label className={`field ${tried && !q.answerName?.trim() ? "invalid" : ""}`}>
        <span>3. 正解名稱（揭曉時顯示）</span>
        <input
          value={q.answerName ?? ""}
          placeholder="例如：213 會議室"
          maxLength={60}
          onChange={(e) => setQ({ ...q, answerName: e.target.value })}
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
        <span>5. 備註（選填，揭曉時顯示的小故事）</span>
        <textarea
          value={q.note ?? ""}
          maxLength={300}
          rows={2}
          onChange={(e) => setQ({ ...q, note: e.target.value })}
        />
      </label>

      <label className="field">
        <span>6. 解說圖片（選填，揭曉後按「顯示解說圖片」放大到投影）</span>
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

/**
 * 把手機拍的大照片縮到最長邊 1920px 的 JPEG，上傳比較快、投影也夠清楚。
 * 瀏覽器不支援時就原檔上傳。
 */
export async function shrinkImage(file: File): Promise<Blob> {
  const MAX = 1920;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file;
  }
}
