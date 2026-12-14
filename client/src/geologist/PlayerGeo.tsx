import { useEffect } from "react";
import { SCORING } from "../../../shared/config.ts";
import type { PlayerView } from "../../../shared/types.ts";
import { DialogBox } from "../components/DialogBox.tsx";
import { Geologist, type GeologistAction } from "../components/Geologist.tsx";
import { PixelIcon } from "../components/PixelIcon.tsx";
import { setBackdropIntensity } from "../theme/backdrop.ts";
import { useTheme } from "../theme/theme.ts";
import { PHONE_LINES, type PhoneLineKey, pickLine } from "./lines.ts";
import { GeoCameos } from "./GeoCameo.tsx";
import { GeoScatter } from "./GeoScatter.tsx";

/**
 * 手機（玩家畫面）上的「地質探勘」RPG 元素。只在地質主題出現，聖誕主題什麼都不畫。
 * 樣式在 theme/themes.css 的「手機」段落。
 *
 * 只讀伺服器送來的 PlayerView（自己的分數、距離），不做任何計算或判斷對錯。
 * - GeoGuide：老胡＋對話框（等待畫面、結果畫面用；作答畫面不放）
 * - Clinometer：揭曉時的傾斜儀，指針越接近 90° 代表越準
 * - FieldTitle：依自己這題的分數給一個稱號
 * - Gear：狀態框旁邊的裝備欄（裝飾），順便依階段調整背景濃淡
 *
 * 遊戲分兩個階段：地質知識王（stage = "quiz"，聖誕風格）與地質探勘（stage = "explore"）。
 * 知識王階段一律不顯示這些地質元素，不管目前是哪個主題。
 */

/** 這個畫面要不要顯示地質元素：地質主題，而且不是知識王階段 */
function useGeology(view: PlayerView) {
  const theme = useTheme();
  // stage 是新版伺服器才有的欄位；舊版沒有時當作地質探勘
  return theme === "geology" && view.stage !== "quiz";
}

/** 老胡＋對話框。同一題重新整理也是同一句（用題號挑台詞） */
export function GeoGuide({ view, phase }: { view: PlayerView; phase: PhoneLineKey }) {
  if (!useGeology(view)) return null;
  const seed = Math.max(0, view.qIndex);
  const action: GeologistAction = phase === "cheer" ? "cheer" : phase === "draw" ? "hammer" : "talk";
  return (
    <div className="geo-phone-guide" aria-hidden="true">
      <Geologist action={action} scale={3} />
      <DialogBox text={pickLine(PHONE_LINES[phase], seed)} portrait={false} />
    </div>
  );
}

/** 這題的表現分成幾級（只看伺服器算好的分數） */
function grade(view: PlayerView): "none" | "floor" | 0 | 1 | 2 | 3 | 4 {
  const g = view.myGuess;
  const r = view.reveal;
  if (!g || view.myScore === null) return "none";
  if (r && g.floor !== r.answer.floor) return "floor";
  const ratio = view.myScore / SCORING.max;
  if (ratio >= 1) return 4;
  if (ratio >= 0.8) return 3;
  if (ratio >= 0.5) return 2;
  if (ratio >= 0.2) return 1;
  return 0;
}

const TITLES: Record<ReturnType<typeof grade>, { name: string; note: string }> = {
  4: { name: "人肉 GPS", note: "分毫不差，滿分！" },
  3: { name: "資深野外調查員", note: "幾乎踩在答案上" },
  2: { name: "野外實習生", note: "方向對了，再近一點" },
  1: { name: "迷途的地質系學生", note: "在附近繞了一圈" },
  0: { name: "還在找露頭", note: "下一題會更好" },
  floor: { name: "穿越地層的人", note: "樓層跑錯了" },
  none: { name: "失蹤的探勘員", note: "這題沒有作答" },
};

/** 稱號：揭曉時依自己這題的表現 */
export function FieldTitle({ view }: { view: PlayerView }) {
  if (!useGeology(view) || !view.reveal) return null;
  const g = grade(view);
  const t = TITLES[g];
  return (
    <div className={`geo-title geo-title-${g}`}>
      <span className="geo-title-label">稱號獲得！</span>
      <strong>【{t.name}】</strong>
      <span className="geo-title-note">{t.note}</span>
    </div>
  );
}

/** 傾斜儀：分數換成 0～90°，指針越立起來越準（樓層錯或沒作答就躺平） */
export function Clinometer({ view }: { view: PlayerView }) {
  if (!useGeology(view) || !view.reveal) return null;
  const ratio = Math.max(0, Math.min(1, (view.myScore ?? 0) / SCORING.max));
  const deg = Math.round(ratio * 90);
  // 指針：從圓心 (32,32) 往左上畫，0° 指向左邊水平，90° 指向正上方
  const rad = (Math.PI * (180 - deg)) / 180;
  const nx = 32 + 26 * Math.cos(rad);
  const ny = 32 - 26 * Math.sin(rad);
  const ticks = [0, 15, 30, 45, 60, 75, 90].map((t) => {
    const a = (Math.PI * (180 - t)) / 180;
    return { t, x1: 32 + 28 * Math.cos(a), y1: 32 - 28 * Math.sin(a), x2: 32 + 31 * Math.cos(a), y2: 32 - 31 * Math.sin(a) };
  });
  return (
    <figure className="geo-clino">
      <svg viewBox="0 0 36 36" shapeRendering="crispEdges" role="img" aria-label={`傾斜儀 ${deg} 度`}>
        {/* 四分之一圓的刻度盤 */}
        <path d="M 2 32 A 30 30 0 0 1 32 2 L 32 32 Z" className="geo-clino-face" />
        {ticks.map((k) => (
          <line key={k.t} x1={k.x1} y1={k.y1} x2={k.x2} y2={k.y2} className="geo-clino-tick" />
        ))}
        <line x1="32" y1="32" x2={nx} y2={ny} className="geo-clino-needle" style={{ "--deg": `${deg}deg` } as React.CSSProperties} />
        <rect x="30" y="30" width="4" height="4" className="geo-clino-pin" />
      </svg>
      <figcaption>
        傾角 <b>{deg}°</b>
        <small>越接近 90° 越準</small>
      </figcaption>
    </figure>
  );
}

/** 背景濃淡：作答畫面很淡，免得干擾地圖；其他等待畫面明顯一點 */
const FAINT = 0.1;
const CLEAR = 0.24;

/** 裝備欄：狀態框旁的小圖示（裝飾），依階段亮起頭燈 */
export function Gear({ view }: { view: PlayerView }) {
  const geology = useGeology(view);
  const answering = (view.phase === "question" && !view.myGuess) || view.phase === "reveal";
  useEffect(() => {
    if (!geology) return;
    setBackdropIntensity(answering ? FAINT : CLEAR);
  }, [geology, answering]);
  if (!geology) return null;
  return (
    <span className="geo-gear" aria-hidden="true">
      {/* 散落的礦物、化石、工具（手機版）：作答、揭曉看地圖時收起來，不干擾 */}
      {!answering && <GeoScatter variant="phone" screenKey={`${view.stage}-${view.phase}-${view.qIndex}`} />}
      {/* 老胡隨機出場（手機版）：一樣越後面越常出現；作答、揭曉看地圖時不出現 */}
      <GeoCameos
        variant="phone"
        active={!answering}
        allowFront
        progress={view.phase === "final" ? 1 : view.qTotal > 1 ? Math.max(0, view.qIndex) / (view.qTotal - 1) : 0}
      />
      <PixelIcon name="hammer" scale={2} />
      <PixelIcon name="compass" scale={2} />
      <PixelIcon name="headlamp" scale={2} className={view.phase === "question" ? "on" : undefined} />
    </span>
  );
}
