import { useEffect, useState } from "react";

/**
 * 顯示可能含有數學式的文字：`$...$` 之間用 KaTeX 排成數學式，其他照原樣顯示。
 * - 寫成 `\$` 可以顯示真正的錢字號。
 * - KaTeX（程式與字型）只在文字真的有數學式時才載入；載入前先顯示原始文字。
 * - 數學式寫錯不會讓畫面壞掉：KaTeX 會把錯誤的部分用紅字顯示，管理畫面的編輯預覽看得到。
 * - 一般文字一律當純文字處理（React 會跳脫），只有 KaTeX 產生的 HTML 用 innerHTML。
 */
export function MathText({ text, className }: { text: string; className?: string }) {
  const parts = splitMath(text);
  const hasMath = parts.some((p) => p.math);
  const katex = useKatex(hasMath);
  if (!hasMath) return className ? <span className={className}>{text}</span> : <>{text}</>;
  return (
    <span className={className}>
      {parts.map((p, i) =>
        !p.math ? (
          <span key={i}>{p.text}</span>
        ) : katex ? (
          <span
            key={i}
            className="math"
            // KaTeX 會跳脫內容裡的 HTML；trust 預設關閉，\href 之類的指令不會產生連結
            dangerouslySetInnerHTML={{ __html: katex.renderToString(p.text, { throwOnError: false, output: "html" }) }}
          />
        ) : (
          <span key={i} className="math-loading">
            {p.text}
          </span>
        ),
      )}
    </span>
  );
}

/** 文字裡有沒有數學式（例如投影的翻字動畫遇到數學式就改用一般顯示） */
export function hasMath(text: string): boolean {
  return splitMath(text).some((p) => p.math);
}

type Part = { text: string; math: boolean };

/** 依 `$` 切開；`\$` 是一般的錢字號；沒有成對的 `$` 時，剩下的部分當一般文字 */
export function splitMath(text: string): Part[] {
  const parts: Part[] = [];
  let buf = "";
  let inMath = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\\" && text[i + 1] === "$") {
      buf += inMath ? "\\$" : "$";
      i++;
    } else if (c === "$") {
      if (buf) parts.push({ text: buf, math: inMath });
      buf = "";
      inMath = !inMath;
    } else {
      buf += c;
    }
  }
  if (inMath) {
    // 沒有收尾的 $：當成一般文字，連同開頭的 $ 一起顯示
    parts.push({ text: "$" + buf, math: false });
  } else if (buf) {
    parts.push({ text: buf, math: false });
  }
  return parts.filter((p) => p.text.trim() !== "" || !p.math);
}

type Katex = typeof import("katex").default;
let katexPromise: Promise<Katex> | null = null;
let katexLoaded: Katex | null = null;

/** 需要時才載入 KaTeX（第一次用到後，之後的畫面直接拿到） */
function useKatex(needed: boolean): Katex | null {
  const [k, setK] = useState<Katex | null>(katexLoaded);
  useEffect(() => {
    if (!needed || k) return;
    let active = true;
    katexPromise ??= Promise.all([import("katex"), import("katex/dist/katex.min.css")]).then(([m]) => {
      katexLoaded = m.default;
      return m.default;
    });
    katexPromise.then(
      (loaded) => active && setK(() => loaded),
      () => {
        katexPromise = null; // 載入失敗（例如網路中斷）：下次再試，先顯示原始文字
      },
    );
    return () => {
      active = false;
    };
  }, [needed, k]);
  return k;
}
