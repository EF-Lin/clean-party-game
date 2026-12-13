import { useEffect, useState } from "react";
import { motionMode } from "../theme/motion.ts";
import { PORTRAIT_CROP, portraitSprite, useHat } from "./Geologist.tsx";
import { PixelSprite } from "./PixelSprite.tsx";

/**
 * RPG 對話框：黑底白框、左邊老胡的頭像、上面是說話的人，文字一個字一個字打出來，
 * 打完之後右下角的 ▼ 一閃一閃。樣式在 theme/components.css 的「對話框」段落。
 *
 * - text：要說的話（換一句時會重新打字）
 * - speaker：說話的人，預設「老胡」
 * - portrait：要不要顯示頭像
 * - speed：每個字的間隔（毫秒）
 * 減少動態效果時直接整句出現。螢幕閱讀器一次念整句，不會一個字一個字念。
 */
export function DialogBox({
  text,
  speaker = "老胡",
  portrait = true,
  speed = 45,
  onDone,
  className,
}: {
  text: string;
  speaker?: string;
  portrait?: boolean;
  speed?: number;
  onDone?: () => void;
  className?: string;
}) {
  const hat = useHat();
  const chars = [...text];
  const instant = motionMode() === "reduce";
  const [shown, setShown] = useState(instant ? chars.length : 0);

  useEffect(() => {
    if (instant) {
      setShown(chars.length);
      onDone?.();
      return;
    }
    setShown(0);
    let n = 0;
    const t = setInterval(() => {
      n++;
      setShown(n);
      if (n >= chars.length) {
        clearInterval(t);
        onDone?.();
      }
    }, speed);
    return () => clearInterval(t);
    // 換一句話才重新打字
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const finished = shown >= chars.length;
  return (
    <div className={`dialog ${portrait ? "with-portrait" : ""} ${className ?? ""}`}>
      {portrait && (
        <span className="dialog-portrait" aria-hidden="true">
          <PixelSprite sprite={portraitSprite(hat)} crop={PORTRAIT_CROP} scale={4} />
        </span>
      )}
      <div className="dialog-body">
        <span className="dialog-speaker">{speaker}</span>
        <p className="dialog-text" aria-live="polite">
          <span className="visually-hidden">{text}</span>
          <span aria-hidden="true">
            {chars.slice(0, shown).join("")}
            {/* 還沒打出來的字先佔位，框的大小才不會跟著跳 */}
            <span className="dialog-rest">{chars.slice(shown).join("")}</span>
          </span>
        </p>
        {finished && <span className="dialog-next" aria-hidden="true">▼</span>}
      </div>
    </div>
  );
}
