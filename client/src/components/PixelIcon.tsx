/**
 * 像素圖示：每個圖示都是一張「文字格子圖」，一個字元 = 一個像素點。
 *
 *   #  主色（跟著文字顏色 currentColor，或用 style={{ color: ... }} 指定）
 *   o  黑色外框（--color-ink）
 *   *  亮點（--color-paper）
 *   .  透明
 *
 * 美編想改圖案：直接改下面 ICONS 裡的格子就好，每一行的字數要一樣。
 * 想加新圖示：在 ICONS 加一個名字和格子，就能用 <PixelIcon name="新名字" />。
 * 這些圖示全部是自己畫的，沒有授權問題。
 *
 * 用法：<PixelIcon name="pin" scale={3} label="你的落點" />
 * - scale：一個像素點畫成幾個 CSS px（預設 2）。用整數才會銳利。
 * - label：有填才會被螢幕閱讀器念出來；純裝飾的圖示不用填。
 */
const ICONS = {
  pin: [
    "..oooooooo..",
    ".o########o.",
    "o##**######o",
    "o#*########o",
    "o##########o",
    "o##########o",
    "o##########o",
    ".o########o.",
    "..o######o..",
    "...o####o...",
    "....o##o....",
    ".....oo.....",
  ],
  star: [
    ".....oo.....",
    "....o##o....",
    "....o##o....",
    ".ooo#**#ooo.",
    "o##########o",
    ".o########o.",
    "..o######o..",
    "..o######o..",
    ".o###oo###o.",
    ".o##o..o##o.",
    "o##o....o##o",
    "ooo......ooo",
  ],
  dot: [
    "oooooooo",
    "o######o",
    "o#*####o",
    "o######o",
    "o######o",
    "o######o",
    "o######o",
    "oooooooo",
  ],
  check: [
    ".........ooo",
    "........o##o",
    ".......o##o.",
    "oo....o##o..",
    "o#o..o##o...",
    "o##oo##o....",
    ".o####o.....",
    "..o##o......",
    "...oo.......",
  ],
  cross: [
    "oo......oo",
    "o#o....o#o",
    ".o#o..o#o.",
    "..o#oo#o..",
    "...o##o...",
    "...o##o...",
    "..o#oo#o..",
    ".o#o..o#o.",
    "o#o....o#o",
    "oo......oo",
  ],
  signal: [
    "..........##",
    "..........##",
    ".......##.##",
    ".......##.##",
    "....##.##.##",
    "....##.##.##",
    ".##.##.##.##",
    ".##.##.##.##",
  ],
  clock: [
    "...oooooo...",
    "..o######o..",
    ".o###o####o.",
    "o####o#####o",
    "o####o#####o",
    "o####ooo###o",
    "o##########o",
    "o##########o",
    ".o########o.",
    "..o######o..",
    "...oooooo...",
  ],
  camera: [
    "...oooo.....",
    "..o####o....",
    "oooooooooooo",
    "o##########o",
    "o###oooo###o",
    "o##o**##o##o",
    "o##o*###o##o",
    "o###oooo###o",
    "o##########o",
    "oooooooooooo",
  ],
  medal: [
    "oo......oo",
    "o#o....o#o",
    ".o#o..o#o.",
    "..o#oo#o..",
    "..oooooo..",
    ".o######o.",
    "o##*#####o",
    "o#*######o",
    "o########o",
    ".o######o.",
    "..oooooo..",
  ],
  bullet: [
    "..oo..",
    ".o##o.",
    ".o*#o.",
    "o#*##o",
    "o####o",
    "o####o",
    "o####o",
    "oooooo",
    "o####o",
    "o####o",
    "oooooo",
  ],
  flash: [
    ".......oo.......",
    "......o##o......",
    "..oo..o##o..oo..",
    "..o#oo####oo#o..",
    "...o########o...",
    ".oo##########oo.",
    "o######**######o",
    "o#####****#####o",
    "o#####****#####o",
    "o######**######o",
    ".oo##########oo.",
    "...o########o...",
    "..o#oo####oo#o..",
    "..oo..o##o..oo..",
    "......o##o......",
    ".......oo.......",
  ],
} satisfies Record<string, string[]>;

export type PixelIconName = keyof typeof ICONS;
export const PIXEL_ICON_NAMES = Object.keys(ICONS) as PixelIconName[];

const FILL: Record<string, string> = {
  "#": "currentColor",
  o: "var(--color-ink)",
  "*": "var(--color-paper)",
};

/** 把格子轉成 SVG 路徑：同一行連續同色的格子合成一個長方形，每種顏色一條路徑 */
function toPaths(rows: string[]) {
  const d: Record<string, string> = {};
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === c) end++;
      if (FILL[c]) d[c] = (d[c] ?? "") + `M${x} ${y}h${end - x}v1h${x - end}z`;
      x = end;
    }
  });
  return d;
}

const CACHE = new Map<PixelIconName, { w: number; h: number; d: Record<string, string> }>();
function sprite(name: PixelIconName) {
  let s = CACHE.get(name);
  if (!s) {
    const rows = ICONS[name];
    s = { w: Math.max(...rows.map((r) => r.length)), h: rows.length, d: toPaths(rows) };
    CACHE.set(name, s);
  }
  return s;
}

export function PixelIcon({
  name,
  scale = 2,
  label,
  className,
  style,
}: {
  name: PixelIconName;
  scale?: number;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const { w, h, d } = sprite(name);
  return (
    <svg
      className={`pixel-icon ${className ?? ""}`}
      viewBox={`0 0 ${w} ${h}`}
      width={w * scale}
      height={h * scale}
      style={style}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {Object.entries(d).map(([c, path]) => (
        // 用 style 而不是 fill 屬性：SVG 屬性裡不能寫 var(--…)
        <path key={c} d={path} style={{ fill: FILL[c] }} />
      ))}
    </svg>
  );
}
