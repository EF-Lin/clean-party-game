import fs from "node:fs";
import path from "node:path";
import { GROUPS, TIMING } from "../shared/config.ts";
import { TOPIC_MAX_LENGTH } from "../shared/quizTopics.ts";
import type { QuizQuestion } from "../shared/types.ts";
import { DATA_DIR } from "./paths.ts";
import { newId } from "./questions.ts";

/** 地質知識王題庫（含答案，不 commit） */
const QUIZ_FILE = path.join(DATA_DIR, "quiz.json");

/** 檢查並整理一題知識王題目；格式不對回傳錯誤訊息 */
export function normalizeQuiz(raw: unknown): QuizQuestion | string {
  if (!raw || typeof raw !== "object") return "題目格式錯誤";
  const q = raw as Record<string, unknown>;
  const text = typeof q.text === "string" ? q.text.trim() : "";
  if (!text) return "請填寫題目";
  const answer = typeof q.answer === "string" ? q.answer.trim() : "";
  if (!answer) return "請填寫答案";
  const image = typeof q.image === "string" ? q.image : "";
  if (image && (image.includes("/") || image.includes("\\") || image.includes(".."))) return "照片檔名錯誤";
  const timeLimit = typeof q.timeLimit === "number" ? Math.round(q.timeLimit) : TIMING.defaultTimeLimit;
  if (timeLimit < 5 || timeLimit > 300) return "倒數秒數要在 5～300 秒之間";
  const explanation = typeof q.explanation === "string" ? q.explanation.trim() : "";
  const topic = typeof q.topic === "string" ? q.topic.trim().slice(0, TOPIC_MAX_LENGTH) : "";
  const explanationImage = typeof q.explanationImage === "string" ? q.explanationImage : "";
  if (explanationImage && (explanationImage.includes("/") || explanationImage.includes("\\") || explanationImage.includes(".."))) {
    return "解說圖片檔名錯誤";
  }
  const excluded = Array.isArray(q.exclude) ? q.exclude : [];
  const exclude = GROUPS.map((g) => g.id).filter((id) => excluded.includes(id));
  if (exclude.length >= GROUPS.length) return "至少要留一組可以抽";
  return {
    id: typeof q.id === "string" && q.id ? q.id : newId("k"),
    text: text.slice(0, 300),
    ...(image ? { image } : {}),
    answer: answer.slice(0, 120),
    ...(explanation ? { explanation: explanation.slice(0, 300) } : {}),
    timeLimit,
    ...(topic ? { topic } : {}),
    ...(explanationImage ? { explanationImage } : {}),
    ...(exclude.length ? { exclude } : {}),
    ...(q.practice === true ? { practice: true } : {}),
  };
}

/** 讀取知識王題庫 data/quiz.json */
export function loadQuiz(): QuizQuestion[] {
  if (!fs.existsSync(QUIZ_FILE)) {
    console.warn(`[知識王] 找不到 ${QUIZ_FILE}，題庫為空`);
    return [];
  }
  try {
    const raw = JSON.parse(fs.readFileSync(QUIZ_FILE, "utf-8"));
    if (!Array.isArray(raw)) throw new Error("題庫必須是陣列");
    const list: QuizQuestion[] = [];
    for (const item of raw) {
      const q = normalizeQuiz(item);
      if (typeof q === "string") console.warn(`[知識王] 略過格式錯誤的題目（${q}）：`, item);
      else list.push(q);
    }
    console.log(`[知識王] 讀入 ${list.length} 題`);
    return list;
  } catch (err) {
    console.error("[知識王] 讀取失敗：", err);
    return [];
  }
}

/** 寫回知識王題庫（先寫暫存檔再改名，避免寫到一半壞檔） */
export function saveQuiz(list: QuizQuestion[]) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = QUIZ_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
  fs.renameSync(tmp, QUIZ_FILE);
}
