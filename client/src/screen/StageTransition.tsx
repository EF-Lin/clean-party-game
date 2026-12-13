import { useEffect, useRef, useState } from "react";
import type { ScreenView } from "../../../shared/types.ts";
import { motionReduced } from "./ScreenOverlays.tsx";
import { playSound } from "./sound.ts";

/** 標題卡停留多久（毫秒；CSS 的 stage-card 動畫長度要一致） */
const CARD_MS = 2600;
/** 知識王換畫面的針織緞帶刷過去多久（毫秒；CSS 的 xmas-wipe 要一致） */
const WIPE_MS = 600;

interface Card {
  id: number;
  kicker: string;
  title: string;
  sub?: string;
}

/**
 * 換階段、換畫面時的過場（疊在最上面，只在「看著它換」時播；重新整理、減少動態效果時不播）：
 * - 知識王（聖誕主題）各畫面之間：一條針織緞帶由上往下刷過去
 *   （地質探勘的岩層轉場由 geologist/GeoLayer.tsx 負責）
 * - 知識王排行榜 → 中場休息：標題卡「第一階段結束　下一階段：地質探勘」
 * 地質探勘第 1 題開始時不放標題卡：會蓋住照片、吃掉作答時間（那裡已經有 GeoLayer 的關卡開場卡）。
 */
export function StageTransition({ view }: { view: ScreenView | null }) {
  const [card, setCard] = useState<Card | null>(null);
  const [wipe, setWipe] = useState(0);
  const prev = useRef<{ stage: string; phase: string } | null>(null);
  const seq = useRef(0);

  const stage = view?.stage ?? null;
  const phase = view?.phase ?? null;

  useEffect(() => {
    if (!stage || !phase) return;
    const before = prev.current;
    prev.current = { stage, phase };
    if (!before || (before.stage === stage && before.phase === phase) || motionReduced()) return;

    if (stage === "explore" && phase === "break" && before.stage === "quiz") {
      setCard({ id: ++seq.current, kicker: "第一階段結束", title: "地質知識王", sub: "下一階段：地質探勘" });
      playSound("fanfare");
    } else if (stage === "quiz" && before.stage === "quiz") {
      setWipe((n) => n + 1);
    }
  }, [stage, phase]);

  // 標題卡播完自己收掉
  useEffect(() => {
    if (!card) return;
    const t = setTimeout(() => setCard(null), CARD_MS);
    return () => clearTimeout(t);
  }, [card]);

  useEffect(() => {
    if (!wipe) return;
    const t = setTimeout(() => setWipe(0), WIPE_MS);
    return () => clearTimeout(t);
  }, [wipe]);

  return (
    <>
      {wipe > 0 && <div key={`wipe-${wipe}`} className="xmas-wipe" aria-hidden="true" />}
      {card && (
        <div key={card.id} className="stage-card" role="status">
          <div className="stage-card-inner">
            <p className="stage-card-kicker">{card.kicker}</p>
            <p className="stage-card-title">{card.title}</p>
            {card.sub && <p className="stage-card-sub">{card.sub}</p>}
          </div>
        </div>
      )}
    </>
  );
}
