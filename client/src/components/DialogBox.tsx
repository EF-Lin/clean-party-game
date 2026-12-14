import { useEffect, useState } from "react";
import { motionMode } from "../theme/motion.ts";
import { PORTRAIT_CROP, portraitSprite, useHat } from "./Geologist.tsx";
import { PixelSprite } from "./PixelSprite.tsx";

/**
 * RPG 對話框：黑底白框、左邊老胡的頭像、上面是說話的人，文字一個字一個字打出來，
 * 右下角的 ▼ 可以切換台詞。樣式在 theme/components.css 的「對話框」段落。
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
  onNext,
  className,
}: {
  text: string;
  speaker?: string;
  portrait?: boolean;
  speed?: number;
  onDone?: () => void;
  onNext: () => void;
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
        <button type="button" className="dialog-advance" aria-label="下一句台詞" onClick={onNext}>
          <span aria-hidden="true">▼</span>
        </button>
      </div>
    </div>
  );
}

/** 在目前的情境內循環，切換情境時由呼叫端用 key 重設。 */
export function CyclingDialog({
  lines,
  start = 0,
  ...props
}: Omit<React.ComponentProps<typeof DialogBox>, "text" | "onNext"> & {
  lines: readonly string[];
  start?: number;
}) {
  const [offset, setOffset] = useState(0);
  return (
    <DialogBox
      {...props}
      text={lines[(start + offset) % lines.length]}
      onNext={() => setOffset((n) => (n + 1) % lines.length)}
    />
  );
}
