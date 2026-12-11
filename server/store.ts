import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./paths.ts";

const STATE_FILE = path.join(DATA_DIR, "state.json");

/** 讀取上次的遊戲存檔；沒有或壞掉時回傳 null */
export function loadState<T>(): T | null {
  try {
    if (!fs.existsSync(STATE_FILE)) return null;
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf-8")) as T;
  } catch (err) {
    console.error("[存檔] 讀取失敗，從新遊戲開始：", err);
    return null;
  }
}

let timer: NodeJS.Timeout | null = null;
let pending: unknown = null;

/**
 * 寫入存檔。短時間內多次呼叫只會寫最後一次（例如 80 人同時作答）。
 * 先寫暫存檔再改名，避免寫到一半當機留下壞檔。
 */
export function saveState(state: unknown) {
  pending = state;
  if (timer) return;
  timer = setTimeout(flush, 200);
}

export function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (pending === null) return;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = STATE_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(pending));
  fs.renameSync(tmp, STATE_FILE);
  pending = null;
}
