import { useCallback, useEffect, useRef, useState } from "react";
import type { ScreenView } from "../../../shared/types.ts";
import { HandoffProjection } from "./Handoff.tsx";
import { motionReduced } from "./ScreenOverlays.tsx";
import { playSound } from "./sound.ts";

/** 知識王換畫面的針織緞帶刷過去多久（毫秒；CSS 的 xmas-wipe 要一致） */
const WIPE_MS = 600;

/**
 * 換階段、換畫面時的過場（疊在最上面，只在「看著它換」時播；重新整理、減少動態效果時不播）：
 * - 知識王（聖誕主題）各畫面之間：一條針織緞帶由上往下刷過去
 *   （地質探勘的岩層轉場由 geologist/GeoLayer.tsx 負責）
 * - 知識王排行榜 → 中場休息：老胡帶隊出發；主持人開始探勘時立刻回到正式題目。
 * 地質探勘第 1 題開始時不放標題卡：會蓋住照片、吃掉作答時間（那裡已經有 GeoLayer 的關卡開場卡）。
 */
export function StageTransition({ view, connection }: { view: ScreenView | null; connection: number }) {
  const [handoff, setHandoff] = useState<number | null>(null);
  const [wipe, setWipe] = useState(0);
  const prev = useRef<{ stage: string; phase: string; connection: number } | null>(null);
  const finishHandoff = useCallback(() => setHandoff(null), []);

  const stage = view?.stage ?? null;
  const phase = view?.phase ?? null;

  useEffect(() => {
    if (!stage || !phase) return;
    const before = prev.current;
    prev.current = { stage, phase, connection };
    if (phase !== "break" || before?.connection !== connection) finishHandoff();
    if (!before || before.connection !== connection || (before.stage === stage && before.phase === phase) || motionReduced()) return;

    if (stage === "explore" && phase === "break" && before.stage === "quiz") {
      setHandoff(connection);
    } else if (stage === "quiz" && before.stage === "quiz") {
      setWipe((n) => n + 1);
      if (phase === "question") playSound("tvPower");
    } else if (stage === "explore" && before.stage === "explore" && phase === "question") {
      playSound("fieldWipe");
    }
  }, [stage, phase, connection, finishHandoff]);

  useEffect(() => {
    if (!wipe) return;
    const t = setTimeout(() => setWipe(0), WIPE_MS);
    return () => clearTimeout(t);
  }, [wipe]);

  return (
    <>
      {wipe > 0 && <div key={`wipe-${wipe}`} className="xmas-wipe" aria-hidden="true" />}
      {phase === "break" && handoff === connection && <HandoffProjection onFinish={finishHandoff} />}
    </>
  );
}
