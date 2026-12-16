import { RETIREMENT_LINE } from "./lines.ts";

/**
 * 片尾的內容：結算表標題、製作名單、退休動畫的文字。
 *
 * 設定放在本地檔 client/src/screen/credits.local.json（*.local.json 不納入版本控制）。
 * 依播放順序分成三段，每一段都可省略（省略的段落使用下面的預設內容）：
 * {
 *   "table": { "title": "探勘紀錄" },
 *   "roll": [
 *     { "title": "地質探勘" },
 *     { "role": "主持", "names": ["王小明"] },
 *     { "role": "主角", "names": ["老胡"] },
 *     { "thanks": "感謝大家一起探勘！" }
 *   ],
 *   "farewell": {
 *     "title": "老胡的退休片尾",
 *     "line": "下課啦。石頭可以帶走，作業就免了！",
 *     "heading": "辛苦了，老胡！",
 *     "message": "謝謝大家陪我們走完這一程。"
 *   }
 * }
 *
 * - roll 由上而下依序捲動，每一項是三種區塊之一：title（大標題）、role＋names（職稱與名字）、thanks（感謝詞）。
 * - table、farewell 裡省略的欄位使用預設值，寫成 "" 則不顯示。
 * - 格式不對的項目會被略過，不會讓片尾壞掉。
 *
 * 內容在建置時打包進前端：開發模式存檔即更新；正式版需重新建置（npm run event 每次都會建置）。
 */
export type RollBlock =
  | { kind: "title"; text: string }
  | { kind: "section"; role: string; names: string[] }
  | { kind: "thanks"; text: string };

export const DEFAULT_TABLE = {
  /** 結算表的標題 */
  title: "探勘紀錄",
};

export const DEFAULT_FAREWELL = {
  /** 退休動畫開頭的標題 */
  title: "老胡的退休片尾",
  /** 老胡的退休台詞（顯示時自動加上「」） */
  line: RETIREMENT_LINE,
  /** 謝幕卡的標題 */
  heading: "辛苦了，老胡！",
  /** 謝幕卡的內文 */
  message: "謝謝大家陪我們走完這一程。",
};

export const DEFAULT_ROLL: RollBlock[] = [
  { kind: "title", text: "地質探勘" },
  { kind: "section", role: "工作人員", names: ["（名單放在 credits.local.json）"] },
  { kind: "section", role: "主角", names: ["老胡"] },
  { kind: "thanks", text: "感謝大家一起探勘！" },
];

const files = import.meta.glob<Record<string, unknown>>("../screen/credits.local.json", {
  eager: true,
  import: "default",
});
const config = Object.values(files)[0];

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** 只採用預設值裡有的欄位、而且是字串的設定；其他（打錯的欄位名、非字串）一律忽略 */
function loadText<T extends Record<string, string>>(defaults: T, raw: unknown): T {
  const text = { ...defaults };
  if (!isObject(raw)) return text;
  for (const key of Object.keys(text) as (keyof T & string)[]) {
    const value = raw[key];
    if (typeof value === "string") text[key] = value as T[keyof T & string];
  }
  return text;
}

/** 把一項設定轉成名單區塊；格式不對回傳 null */
function toBlock(item: unknown): RollBlock | null {
  if (!isObject(item)) return null;
  if (typeof item.role === "string" && Array.isArray(item.names) && item.names.every((n) => typeof n === "string")) {
    return { kind: "section", role: item.role, names: item.names as string[] };
  }
  if (typeof item.title === "string") return { kind: "title", text: item.title };
  if (typeof item.thanks === "string") return { kind: "thanks", text: item.thanks };
  return null;
}

function loadRoll(raw: unknown): RollBlock[] {
  if (!Array.isArray(raw)) return DEFAULT_ROLL;
  const blocks = raw.map(toBlock).filter((b): b is RollBlock => b !== null);
  return blocks.length ? blocks : DEFAULT_ROLL;
}

export const CREDIT_TABLE = loadText(DEFAULT_TABLE, config?.table);
export const CREDIT_ROLL: RollBlock[] = loadRoll(config?.roll);
export const CREDIT_FAREWELL = loadText(DEFAULT_FAREWELL, config?.farewell);
