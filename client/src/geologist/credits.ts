import { RETIREMENT_LINE } from "./lines.ts";

/**
 * 片尾的工作人員名單與文字。
 *
 * 設定放在本地檔 client/src/screen/credits.local.json（*.local.json 不納入版本控制）。
 * 沒有這個檔時，名單顯示佔位、文字使用下面的預設值。
 *
 * 檔案格式（每個欄位都可省略；text 裡省略的項目使用預設值，寫成 "" 則不顯示）：
 * {
 *   "sections": [
 *     { "role": "主持", "names": ["王小明"] },
 *     { "role": "出題", "names": ["陳怡君", "林志豪"] }
 *   ],
 *   "text": {
 *     "tableTitle": "探勘紀錄",
 *     "rollTitle": "地質探勘",
 *     "leadRole": "主角",
 *     "leadName": "老胡",
 *     "rollThanks": "感謝大家一起探勘！",
 *     "farewellTitle": "老胡的退休片尾",
 *     "retirementLine": "下課啦。石頭可以帶走，作業就免了！",
 *     "farewellHeading": "辛苦了，老胡！",
 *     "farewellMessage": "謝謝大家陪我們走完這一程。"
 *   }
 * }
 *
 * 內容在建置時打包進前端：開發模式存檔即更新；正式版需重新建置（npm run event 每次都會建置）。
 */
export interface CreditSection {
  role: string;
  names: string[];
}

/** 片尾各段落的文字 */
export const DEFAULT_CREDIT_TEXT = {
  /** 結算表的標題 */
  tableTitle: "探勘紀錄",
  /** 製作名單最上方的標題 */
  rollTitle: "地質探勘",
  /** 製作名單最後一段的職稱；和 leadName 任一為空字串時不顯示這一段 */
  leadRole: "主角",
  /** 製作名單最後一段的名字 */
  leadName: "老胡",
  /** 製作名單最後的感謝詞 */
  rollThanks: "感謝大家一起探勘！",
  /** 退休動畫開頭的標題 */
  farewellTitle: "老胡的退休片尾",
  /** 老胡的退休台詞（顯示時自動加上「」） */
  retirementLine: RETIREMENT_LINE,
  /** 謝幕卡的標題 */
  farewellHeading: "辛苦了，老胡！",
  /** 謝幕卡的內文 */
  farewellMessage: "謝謝大家陪我們走完這一程。",
};
export type CreditText = typeof DEFAULT_CREDIT_TEXT;

const files = import.meta.glob<{ sections?: unknown; text?: unknown }>("../screen/credits.local.json", {
  eager: true,
  import: "default",
});
const config = Object.values(files)[0];

const PLACEHOLDER: CreditSection[] = [{ role: "工作人員", names: ["（名單放在 credits.local.json）"] }];

/** 檢查格式，壞掉就用佔位，不讓片尾整個掛掉 */
function loadSections(): CreditSection[] {
  const raw = config?.sections;
  if (!Array.isArray(raw)) return PLACEHOLDER;
  const ok = raw.filter(
    (s): s is CreditSection =>
      !!s && typeof s.role === "string" && Array.isArray(s.names) && s.names.every((n: unknown) => typeof n === "string"),
  );
  return ok.length ? ok : PLACEHOLDER;
}

/** 只採用預設值裡有的欄位、而且是字串的設定；其他（打錯的欄位名、非字串）一律忽略 */
function loadText(): CreditText {
  const raw = config?.text;
  const text = { ...DEFAULT_CREDIT_TEXT };
  if (!raw || typeof raw !== "object") return text;
  for (const key of Object.keys(text) as (keyof CreditText)[]) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === "string") text[key] = value;
  }
  return text;
}

export const CREDITS: CreditSection[] = loadSections();
export const CREDIT_TEXT: CreditText = loadText();
