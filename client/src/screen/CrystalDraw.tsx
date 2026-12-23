import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { GROUPS, TIMING } from "../../../shared/config.ts";
import type { DrawResult } from "../../../shared/types.ts";
import { groupMascots } from "../components/FieldMascot.tsx";
import { PixelSprite, toSprite } from "../components/PixelSprite.tsx";
import { characterRows, portraits, type Character } from "../components/characterArt.ts";
import { motionMode } from "../theme/motion.ts";
import { frameFor } from "../styleguide/characterMotion.ts";
import { playSound, type SoundName } from "./sound.ts";
import S from "../content/screen.json";
import "../styleguide/crystal.css";

export type CrystalTeam = {
  group: (typeof GROUPS)[number];
  mascot: Character;
  names: readonly string[];
  winner: string;
};

/** 抽代表動畫階段：待機 → 搖雪克杯（減速）→ 倒酒入高腳杯 → 杯口冒泡揭曉 → 停留 → 代表到齊 */
export type CrystalPhase = "ready" | "shake" | "pour" | "reveal" | "landed" | "all";

/** 搖杯＋名字輪轉的減速時間點（毫秒），總長控制在倒酒（1900ms）之前 */
export const SHAKE_TICKS: readonly number[] = (() => {
  const start = 120;
  const end = 1840;
  const fast = 72;
  const slow = 255;
  const times: number[] = [];
  let t = start;
  while (t < end) {
    times.push(Math.round(t));
    const p = (t - start) / (end - start);
    t += fast + (slow - fast) * p * p;
  }
  return times;
})();

/** 一般抽籤時間軸（總長固定對齊 TIMING.rouletteMs = 3500ms，與手機揭曉同步） */
export const DRAW_STOPS: readonly { at: number; phase: CrystalPhase; sound: SoundName | null }[] = [
  { at: 1900, phase: "pour", sound: "pour" },
  { at: 2700, phase: "reveal", sound: "crystalChime" },
  { at: TIMING.rouletteMs, phase: "landed", sound: null },
];

/** 推派代表直接進到齊頁後，多久內打開畫面還會響到齊音效（重新整理時不響） */
const NOMINATED_SOUND_MS = 1500;

/* ───── 老胡（原版深藍外套＋聖誕帽，腰部以上，站於吧台後方） ───── */
const PROF_HEAD = characterRows("老胡", true).slice(3, 16); // 22×13

const PROF_READY = toSprite([
  ...PROF_HEAD,
  ".....oDDDDDDDDDDo.....",
  "....oDDFDDZDDDFDDo....",
  "...oDDDFDDZDDDFDDDo...",
  "...osDDFDDZDDDFDDso...",
  "...osSDFDDZDDDFDSso...",
  "....ooDDDDZDDDDDoo....",
  ".....oDDDDZDDDDDo.....",
]);

const PROF_SHAKE = toSprite([
  ...PROF_HEAD,
  ".....oDDDDDDDDDDo.....",
  "....oDDFDDZDDDFDDoo...",
  "...oDDDFDDZDDDFDDDoo..",
  "...osDDFDDZDDDFDDDsso.",
  "....ooDFDDZDDDFDDDDoo.",
  "....ooDDDDZDDDDDoo....",
  ".....oDDDDZDDDDDo.....",
]);

/** 雙手高舉歡呼（保留同一顆頭與聖誕帽，帽子不會飄離） */
const PROF_CHEER = (() => {
  const rows = [
    ...PROF_HEAD,
    ".....oDDDDDDDDDDo.....",
    "....oDDFDDZDDDFDDo....",
    "....oDDFDDZDDDFDDo....",
    "....oDDFDDZDDDFDDo....",
    "....oDDFDDZDDDFDDo....",
    "....ooDDDDZDDDDDoo....",
    ".....oDDDDZDDDDDo.....",
  ].map((r) => [...r]);
  const arm: [number, string][] = [
    [5, " oo "],
    [6, "osso"],
    [7, "osso"],
    [8, "oDDo"],
    [9, "oDDo"],
    [10, "oDDo"],
    [11, "oDDo"],
    [12, "oDDo"],
    [13, " oDD"],
    [14, "  oo"],
  ];
  for (const [y, s] of arm) {
    [...s].forEach((c, i) => {
      if (c !== " ") {
        rows[y][i] = c;
        rows[y][21 - i] = c;
      }
    });
  }
  return toSprite(rows.map((r) => r.join("")));
})();

/** 不鏽鋼像素雪克杯（含蓋 12×17／開蓋倒酒 12×14） */
const SHAKER_ROWS = [
  "....oooo....",
  "...oq**qo...",
  "...oqggGo...",
  "..oooooooo..",
  ".oq**ggggGo.",
  "ooqq*ggggGoo",
  "oqq*ggggggGo",
  "oq*gggggggGo",
  "oq*gggggggGo",
  "oq*ggggggGGo",
  ".oq*ggggGGo.",
  ".oq*ggggGGo.",
  ".oq*ggggGGo.",
  "..oq*ggGGo..",
  "..oq*ggGGo..",
  "..oq*ggGGo..",
  "..oooooooo..",
];
const SHAKER = toSprite(SHAKER_ROWS);
const SHAKER_OPEN = toSprite(SHAKER_ROWS.slice(3));

/** 代表到齊頁用的迷你組別色特調杯（11×12，# 跟著 currentColor 套組別色） */
const MINI_GLASS = toSprite([
  "........oo.",
  ".oooooooqo.",
  ".o*######o.",
  "..o*####o..",
  "...o###o...",
  "....o#o....",
  "....oqo....",
  "....oqo....",
  "....oqo....",
  "....oqo....",
  "..ooqqqoo..",
  "..ooooooo..",
]);

/* ───── 固定種子產生後方酒瓶架上的彩色像素酒瓶（避免重複平鋪感） ───── */
interface Bottle {
  x: number;
  y: number;
  w: number;
  h: number;
  neckW: number;
  neckH: number;
  body: string;
  hi: string;
  label: string;
}

const BOTTLE_PALETTES = [
  { body: "#2f6b47", hi: "#529b6d", label: "#f3e3bd" },
  { body: "#9c4b28", hi: "#cc7142", label: "#fff0cc" },
  { body: "#7f2438", hi: "#b03d55", label: "#f5e4c3" },
  { body: "#b5862e", hi: "#e0b354", label: "#2c1a24" },
  { body: "#35537a", hi: "#5a80ad", label: "#e8eff7" },
  { body: "#5b2d5e", hi: "#874a8a", label: "#f5e6cc" },
] as const;

const SHELF_YS = [106, 142] as const;

const SHELF_BOTTLES: Bottle[] = (() => {
  let seed = 9001;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const list: Bottle[] = [];
  for (const shelfY of SHELF_YS) {
    for (let x = 58; x < 414; ) {
      // 正中央留一點柔光呼吸空間，偶爾空一格
      if (rand() < 0.2 || (x > 214 && x < 252 && rand() < 0.45)) {
        x += 10 + Math.floor(rand() * 8);
        continue;
      }
      const w = rand() < 0.35 ? 10 : 8;
      const h = 15 + Math.floor(rand() * 9);
      const neckW = w === 10 ? 4 : 2;
      const neckH = 5 + Math.floor(rand() * 4);
      const pal = BOTTLE_PALETTES[Math.floor(rand() * BOTTLE_PALETTES.length)];
      list.push({ x, y: shelfY - h, w, h, neckW, neckH, ...pal });
      x += w + 4 + Math.floor(rand() * 5);
    }
  }
  return list;
})();

/** 頂端左右兩段聖誕松枝花環與燈串（中央留白給標題，不遮擋文字） */
const GARLAND_SWAGS = (
  [
    [48, 150],
    [330, 432],
  ] as const
).map(([x0, x1], side) =>
  Array.from({ length: 7 }, (_, i) => {
    const t = i / 6;
    const x = Math.round(x0 + t * (x1 - x0));
    const y = Math.round(13 + Math.sin(t * Math.PI) * 9);
    const colors = ["#ffdf78", "#91dbc2", "#fb9487"];
    return { x, y, color: colors[(i + side) % 3], even: (i + side) % 2 === 0 };
  }),
);

/** 吧台後方背景（480×270，含木牆、暖光酒架、垂掛燈串與兩側絨布幕） */
function BarBackdrop() {
  const glowId = useId();
  return (
    <svg className="bar-bg" viewBox="0 0 480 270" preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges" aria-hidden="true">
      <defs>
        <radialGradient id={glowId} cx="50%" cy="48%" r="48%">
          <stop offset="0%" stopColor="#8f453b" stopOpacity="0.48" />
          <stop offset="58%" stopColor="#421d2c" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#1b0d18" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 深酒紅木板牆 */}
      <rect width="480" height="176" fill="#24111f" />
      {Array.from({ length: 24 }, (_, i) => (
        <g key={i}>
          <rect x={i * 20} y="0" width="18" height="176" fill={i % 2 === 0 ? "#2c1525" : "#271221"} />
          <rect x={i * 20 + 18} y="0" width="2" height="176" fill="#1a0c16" />
        </g>
      ))}
      <rect width="480" height="176" fill={`url(#${glowId})`} />

      {/* 兩層木頭酒瓶架＋暖黃燈帶 */}
      {SHELF_YS.map((sy) => (
        <g key={sy}>
          <rect x="46" y={sy - 26} width="388" height="26" fill="#170a14" opacity="0.52" />
          <rect x="48" y={sy - 26} width="384" height="3" fill="#ffd47a" opacity="0.2" />
          <rect x="44" y={sy} width="392" height="5" fill="#6b3a22" />
          <rect x="44" y={sy} width="392" height="1" fill="#a8683e" />
          <rect x="44" y={sy + 5} width="392" height="2" fill="#1b0d14" />
          {/* 層板支撐架 */}
          {[86, 182, 298, 394].map((bx) => (
            <rect key={bx} x={bx} y={sy + 5} width="5" height="6" fill="#472316" />
          ))}
        </g>
      ))}

      {/* 酒瓶（微微壓暗，讓前景老胡與字體跳出來） */}
      <g opacity="0.72">
        {SHELF_BOTTLES.map((b, i) => {
          const nx = b.x + Math.floor((b.w - b.neckW) / 2);
          return (
            <g key={i}>
              <rect x={nx} y={b.y - b.neckH} width={b.neckW} height={b.neckH} fill={b.body} />
              <rect x={nx} y={b.y - b.neckH} width={b.neckW} height="2" fill="#d9b26f" />
              <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={b.body} />
              <rect x={b.x + 1} y={b.y + 1} width="1" height={b.h - 2} fill={b.hi} />
              <rect x={b.x + 1} y={b.y + Math.floor(b.h * 0.42)} width={b.w - 2} height="5" fill={b.label} opacity="0.88" />
            </g>
          );
        })}
      </g>

      {/* 上緣細松枝邊條與左右兩側垂掛花環（中央留空給標題） */}
      <rect x="40" y="6" width="400" height="3" fill="#1c4f31" />
      <rect x="40" y="9" width="400" height="1" fill="#2b6e45" />
      {GARLAND_SWAGS.map((swag, si) => (
        <g key={si}>
          {swag.map((b, i) => {
            const next = swag[i + 1];
            return (
              <g key={i}>
                {next && (
                  <>
                    <rect
                      x={b.x}
                      y={Math.min(b.y, next.y) - 4}
                      width={next.x - b.x + 2}
                      height={Math.abs(next.y - b.y) + 4}
                      fill="#1c4f31"
                    />
                    <rect
                      x={b.x + 2}
                      y={Math.round((b.y + next.y) / 2) - 4}
                      width={next.x - b.x - 2}
                      height="2"
                      fill="#2b6e45"
                    />
                  </>
                )}
                <rect x={b.x - 5} y={b.y - 4} width="12" height="4" fill="#1f5937" />
                <rect x={b.x - 3} y={b.y - 5} width="8" height="2" fill="#327c4f" />
                <rect
                  className={b.even ? "bar-bulb bar-bulb-even" : "bar-bulb"}
                  x={b.x}
                  y={b.y}
                  width="3"
                  height="3"
                  fill={b.color}
                />
              </g>
            );
          })}
        </g>
      ))}

      {/* 兩側酒紅絨布劇場布幕 */}
      {[
        { ox: 0, flip: 1 },
        { ox: 480, flip: -1 },
      ].map(({ ox, flip }) => (
        <g key={ox} transform={flip === -1 ? "translate(480 0) scale(-1 1)" : undefined}>
          <rect x="0" y="0" width="42" height="176" fill="#5e1b30" />
          <rect x="6" y="0" width="8" height="176" fill="#7c2740" />
          <rect x="20" y="0" width="9" height="176" fill="#8f3049" />
          <rect x="15" y="0" width="4" height="176" fill="#441222" />
          <rect x="33" y="0" width="6" height="176" fill="#a83d54" />
          <rect x="39" y="0" width="3" height="176" fill="#2c0c17" />
          {/* 金色束帶 */}
          <rect x="0" y="112" width="40" height="4" fill="#e0a958" />
          <rect x="0" y="115" width="40" height="1" fill="#8f5d24" />
          {/* 上方小紅蝴蝶結（固定花環兩端） */}
          <rect x="36" y="7" width="8" height="5" fill="#d9443d" />
          <rect x="39" y="8" width="2" height="3" fill="#ffdf78" />
        </g>
      ))}
    </svg>
  );
}

/** 吧台前景（y=176..270，疊在老胡腰部前面營造站在吧台後的層次感） */
function BarCounter() {
  return (
    <svg className="bar-counter" viewBox="0 0 480 270" preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges" aria-hidden="true">
      {/* 拋光木質桌面 */}
      <rect x="0" y="176" width="480" height="12" fill="#8c502c" />
      <rect x="0" y="176" width="480" height="2" fill="#c78350" />
      <rect x="0" y="178" width="480" height="1" fill="#a8683c" />
      <rect x="36" y="181" width="90" height="1" fill="#a36238" />
      <rect x="200" y="182" width="110" height="1" fill="#a36238" />
      <rect x="362" y="180" width="76" height="1" fill="#a36238" />
      {/* 桌緣厚邊與暗影 */}
      <rect x="0" y="188" width="480" height="4" fill="#522a16" />
      <rect x="0" y="192" width="480" height="3" fill="#1e0d08" />
      {/* 黃銅飾條 */}
      <rect x="16" y="190" width="448" height="1" fill="#e0a958" />
      {/* 吧台正面五格等距深木鑲板（底部名牌高對比襯底） */}
      <rect x="0" y="195" width="480" height="75" fill="#3a1b12" />
      {[20, 110, 200, 290, 380].map((px) => (
        <g key={px}>
          <rect x={px} y="203" width="80" height="54" fill="#2c130d" />
          <rect x={px + 2} y="205" width="76" height="50" fill="#462217" />
          <rect x={px + 2} y="205" width="76" height="1" fill="#5f3021" />
        </g>
      ))}
      {/* 左右兩端小裝飾：蠟燭與杯墊 */}
      <g>
        <rect x="55" y="159" width="10" height="10" fill="#ffd45a" opacity="0.18" />
        <rect x="57" y="167" width="6" height="11" fill="#fff2d1" />
        <rect x="57" y="176" width="6" height="2" fill="#d9a64c" />
        <rect x="59" y="165" width="2" height="2" fill="#4a2818" />
        <g className="bar-flame">
          <rect x="58" y="161" width="4" height="5" fill="#ff9d4a" />
          <rect x="59" y="162" width="2" height="3" fill="#fff099" />
        </g>
        <rect x="410" y="175" width="14" height="3" fill="#c98a4a" />
        <rect x="412" y="172" width="14" height="3" fill="#b8323a" />
      </g>
    </svg>
  );
}

/** 吧台中央的大像素高腳杯（支援倒酒時組別色液面平滑上升） */
function MartiniGlass({ filled, pouring }: { filled: boolean; pouring: boolean }) {
  const clipId = useId();
  return (
    <div className="bar-glass" data-filled={filled} data-pouring={pouring} aria-hidden="true">
      <svg viewBox="0 0 36 42" shapeRendering="crispEdges">
        <defs>
          <clipPath id={clipId}>
            <polygon points="5,5 31,5 19,20 17,20" />
          </clipPath>
        </defs>
        {/* 杯墊 */}
        <rect x="7" y="38" width="22" height="3" fill="#c98a4a" />
        <rect x="9" y="37" width="18" height="1" fill="#ffdf78" />
        {/* 玻璃杯內微光 */}
        <polygon points="5,5 31,5 19,20 17,20" fill="#b7dcff" opacity="0.16" />
        {/* 組別色特調液面（pouring 時由下往上填滿，filled 時維持滿杯） */}
        <g clipPath={`url(#${clipId})`}>
          <g className="bar-liquid">
            <rect x="3" y="7" width="30" height="15" fill="var(--team)" />
            <rect x="3" y="7" width="30" height="2" fill="#ffffff" opacity="0.52" />
            <rect x="11" y="11" width="2" height="2" fill="#ffffff" opacity="0.45" />
            <rect x="21" y="13" width="2" height="2" fill="#ffffff" opacity="0.4" />
          </g>
        </g>
        {/* 滿杯時插上一根小吸管與亮點櫻桃 */}
        {filled && (
          <g className="bar-garnish">
            <rect x="23" y="2" width="2" height="6" fill="#fff5d9" />
            <rect x="24" y="1" width="4" height="2" fill="#d9443d" />
            <rect x="12" y="6" width="3" height="3" fill="#d9443d" />
            <rect x="13" y="6" width="1" height="1" fill="#fff5d9" />
          </g>
        )}
        {/* 像素高腳杯外框與高光 */}
        <rect x="3" y="4" width="30" height="2" fill="#e6f4ff" />
        <rect x="4" y="6" width="2" height="2" fill="#a8d2f5" />
        <rect x="6" y="8" width="2" height="2" fill="#a8d2f5" />
        <rect x="8" y="10" width="2" height="2" fill="#a8d2f5" />
        <rect x="10" y="12" width="2" height="2" fill="#a8d2f5" />
        <rect x="12" y="14" width="2" height="2" fill="#a8d2f5" />
        <rect x="14" y="16" width="2" height="2" fill="#a8d2f5" />
        <rect x="16" y="18" width="4" height="3" fill="#e6f4ff" />
        <rect x="30" y="6" width="2" height="2" fill="#a8d2f5" />
        <rect x="28" y="8" width="2" height="2" fill="#a8d2f5" />
        <rect x="26" y="10" width="2" height="2" fill="#a8d2f5" />
        <rect x="24" y="12" width="2" height="2" fill="#a8d2f5" />
        <rect x="22" y="14" width="2" height="2" fill="#a8d2f5" />
        <rect x="20" y="16" width="2" height="2" fill="#a8d2f5" />
        {/* 左側高光條 */}
        <rect x="9" y="7" width="2" height="3" fill="#ffffff" opacity="0.82" />
        <rect x="11" y="10" width="2" height="2" fill="#ffffff" opacity="0.65" />
        {/* 杯腳與底座 */}
        <rect x="17" y="21" width="2" height="14" fill="#d8eeff" />
        <rect x="12" y="35" width="12" height="2" fill="#e6f4ff" />
        <rect x="10" y="36" width="16" height="2" fill="#a8d2f5" />
      </svg>
    </div>
  );
}

/** 氣泡與星芒特效（固定座標，組別色與金色交替） */
const BUBBLES = [
  { x: -18, delay: 0, size: 1 },
  { x: -8, delay: 0.28, size: 1.4 },
  { x: 4, delay: 0.14, size: 1.1 },
  { x: 15, delay: 0.42, size: 1.3 },
  { x: -2, delay: 0.56, size: 0.9 },
  { x: 10, delay: 0.68, size: 1 },
];

export function CrystalStage({
  phase,
  face,
  team,
  teams,
}: {
  phase: CrystalPhase;
  face: number;
  team: CrystalTeam;
  teams: readonly CrystalTeam[];
}) {
  const title = useId();
  const showWinner = phase === "reveal" || phase === "landed";
  const pouring = phase === "pour";
  const shaking = phase === "shake";
  const candidate = team.names.length > 0 ? team.names[face % team.names.length] : "？";
  const profSprite = showWinner ? PROF_CHEER : shaking || pouring ? PROF_SHAKE : PROF_READY;

  return (
    <section
      className="crystal-stage"
      aria-labelledby={title}
      data-phase={phase}
      style={{ "--team": team.group.color } as CSSProperties}
    >
      <BarBackdrop />

      <header className="bar-header">
        <h1 id={title}>{phase === "all" ? S.draw.allIn : S.draw.crystal}</h1>
        {phase !== "all" && (
          <p className="bar-group-pill">
            <i aria-hidden="true" />
            <span>{team.group.name}</span>
          </p>
        )}
      </header>

      {phase === "all" ? (
        <>
          <BarCounter />
          <div className="bar-lineup" style={{ "--crystal-teams": Math.max(1, teams.length) } as CSSProperties}>
            {teams.map(({ group, mascot, winner }, i) => (
              <div
                key={group.id}
                className="bar-lineup-item"
                style={{ "--entrance": `${i * 110}ms`, "--team": group.color } as CSSProperties}
              >
                <div className="bar-lineup-mascot">
                  <PixelSprite sprite={portraits[mascot].christmas} label={mascot} />
                </div>
                <div className="bar-mini-glass" style={{ color: group.color }} aria-hidden="true">
                  <PixelSprite sprite={MINI_GLASS} />
                </div>
                <div className="bar-plate bar-plate-sm">
                  <small>{group.name}</small>
                  <strong>{winner}</strong>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="bar-scene">
          {/* 老胡（站在吧台後方，z-index 低於 BarCounter） */}
          <div className="bar-prof" data-step={shaking ? face % 2 : 0}>
            <PixelSprite sprite={profSprite} label="戴聖誕帽站在吧台後的老胡" />
          </div>

          {/* 吧台前景（覆蓋老胡下半身） */}
          <BarCounter />

          {/* 倒酒瞬間的組別色酒液（置於雪克杯下方、高腳杯後方，自然從杯口傾瀉入杯） */}
          {pouring && <div className="bar-stream" aria-hidden="true" />}

          {/* 雪克杯（獨立於老胡的堆疊層外，倒酒時壓在酒液與高腳杯之上） */}
          {!showWinner && (
            <div className="bar-shaker" data-step={shaking ? face % 2 : 0} aria-hidden="true">
              <PixelSprite sprite={pouring ? SHAKER_OPEN : SHAKER} />
              {shaking && (
                <span className="bar-shaker-lines">
                  <i /><i />
                </span>
              )}
            </div>
          )}

          {/* 中央高腳杯＋揭曉時的聚光燈、氣泡與星芒 */}
          <div className="bar-center">
            {showWinner && <div className="bar-spotlight" aria-hidden="true" />}
            {(pouring || showWinner) && (
              <div className="bar-bubbles" aria-hidden="true">
                {BUBBLES.map((b, i) => (
                  <i
                    key={i}
                    style={{ left: `calc(50% + ${b.x}%)`, animationDelay: `${b.delay}s`, "--s": b.size } as CSSProperties}
                  />
                ))}
              </div>
            )}
            {showWinner && (
              <div className="bar-sparkles" aria-hidden="true">
                <i /><i /><i /><i />
              </div>
            )}
            {showWinner && (
              <div className="bar-winner-mascot">
                <PixelSprite sprite={portraits[team.mascot].christmas} label={team.mascot} />
              </div>
            )}
            <MartiniGlass filled={showWinner} pouring={pouring} />
          </div>

          {/* 右側吧台上的小岩石（舉杯助陣） */}
          <div className="bar-rock">
            <PixelSprite sprite={frameFor("小岩石", true, showWinner ? 3 : shaking ? (face % 2 === 0 ? 1 : 2) : "still")} label="小岩石" />
          </div>

          {/* 吧台正面中央的名牌／輪轉框（永遠不遮擋老胡的臉與高腳杯） */}
          <div className="bar-front-slot">
            {phase === "ready" && (
              <div className="bar-plate bar-plate-idle">
                <small>{team.group.name}</small>
                <strong>？</strong>
              </div>
            )}
            {shaking && (
              <div className="bar-plate bar-plate-roll" aria-hidden="true">
                <small>{S.draw.drawing}</small>
                <strong key={face}>{candidate}</strong>
              </div>
            )}
            {pouring && (
              <div className="bar-plate bar-plate-pour" aria-hidden="true">
                <small>{team.group.name}</small>
                <strong>？？？</strong>
              </div>
            )}
            {showWinner && (
              <div className="bar-plate bar-plate-winner" aria-live="polite">
                <small>
                  {team.group.name}
                  {S.draw.repBy}
                </small>
                <strong>{team.winner}</strong>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

const asTeam = (draw: DrawResult): CrystalTeam => ({
  group: GROUPS.find((group) => group.id === draw.group)!,
  mascot: groupMascots[draw.group],
  names: draw.candidates,
  winner: draw.winnerName ?? S.draw.noMember,
});

export function CrystalDraw({
  draw,
  lineup,
  clockOffset,
}: {
  draw: DrawResult;
  lineup: readonly DrawResult[];
  clockOffset: number;
}) {
  const reduce = motionMode() === "reduce";
  const nominated = !!draw.nominated;
  // 推派的代表不播抽籤動畫，直接進入「本題代表到齊」
  const skip = reduce || nominated;
  const [offset] = useState(clockOffset);
  const [phase, setPhase] = useState<CrystalPhase>(() => {
    if (skip) return "landed";
    const elapsed = Date.now() + offset - draw.at;
    return [...DRAW_STOPS].reverse().find((stop) => elapsed >= stop.at)?.phase ?? "shake";
  });
  const [face, setFace] = useState(0);

  useEffect(() => {
    if (skip) return;
    const elapsed = Math.max(0, Date.now() + offset - draw.at);
    const timers: number[] = DRAW_STOPS
      .filter((stop) => stop.at > elapsed)
      .map(({ at, phase: nextPhase, sound }) =>
        window.setTimeout(() => {
          setPhase(nextPhase);
          if (sound) playSound(sound);
        }, at - elapsed),
      );
    if (elapsed < 80) playSound("shaker", 0.9);
    SHAKE_TICKS.forEach((at, index) => {
      if (at > elapsed) {
        timers.push(
          window.setTimeout(() => {
            setFace(index + 1);
            playSound("shaker", 0.78 + (index / SHAKE_TICKS.length) * 0.22);
          }, at - elapsed),
        );
      }
    });
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [offset, draw.at, skip]);

  const ready = phase === "landed" && lineup.length > 0;
  const wasReady = useRef(ready && !(nominated && Date.now() + offset - draw.at < NOMINATED_SOUND_MS));
  useEffect(() => {
    if (ready && !wasReady.current) playSound("fanfare");
    wasReady.current = ready;
  }, [ready]);

  return (
    <main className="crystal-preview quiz-projection" data-phase={ready ? "all" : phase} data-reduce={reduce}>
      <CrystalStage phase={ready ? "all" : phase} team={asTeam(draw)} face={face} teams={lineup.map(asTeam)} />
    </main>
  );
}
