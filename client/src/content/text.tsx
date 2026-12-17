import { Fragment } from "react";

/**
 * 畫面文字的小工具（文字本身放在同一個資料夾的 *.json，改字只要改 JSON）。
 *
 * JSON 裡的寫法：
 * - `{name}`：變數，用 fill() 帶入，例如 "嗨，{name}！"
 * - `**粗體**`：要加粗的地方，用 <Rich> 顯示
 */

/** 把 {變數} 換成值；沒給的變數保留原樣，方便發現打錯 */
export function fill(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (all, key: string) =>
    key in vars ? (typeof vars[key] === "number" ? vars[key].toLocaleString() : String(vars[key])) : all,
  );
}

/** 顯示一段文字，**包起來**的部分加粗（boldClass：加粗部分的 class，例如 nowrap） */
export function Rich({ text, boldClass }: { text: string; boldClass?: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 ? (
          <b key={i} className={boldClass}>
            {part}
          </b>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}
