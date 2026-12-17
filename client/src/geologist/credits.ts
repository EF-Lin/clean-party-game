
import defaults from "../content/credits.json";

/**
 * 片尾的內容：製作名單、退休動畫的文字、最後一段的專案 QR code。
 *
 * - 公開的預設內容在 content/credits.json。
 * - 工作人員姓名等不公開的設定放在本地檔 client/src/content/credits.local.json（*.local.json 不納入版本控制），
 *   格式同 content/credits.json（複製一份改名成 credits.local.json 再修改）。
 * - 依播放順序分成三段，每一段都可省略（省略的段落、欄位用預設內容）：
 *   - roll：由上而下依序捲動，每一項是三種區塊之一：title（大標題）、role＋names（職稱與名字）、thanks（感謝詞）
 *   - farewell：title（開頭標題）、line（老胡的退休台詞，顯示時自動加「」）、heading、message（謝幕卡）
 *   - star：title、url（QR code 連到的網址）、note（標題下的小字）
 * - farewell、star 的欄位寫成 "" 則不顯示（star 的 url 留空就不畫 QR code）。
 * - 格式不對的項目會被略過，不會讓片尾壞掉。
 *
 * 內容在建置時打包進前端：開發模式存檔即更新；正式版需重新建置（npm run event 每次都會建置）。
 */
export type RollBlock =
  | { kind: "title"; text: string }
  | { kind: "section"; role: string; names: string[] }
  | { kind: "thanks"; text: string };

export const DEFAULT_FAREWELL = defaults.farewell;

export const DEFAULT_STAR = defaults.star;

const files = import.meta.glob<Record<string, unknown>>("../content/credits.local.json", {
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

function parseRoll(raw: unknown): RollBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(toBlock).filter((b): b is RollBlock => b !== null);
}

export const DEFAULT_ROLL: RollBlock[] = parseRoll(defaults.roll);

function loadRoll(raw: unknown): RollBlock[] {
  const blocks = parseRoll(raw);
  return blocks.length ? blocks : DEFAULT_ROLL;
}

export const CREDIT_ROLL: RollBlock[] = loadRoll(config?.roll);
export const CREDIT_FAREWELL = loadText(DEFAULT_FAREWELL, config?.farewell);
export const CREDIT_STAR = loadText(DEFAULT_STAR, config?.star);
