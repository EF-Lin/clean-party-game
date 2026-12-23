import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ScreenView } from "../../../shared/types.ts";
import { joinUrl } from "../connection.ts";
import { ReturnHandoffProjection } from "./ReturnHandoff.tsx";
import { motionReduced } from "./ScreenOverlays.tsx";
import { playSound } from "./sound.ts";

/** 知識王換畫面的針織緞帶刷過去多久（毫秒；CSS 的 xmas-wipe 要一致） */
const WIPE_MS = 600;

/**
 * 換階段、換畫面時的過場（疊在最上面，只在「看著它換」時播；重新整理、減少動態效果時不播）：
 * - 中場營地 → 酒精知識王大廳（非插播）：播放反向銜接動畫（ReturnHandoff.tsx，約 10 秒），
 *   期間若主持人提前跳題、退回、冰封、插播或斷線重連會立即收起，不阻擋畫面。
 * - 其他進入知識王、知識王（聖誕主題）各畫面之間：一條針織緞帶由上往下刷過去
 *   （地質探勘的岩層轉場由 geologist/GeoLayer.tsx 負責）
 * - 地質探勘第 1 題開始時不放標題卡：會蓋住照片、吃掉作答時間（那裡已經有 GeoLayer 的關卡開場卡）。
 */
export function StageTransition({ view, connection }: { view: ScreenView | null; connection: number }) {
  const [wipe, setWipe] = useState(0);
  const [handoff, setHandoff] = useState(0);
  const prev = useRef<{ stage: string; phase: string; interlude: ScreenView["interlude"]; connection: number } | null>(null);
  const finishHandoff = useCallback(() => setHandoff(0), []);

  const stage = view?.stage ?? null;
  const phase = view?.phase ?? null;
  const interlude = view?.interlude ?? null;
  const stageLobby = view?.stageLobby ?? false;
  const frozen = view?.frozen ?? false;

  // 用 useLayoutEffect 在繪製前同步掛上銜接動畫，避免切進 StudyRoom 時閃出 1 幀
  useLayoutEffect(() => {
    if (!stage || !phase) return;
    const before = prev.current;
    prev.current = { stage, phase, interlude, connection };

    // 離開知識王大廳、進入插播、冰封或重新連線時，立即收起尚未播完的銜接動畫
    const inQuizLobby = stage === "quiz" && phase === "lobby" && interlude === null && !frozen;
    if (!inQuizLobby || (before && before.connection !== connection)) {
      setHandoff(0);
    }

    if (!before || before.connection !== connection || motionReduced()) return;
    if (before.stage === stage && before.phase === phase && before.interlude === interlude) return;

    const enteringQuizLobby =
      inQuizLobby &&
      stageLobby &&
      before.stage === "explore" &&
      before.phase === "break" &&
      before.interlude === null;

    if (enteringQuizLobby) {
      setWipe(0);
      setHandoff((n) => n + 1);
      return;
    }

    if (stage === "quiz") {
      setWipe((n) => n + 1);
      if (phase === "question") playSound("tvPower");
    } else if (stage === "explore" && before.stage === "explore" && phase === "question") {
      playSound("fieldWipe");
    }
  }, [stage, phase, interlude, stageLobby, frozen, connection]);

  useEffect(() => {
    if (!wipe) return;
    const t = setTimeout(() => setWipe(0), WIPE_MS);
    return () => clearTimeout(t);
  }, [wipe]);

  return (
    <>
      {handoff > 0 && view && (
        <ReturnHandoffProjection key={`handoff-${handoff}`} url={joinUrl(view.join)} onFinish={finishHandoff} />
      )}
      {wipe > 0 && <div key={`wipe-${wipe}`} className="xmas-wipe" aria-hidden="true" />}
    </>
  );
}
