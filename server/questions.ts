import fs from "node:fs";
import path from "node:path";
import { FLOORS } from "../shared/config.ts";
import type { Question } from "../shared/types.ts";
import { DATA_DIR } from "./paths.ts";

const QUESTIONS_FILE = path.join(DATA_DIR, "questions.json");

/** 讀取題庫 data/questions.json */
export function loadQuestions(): Question[] {
  if (!fs.existsSync(QUESTIONS_FILE)) {
    console.warn(`[題庫] 找不到 ${QUESTIONS_FILE}，題庫為空`);
    return [];
  }
  try {
    const raw = JSON.parse(fs.readFileSync(QUESTIONS_FILE, "utf-8"));
    if (!Array.isArray(raw)) throw new Error("題庫必須是陣列");
    const list = raw.filter((q: Question) => {
      const ok =
        typeof q.id === "string" &&
        typeof q.image === "string" &&
        (FLOORS as readonly string[]).includes(q.floor) &&
        typeof q.x === "number" &&
        typeof q.y === "number";
      if (!ok) console.warn("[題庫] 略過格式錯誤的題目：", q);
      return ok;
    });
    console.log(`[題庫] 讀入 ${list.length} 題`);
    return list;
  } catch (err) {
    console.error("[題庫] 讀取失敗：", err);
    return [];
  }
}
