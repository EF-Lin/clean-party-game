import { useEffect, useState } from "react";
import { motionMode } from "../theme/motion.ts";
import { useTheme } from "../theme/theme.ts";
import { PixelSprite, toSprite, type SpriteData } from "./PixelSprite.tsx";

/**
 * 主角「老胡」：系上即將退休的構造地質學家兼地球物理學家（本人同意入鏡）。
 * 黃色安全帽、卷卷的頭髮、藍色外套、黑色長褲，總是笑咪咪，手拿尖頭地質鎚，走路超快（會有殘影）。
 *
 * 動作（action）：
 * - idle   待機：輕輕上下呼吸
 * - talk   說話：嘴巴一開一合（搭配 DialogBox 對話框）
 * - hammer 敲地質鎚：舉起、敲下
 * - cheer  歡呼：雙手舉高
 * - walk   快走：腳步交替，後面拖著殘影
 * - wave   揮手：左手舉高左右搖（片尾退休彩蛋）
 *
 * 帽子（hat）：hard 黃色安全帽（地質主題）、santa 聖誕帽（聖誕主題）。不指定就跟著目前的主題。
 *
 * 美編想改造型：改下面 BASE 的格子（16 格寬、24 格高），顏色字元見 PixelSprite.tsx 的 PIXEL_COLORS。
 * 地質鎚、手臂的位置在各動作的函式裡（座標是加了左右各 3 格留白之後的位置）。
 */
export type GeologistAction = "idle" | "talk" | "hammer" | "cheer" | "walk" | "wave";
export type GeologistHat = "hard" | "santa";

/* 站姿（16 × 24） */
const BASE = [
  "....oooooooo....",
  "...oyyyyyyyyo...",
  "..oyy*yyyyyyyo..",
  ".ooYYYYYYYYYYoo.",
  ".ohohhhhhhhhoho.",
  "ohhssossssosshho",
  "ohssosossosossho",
  "ohsSssssssssSsho",
  ".osssossssossso.",
  "..osssoooossso..",
  "...ooSSSSSSoo...",
  "..obbbbbbbbbbo..",
  ".obbBbbbbbbBbbo.",
  "obbbBbbbbbbBbbbo",
  "osbbBbbbbbbBbbso",
  "osSbBbbbbbbBbSso",
  "..oobbbbbbbboo..",
  "...okkkkkkkko...",
  "...okkkookkko...",
  "...okkkookkko...",
  "...okkkookkko...",
  "...okkkookkko...",
  "..ooooo..ooooo..",
  "................",
];

/** 聖誕帽：換掉 BASE 最上面 4 行（安全帽），帽尖往右垂、掛著白色毛球 */
const SANTA_HAT = [
  "....oooooo..ooo.",
  "...orrrrrroo***o",
  "..orrrrrrrmmo*o.",
  ".oo**********oo.",
];

/** 這次要畫的站姿（換帽子時換掉） */
let base = BASE;

/** 左右各留 3 格給地質鎚和舉起的手 */
const PAD = 3;
const W = BASE[0].length + PAD * 2;
const H = BASE.length;

type Grid = string[][];
const grid = (): Grid => base.map((r) => [..."...", ...r, ..."..."]);
const set = (g: Grid, x: number, y: number, c: string) => {
  if (y >= 0 && y < H && x >= 0 && x < W) g[y][x] = c;
};
const row = (g: Grid, x: number, y: number, s: string) => [...s].forEach((c, i) => c !== " " && set(g, x + i, y, c));
const done = (g: Grid) => g.map((r) => r.join(""));
/** 整個人往下沉一格（呼吸、走路的起伏） */
const bob = (rows: string[]) => ["".padEnd(W, "."), ...rows.slice(0, -1)];

/** 地質鎚垂在右手邊（鎚頭朝下） */
function holdHammer(g: Grid) {
  for (let y = 13; y <= 19; y++) {
    set(g, 18, y, "w");
    set(g, 19, y, "o");
  }
  row(g, 15, 20, "oggggGo");
  row(g, 16, 21, "ooooo");
}

/** 舉起地質鎚（鎚頭在右上） */
function raiseHammer(g: Grid) {
  row(g, 17, 13, "bo");
  row(g, 17, 12, "sw");
  row(g, 18, 11, "wo");
  row(g, 18, 10, "wo");
  row(g, 19, 9, "wo");
  row(g, 19, 8, "wo");
  row(g, 17, 6, "ooooo");
  row(g, 17, 7, "oggGo");
  row(g, 17, 5, " ooo");
}

/** 敲下地質鎚（鎚頭在右下，前面冒出火花） */
function strikeHammer(g: Grid) {
  row(g, 18, 15, "wo");
  row(g, 19, 16, "wo");
  row(g, 19, 17, "owo");
  row(g, 18, 18, "ooooo");
  row(g, 18, 19, "ogggo");
  row(g, 18, 20, "ooooo");
  row(g, 17, 21, "*.*");
  row(g, 20, 22, "*");
}

/** 左手：從肩膀斜斜往外、往上舉到頭的旁邊（右手左右對稱） */
const LEFT_ARM: [number, string][] = [
  [2, " oo "], // 手掌上緣
  [3, "osso"], // 手掌
  [4, "osso"],
  [5, "obbo"], // 袖子
  [6, "obbo"],
  [7, "obbo"],
  [8, "obbo"],
  [9, "obbo"],
  [10, "obbo"],
  [11, " obbbb"], // 手肘往內接到肩膀
  [12, "  oob"], // 袖子下緣、接進外套
];

/** 原本垂在身體某一側的手換成外套（left = 畫面左邊那隻） */
function hideArm(g: Grid, left: boolean) {
  const [a, b] = left ? [PAD + 1, PAD + 2] : [PAD + 14, PAD + 13];
  set(g, a, 14, "b");
  set(g, a, 15, "b");
  set(g, b, 15, "b");
}

/** 雙手舉高歡呼 */
function cheerArms(g: Grid) {
  hideArm(g, true);
  hideArm(g, false);
  for (const [y, s] of LEFT_ARM) {
    row(g, 0, y, s);
    row(g, W - s.length, y, [...s].reverse().join(""));
  }
}

/** 揮手：只舉左手，右手照樣拿著地質鎚；tilt 時手掌往頭的方向擺一格 */
function waveArm(tilt: boolean) {
  return (g: Grid) => {
    hideArm(g, true);
    for (const [y, s] of LEFT_ARM) row(g, 0, y, tilt && y <= 6 ? " " + s : s);
  };
}

/** 說話：嘴巴張開 */
function openMouth(g: Grid) {
  row(g, PAD + 6, 9, "omm");
}

/** 快走：雙腳張開 */
function stride(g: Grid) {
  for (let y = 18; y <= 21; y++) row(g, PAD, y, "..okkko..okkko..");
  row(g, PAD, 22, ".ooooo....ooooo.");
}

function frame(...steps: ((g: Grid) => void)[]) {
  const g = grid();
  steps.forEach((f) => f(g));
  return done(g);
}

/** 用目前的 base 算出每個動作的格子圖與每格停留時間（毫秒） */
function buildFrames(): Record<GeologistAction, { rows: string[][]; ms: number }> {
  const stand = frame(holdHammer);
  return {
    idle: { rows: [stand, bob(stand)], ms: 600 },
    talk: { rows: [stand, frame(holdHammer, openMouth)], ms: 160 },
    hammer: { rows: [frame(raiseHammer), frame(strikeHammer)], ms: 240 },
    cheer: { rows: [frame(cheerArms), bob(frame(cheerArms))], ms: 260 },
    walk: { rows: [frame(holdHammer, stride), bob(stand)], ms: 110 },
    wave: { rows: [frame(holdHammer, waveArm(false)), frame(holdHammer, waveArm(true))], ms: 280 },
  };
}

function buildSprites(head: string[]) {
  base = [...head, ...BASE.slice(head.length)];
  const frames = buildFrames();
  base = BASE;
  return Object.fromEntries(Object.entries(frames).map(([k, v]) => [k, v.rows.map(toSprite)])) as Record<
    GeologistAction,
    SpriteData[]
  >;
}

const FRAMES = buildFrames();
const SPRITES: Record<GeologistHat, Record<GeologistAction, SpriteData[]>> = {
  hard: buildSprites(BASE.slice(0, 4)),
  santa: buildSprites(SANTA_HAT),
};

/** 對話框頭像：只取頭的部分 [x, y, 寬, 高] */
export const PORTRAIT_CROP: [number, number, number, number] = [PAD, 0, 16, 12];
export const portraitSprite = (hat: GeologistHat) => SPRITES[hat].talk[0];

/** 依目前主題決定帽子 */
export function useHat(hat?: GeologistHat): GeologistHat {
  const theme = useTheme();
  return hat ?? (theme === "christmas" ? "santa" : "hard");
}

export function Geologist({
  action = "idle",
  scale = 4,
  flip = false,
  frame,
  hat,
  className,
}: {
  action?: GeologistAction;
  scale?: number;
  /** 面向左邊 */
  flip?: boolean;
  /** 指定畫第幾格（例如敲晶洞時跟著音效敲）；不給就自己依節奏輪播 */
  frame?: number;
  /** 帽子；不給就跟著主題（地質＝安全帽、聖誕＝聖誕帽） */
  hat?: GeologistHat;
  className?: string;
}) {
  const frames = SPRITES[useHat(hat)][action];
  const [auto, setI] = useState(0);
  const still = motionMode() === "reduce";
  const i = frame ?? auto;

  useEffect(() => {
    setI(0);
    if (still || frame !== undefined) return;
    const t = setInterval(() => setI((n) => (n + 1) % frames.length), FRAMES[action].ms);
    return () => clearInterval(t);
  }, [action, frames.length, still, frame === undefined]);

  const sprite = frames[i % frames.length];
  return (
    <span
      className={`geologist geologist-${action} ${flip ? "flip" : ""} ${className ?? ""}`}
      style={{ "--scale": `${scale}px` } as React.CSSProperties}
      role="img"
      aria-label="老胡"
    >
      {/* 快走時後面拖著兩個殘影 */}
      {action === "walk" && !still && (
        <>
          <PixelSprite sprite={frames[(i + 1) % frames.length]} scale={scale} className="geologist-ghost ghost-2" />
          <PixelSprite sprite={sprite} scale={scale} className="geologist-ghost ghost-1" />
        </>
      )}
      <PixelSprite sprite={sprite} scale={scale} />
    </span>
  );
}
