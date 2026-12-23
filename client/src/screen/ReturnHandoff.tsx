import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Geologist } from "../components/Geologist.tsx";
import { PixelSprite, toSprite } from "../components/PixelSprite.tsx";
import { portraits } from "../components/characterArt.ts";
import { FIRE, TENT, TENT_OPEN } from "../geologist/GeoLayer.tsx";
import { motionMode } from "../theme/motion.ts";
import { CampRidges, CampStars } from "./BreakCamp.tsx";
import { professorWithPack } from "./Handoff.tsx";
import { seated } from "./StudyRoom.tsx";
import { drawStudy } from "../styleguide/studyArt.ts";
import { StudyAmbience } from "../styleguide/StudyAmbience.tsx";
import { playSound } from "./sound.ts";
import S from "../content/screen.json";
import "../styleguide/study.css";
import "../styleguide/returnHandoff.css";

const companions = ["小水晶", "小火山", "小恐龍", "雞爪骨頭標本", "鸚鵡螺"] as const;

export const RETURN_SCENES = ["clear", "march", "toast"] as const;
export type ReturnScene = (typeof RETURN_SCENES)[number];

/** 各幕切換時間點（毫秒），總長 10 秒：營地 CLEAR → 走回小屋 → 進屋換裝、入座並於壁爐舉杯 */
export const RETURN_TIMELINE: readonly number[] = [0, 2400, 5600];
/** 第 3 幕最後 900ms 淡出疊層，平滑接上底下已掛載的 StudyRoom */
export const RETURN_FADE_AT_MS = 9100;
export const RETURN_DURATION_MS = 10000;

/**
 * 五組吉祥物在 StudyRoom.tsx（480×270）裡的最終座標與縮放；
 * 進屋時先在地毯中央（rugX）換裝現身，接著各自跳進對應的最終位置，確保淡出接上大廳時零位移。
 */
const STUDY_SEATS = [
  { who: "小水晶", x: 98, y: 96, scale: 1.5, flip: false, rugX: 186, hopDelay: 980 },
  { who: "小火山", x: 32, y: 193, scale: 2, flip: false, rugX: 218, hopDelay: 880 },
  { who: "小恐龍", x: 429, y: 196, scale: 2, flip: true, rugX: 254, hopDelay: 1080 },
  { who: "雞爪骨頭標本", x: 400, y: 20, scale: 1.3, flip: false, rugX: 288, hopDelay: 1180 },
  { who: "鸚鵡螺", x: 309, y: 223, scale: 2, flip: false, rugX: 316, hopDelay: 1260 },
] as const;

/** 第 3 幕進屋換裝時，五組吉祥物站在編織地毯上的共同腳底基準線（480×270 座標） */
const RUG_BASELINE_Y = 256;

/** 遠處的積雪聖誕小木屋（27×22 像素） */
const CABIN = toSprite([
  "..................ooo......",
  "..................ogo......",
  "..................oGo......",
  "............ooo...ogo......",
  "..........oo***oo.oGo......",
  "........oo*******oogo......",
  "......oo***********Go......",
  "....oo**rr*rrrrr*rr*oo.....",
  "..oo*rrrmmmmmmmmmrrr**oo...",
  ".o*rrrmmmmmmmmmmmmmrrr**o..",
  "o*rrrrrrrrrrrrrrrrrrrrrr*o.",
  "o*************************o",
  ".ooooooooooooooooooooooooo.",
  "..oWWWWWWWWWWWWWWWWWWWWWo..",
  "..owwwwwwwwwewewwwwwwwwwo..",
  "..oWwoooowwWoooWwwwooooWo..",
  "..owwoyyowwWoWWowwwoyyowo..",
  "..oWwoYyowwWoWaowwwoYyowo..",
  "..owwoooowwWowWowwwooooWo..",
  "..oWwwwwwwwWowWowwwwwwwwo..",
  "..owwwwwwwwWowWowwwwwwwWo..",
  ".ooooooooooooooooooooooooo.",
]);

/** 第 2 幕走回小屋的兩層不規則飄雪（固定種子、模組載入時算一次，避免 CSS repeat 網格感） */
const MARCH_SNOW = (() => {
  let seed = 4099;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const layer = (count: number, size: number) => {
    let d = "";
    for (let i = 0; i < count; i++) {
      const x = Math.floor(rand() * 492) - 6;
      const y = Math.floor(rand() * 260) - 10;
      d += `M${x} ${y}h${size}v${size}h${-size}z`;
    }
    return d;
  };
  return { near: layer(22, 2), far: layer(28, 1) };
})();

/** 剛換下來擺在桌上的安全帽與地質鎚（12×5／12×6） */
const HARD_HAT = toSprite([
  "...oooooo...",
  "..oyyyyyyo..",
  ".oy*yyyyyyo.",
  "ooYYYYYYYYoo",
  ".oooooooooo.",
]);

const HAMMER = toSprite([
  "..oggggGo...",
  "...ooooo....",
  ".....wo.....",
  ".....wo.....",
  ".....wo.....",
  ".....oo.....",
]);

/**
 * 反向銜接動畫（中場營地 → 知識王大廳）的計時器：
 * run 每次遞增就從頭播一次（10 秒）；最後 0.9 秒 fading 轉為 true 以淡出接上底下的 StudyRoom，播完呼叫 onDone。
 * 若開啟減少動態效果或略過，直接停在最後一幕（toast）。
 */
export function useReturnHandoff(run: number, skip: boolean, onDone?: () => void) {
  const reduced = motionMode() === "reduce";
  const [scene, setScene] = useState<ReturnScene>("clear");
  const [fading, setFading] = useState(false);
  const active = run > 0 && !skip && !reduced;

  useEffect(() => {
    setFading(false);
    if (!active) return;
    setScene("clear");
    const timers: number[] = [
      window.setTimeout(() => playSound("fanfare"), 0),
      ...RETURN_SCENES.slice(1).map((next, i) =>
        window.setTimeout(() => {
          setScene(next);
          if (next === "march") playSound("fieldWipe");
          if (next === "toast") playSound("crystalChime");
        }, RETURN_TIMELINE[i + 1]),
      ),
      // 進屋換裝後接著點亮「STAGE 2 酒精知識王」
      window.setTimeout(() => playSound("reveal"), RETURN_TIMELINE[2] + 450),
      // 最後 0.9 秒淡出，讓底下的 StudyRoom（QR code、黑板人數）平滑浮現
      window.setTimeout(() => setFading(true), RETURN_FADE_AT_MS),
    ];
    if (onDone) timers.push(window.setTimeout(onDone, RETURN_DURATION_MS));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [active, run, onDone]);

  return { scene: skip || (run > 0 && reduced) ? "toast" : scene, fading };
}

/** 正式投影用疊層（由 StageTransition.tsx 在「中場營地 → 知識王大廳」時掛載，與 .study-screen 維持相同 16:9 尺寸） */
export function ReturnHandoffProjection({ onFinish, url }: { onFinish: () => void; url?: string }) {
  const reduced = motionMode() === "reduce";
  const { scene, fading } = useReturnHandoff(1, false, reduced ? undefined : onFinish);
  useEffect(() => {
    if (!reduced) return;
    const t = window.setTimeout(onFinish, 1200);
    return () => window.clearTimeout(t);
  }, [reduced, onFinish]);
  return (
    <div className="rh-projection" data-scene={scene} data-fading={fading || undefined}>
      <ReturnHandoffStage scene={scene} />
      {/* 佔用與 .study-screen 下方 .study-join-url 完全相同的高度（含長網址換行），確保第 3 幕淡出時零位移 */}
      <p className="study-join-url rh-url-spacer" aria-hidden="true">{url || "\u00a0"}</p>
    </div>
  );
}

/**
 * 室內場景（480×270 座標，與 StudyRoom.tsx 完全一致）：
 * 把老胡、小岩石、五組吉祥物、壁爐上的裝備與「酒精知識王」招牌字都放在同一個 SVG 座標系裡，
 * 淡出接上底下的 StudyRoom 時完全不會有一像素的位移或跳動。
 */
function StudyToastLayer({ reduce, hold }: { reduce: boolean; hold: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (canvas.current) drawStudy(canvas.current, { lobby: false });
  }, []);
  return (
    <div className="rh-indoors" data-playing={!reduce} data-hold={hold || undefined}>
      <canvas width={480} height={270} ref={canvas} aria-hidden="true" />
      <svg className="rh-study-svg" viewBox="0 0 480 270" shapeRendering="crispEdges">
        <StudyAmbience surprise={null} />
        {/* 招牌文字：對齊 StudyRoom.tsx 的 x=240, y=55/53, fontSize=28，淡出時完全重合 */}
        <g className="rh-study-title" textAnchor="middle" fontSize="28">
          <text x="240" y="55" fill="#55192a">{S.stage.quiz}</text>
          <text x="240" y="53" fill="#ffdf78">{S.stage.quiz}</text>
        </g>
        {/* 壁爐台面上剛換下的安全帽與地質鎚（淡出前先柔和淡掉） */}
        <g className="rh-ephemeral" role="img" aria-label="壁爐台面上剛換下的安全帽與地質鎚">
          <g transform="translate(33 105)"><PixelSprite sprite={HARD_HAT} scale={1.4} /></g>
          <g transform="translate(50 104)"><PixelSprite sprite={HAMMER} scale={1.4} /></g>
        </g>
        {/* 老胡：先換裝跳入、輕舉杯兩下，接著靜止在 StudyRoom.tsx 的 translate(71 164) scale(1.14) */}
        <g transform="translate(71 164) scale(1.14)">
          <g className="rh-svg-prof">
            <PixelSprite sprite={seated} label="戴聖誕帽坐在壁爐旁舉杯的老胡" />
          </g>
        </g>
        {/* 小岩石：跳出並靜止在 StudyRoom.tsx 的 translate(120 201) scale=1.5 */}
        <g transform="translate(120 201)">
          <g className="rh-svg-rock">
            <PixelSprite sprite={portraits.小岩石.christmas} scale={1.5} label="換上聖誕裝的小岩石" />
          </g>
        </g>
        {/* 五組吉祥物：先在地毯中央換裝彈出，再各自以弧線跳到 StudyRoom 的固定座位 */}
        {STUDY_SEATS.map((seat, i) => {
          const sp = portraits[seat.who].christmas;
          const startX = seat.flip ? seat.rugX + sp.w * seat.scale : seat.rugX;
          const startY = RUG_BASELINE_Y - sp.h * seat.scale;
          const dx = startX - seat.x;
          const dy = startY - seat.y;
          return (
            <g key={seat.who} transform={`translate(${seat.x} ${seat.y})`}>
              <g
                className="rh-seat-mover"
                style={{ "--dx": `${dx}px`, "--dy": `${dy}px`, animationDelay: `${seat.hopDelay}ms` } as CSSProperties}
              >
                <g className="rh-seat-pop" style={{ animationDelay: `${i * 80}ms` }}>
                  <g transform={seat.flip ? "scale(-1 1)" : undefined}>
                    <PixelSprite sprite={sp} scale={seat.scale} label={seat.who} />
                  </g>
                </g>
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** 反向銜接動畫舞台：三幕（clear → march → toast）。hold = true 時（預覽頁釘選）保留台詞泡泡不自動淡掉。 */
export function ReturnHandoffStage({ scene, hold = false }: { scene: ReturnScene; hold?: boolean }) {
  const outdoors = scene === "clear" || scene === "march";
  const festive = scene === "toast";
  const reduce = motionMode() === "reduce";

  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (reduce || scene !== "clear") return;
    const t = window.setInterval(() => setFrame((n) => n + 1), 220);
    return () => window.clearInterval(t);
  }, [reduce, scene]);

  return (
    <section
      className="rh-stage"
      data-scene={scene}
      data-reduce={reduce}
      data-hold={hold || undefined}
      aria-label="地質探勘與酒精知識王的交接動畫"
    >
      {outdoors ? (
        <div className="rh-outdoors" aria-hidden="true">
          <CampStars className="rh-stars" />
          <i className="rh-moon" />
          <CampRidges className="rh-ridges" />
          <i className="rh-ground" />
          {scene === "clear" && (
            <>
              <div className="rh-fire-glow" />
              <div className="rh-tent"><PixelSprite sprite={TENT_OPEN} /></div>
              <div className="rh-fire"><PixelSprite sprite={FIRE[frame % 2]} /></div>
              <span className="rh-sparks"><i /><i /><i /></span>
            </>
          )}
          {scene === "march" && (
            <>
              <i className="rh-trail-path" />
              <div className="rh-far-tent"><PixelSprite sprite={TENT} /></div>
              <div className="rh-cabin-glow" />
              <span className="rh-cabin-smoke"><i /><i /><i /></span>
              <div className="rh-cabin"><PixelSprite sprite={CABIN} /></div>
              <svg className="rh-snow" viewBox="0 0 480 270" shapeRendering="crispEdges" aria-hidden="true">
                <path className="rh-snow-near" d={MARCH_SNOW.near} fill="#ffffffb8" />
                <path className="rh-snow-far" d={MARCH_SNOW.far} fill="#e6f2ff80" />
              </svg>
            </>
          )}
        </div>
      ) : (
        <StudyToastLayer reduce={reduce} hold={hold} />
      )}

      <header className="rh-heading" aria-live="polite">
        {scene === "clear" && (
          <div className="rh-heading-inner" key="clear">
            <p>{S.stage.explore}</p>
            <h1>{S.handoff.clear}</h1>
          </div>
        )}
        {scene === "toast" && (
          <div className="rh-heading-inner rh-ephemeral" key="toast">
            <p>{S.handoff.stage2}</p>
            {/* 標題文字由 StudyToastLayer 的 SVG 畫在紅金招牌裡，這裡只留給螢幕閱讀器 */}
            <span className="visually-hidden">{S.stage.quiz}</span>
          </div>
        )}
      </header>

      {outdoors ? (
        <>
          <div className="rh-professor" key={scene}>
            {scene === "clear" && <Geologist action="cheer" hat="hard" flip />}
            {scene === "march" && (
              <PixelSprite sprite={professorWithPack} label="老胡背著背包帶隊，小岩石從包口探頭" />
            )}
            {scene === "march" && <span className="rh-bubble">{S.handoff.returnGo}</span>}
          </div>

          <div className="rh-companions" aria-label="五組吉祥物">
            {companions.map((who, index) => (
              <div key={who} style={{ animationDelay: `${index * 90}ms` }}>
                <PixelSprite sprite={portraits[who].explore} label={who} />
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <span className="rh-bubble rh-toast-bubble-prof rh-ephemeral">{S.handoff.cheers}</span>
          <span className="rh-bubble rh-toast-bubble-rock rh-ephemeral">{S.handoff.changed}</span>
        </>
      )}

      {festive && !reduce && (
        <div className="rh-sparkles rh-ephemeral" aria-hidden="true">
          <i /><i /><i /><i /><i />
        </div>
      )}
    </section>
  );
}
