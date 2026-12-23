import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { FLOORS, TIMING } from "../shared/config.ts";
import type { Question } from "../shared/types.ts";
import { DATA_DIR } from "./paths.ts";

const QUESTIONS_FILE = path.join(DATA_DIR, "questions.json");
export const IMAGES_DIR = path.join(DATA_DIR, "images");

/** 檢查並整理一題的資料；格式不對回傳錯誤訊息 */
export function normalizeQuestion(raw: unknown): Question | string {
  if (!raw || typeof raw !== "object") return "題目格式錯誤";
  const q = raw as Record<string, unknown>;
  if (typeof q.image !== "string" || !q.image) return "請上傳照片";
  if (q.image.includes("/") || q.image.includes("\\") || q.image.includes("..")) return "照片檔名錯誤";
  if (!(FLOORS as readonly unknown[]).includes(q.floor)) return "請選擇樓層";
  if (typeof q.x !== "number" || typeof q.y !== "number" || q.x < 0 || q.x > 1 || q.y < 0 || q.y > 1) {
    return "請在地圖上點出正確位置";
  }
  const answerName = typeof q.answerName === "string" ? q.answerName.trim() : "";
  if (!answerName) return "請填寫正解名稱";
  const timeLimit = typeof q.timeLimit === "number" ? Math.round(q.timeLimit) : TIMING.defaultTimeLimit;
  if (timeLimit < 5 || timeLimit > 300) return "倒數秒數要在 5～300 秒之間";
  const note = typeof q.note === "string" ? q.note.trim() : "";
  const explanationImage = typeof q.explanationImage === "string" ? q.explanationImage : "";
  if (/[/\\]|\.\./.test(explanationImage)) return "解說圖片檔名錯誤";
  return {
    id: typeof q.id === "string" && q.id ? q.id : newId("q"),
    image: q.image,
    floor: q.floor as Question["floor"],
    x: q.x,
    y: q.y,
    answerName: answerName.slice(0, 60),
    timeLimit,
    ...(note ? { note: note.slice(0, 300) } : {}),
    ...(explanationImage ? { explanationImage } : {}),
    ...(q.practice === true ? { practice: true } : {}),
  };
}

export function newId(prefix: string) {
  return `${prefix}_${crypto.randomBytes(4).toString("hex")}`;
}

/** 讀取題庫 data/questions.json */
export function loadQuestions(): Question[] {
  if (!fs.existsSync(QUESTIONS_FILE)) {
    console.warn(`[題庫] 找不到 ${QUESTIONS_FILE}，題庫為空`);
    return [];
  }
  try {
    const raw = JSON.parse(fs.readFileSync(QUESTIONS_FILE, "utf-8"));
    if (!Array.isArray(raw)) throw new Error("題庫必須是陣列");
    const list: Question[] = [];
    for (const item of raw) {
      const q = normalizeQuestion(item);
      if (typeof q === "string") console.warn(`[題庫] 略過格式錯誤的題目（${q}）：`, item);
      else list.push(q);
    }
    console.log(`[題庫] 讀入 ${list.length} 題`);
    return list;
  } catch (err) {
    console.error("[題庫] 讀取失敗：", err);
    return [];
  }
}

/** 寫回題庫（先寫暫存檔再改名，避免寫到一半壞檔） */
export function saveQuestions(list: Question[]) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = QUESTIONS_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
  fs.renameSync(tmp, QUESTIONS_FILE);
}

const IMAGE_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** 存一張上傳的照片，回傳檔名。檔名由伺服器產生，不使用使用者給的名字 */
export function saveImage(data: Buffer, mime: string): string {
  const ext = IMAGE_EXT[mime];
  if (!ext) throw new Error("只接受 JPG、PNG、WebP 照片");
  fs.mkdirSync(IMAGES_DIR, { recursive: true });
  const name = `${newId("img")}.${ext}`;
  fs.writeFileSync(path.join(IMAGES_DIR, name), data);
  return name;
}

/** 刪除照片檔（沒有其他題目用到時） */
export function deleteImage(name: string) {
  const file = path.join(IMAGES_DIR, path.basename(name));
  if (fs.existsSync(file)) fs.unlinkSync(file);
}
