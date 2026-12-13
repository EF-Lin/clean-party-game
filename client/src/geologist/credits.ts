/**
 * 片尾工作人員名單。
 *
 * 名單放在本地檔 client/src/screen/credits.local.json（不會被 commit，.gitignore 排除了 *.local.json），
 * 因為這個 repo 是公開的，名單不放上網。沒有這個檔時顯示「工作人員」佔位。
 *
 * 檔案格式（範例）：
 * {
 *   "sections": [
 *     { "role": "主持", "names": ["王小明"] },
 *     { "role": "出題", "names": ["陳怡君", "林志豪"] }
 *   ]
 * }
 * 改完檔案要重新整理投影畫面（開發模式會自動更新）。
 */
export interface CreditSection {
  role: string;
  names: string[];
}

const files = import.meta.glob<{ sections?: unknown }>("../screen/credits.local.json", {
  eager: true,
  import: "default",
});

const PLACEHOLDER: CreditSection[] = [{ role: "工作人員", names: ["（名單放在 credits.local.json）"] }];

/** 檢查格式，壞掉就用佔位，不讓片尾整個掛掉 */
function load(): CreditSection[] {
  const raw = Object.values(files)[0]?.sections;
  if (!Array.isArray(raw)) return PLACEHOLDER;
  const ok = raw.filter(
    (s): s is CreditSection =>
      !!s && typeof s.role === "string" && Array.isArray(s.names) && s.names.every((n: unknown) => typeof n === "string"),
  );
  return ok.length ? ok : PLACEHOLDER;
}

export const CREDITS: CreditSection[] = load();
