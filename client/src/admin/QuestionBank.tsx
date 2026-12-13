import { useEffect, useRef, useState } from "react";
import { FLOORS, TIMING, type Floor } from "../../../shared/config.ts";
import type { AdminView, Question } from "../../../shared/types.ts";
import { FloorMap } from "../components/FloorMap.tsx";
import type { Act } from "./AdminApp.tsx";
import { useConfirm } from "./ConfirmDialog.tsx";
import { isDirty, useUnsavedGuard } from "./useUnsaved.tsx";

const imageUrl = (name: string) => `/images/${encodeURIComponent(name)}`;

/** 題庫：列表 + 新增 / 修改 / 刪除 */
export function QuestionBank({ view, act, password }: { view: AdminView; act: Act; password: string }) {
  const [editing, setEditing] = useState<Partial<Question> | null>(null);
  const [expanded, setExpanded] = useState(view.bank.length === 0);
  const confirm = useConfirm();
  const inGame = view.phase !== "lobby" && view.phase !== "final";

  if (editing) {
    return (
      <QuestionEditor
        initial={editing}
        password={password}
        onCancel={() => setEditing(null)}
        onSave={async (q) => {
          if (await act("saveQuestion", { question: q })) setEditing(null);
        }}
      />
    );
  }

  return (
    <section className="panel">
      <div className="row spread">
        <h3>題庫（{view.bank.length} 題）</h3>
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
          {view.bank.map((q) => {
            const locked = inGame && view.playlist.includes(q.id);
            return (
              <li key={q.id}>
                <img src={imageUrl(q.image)} alt="" loading="lazy" />
                <div className="bank-info">
                  <strong>{q.answerName}</strong>
                  <span className="hint">
                    {q.floor} · {q.timeLimit ?? TIMING.defaultTimeLimit} 秒{locked && " · 本場使用中"}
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
                        title: `刪除「${q.answerName}」？`,
                        body: <p>題目和照片會一起刪除，不能復原。</p>,
                        ok: "刪除",
                        danger: true,
                      });
                      if (ok) act("deleteQuestion", { id: q.id });
                    }}
                  >
                    刪除
                  </button>
                </div>
              </li>
            );
          })}
          {view.bank.length === 0 && <li className="hint">題庫是空的，按「＋ 新增題目」開始出題</li>}
        </ul>
      )}
    </section>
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
            if (f) upload(f);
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
