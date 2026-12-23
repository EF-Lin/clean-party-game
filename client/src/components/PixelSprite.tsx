/**
 * 像素圖的共用畫法：一張「文字格子圖」，一個字元 = 一個像素點，每個字元代表一種顏色。
 * 圖示（PixelIcon）、老胡（Geologist）、岩層背景裡的化石都用這套顏色字元。
 *
 * 想換某個顏色：改下面 PIXEL_COLORS 的色碼就好，所有用到那個字元的圖都會一起變。
 * 想加新顏色：挑一個還沒用過的字元，加一行。
 */
export const PIXEL_COLORS: Record<string, string> = {
  /* ───── 跟著主題變的顏色 ───── */
  "#": "currentColor", // 主色：跟著文字顏色，或用 style={{ color }} 指定
  o: "var(--color-ink)", // 黑色外框
  "*": "var(--color-paper)", // 亮點、白色
  y: "var(--color-signal)", // 黃色（安全帽、野帳本封面）
  Y: "var(--color-signal-lo)", // 深黃（安全帽帽沿、陰影）

  /* ───── 老胡 ───── */
  b: "#3f7fd0", // 藍色外套
  B: "#2a5596", // 外套的陰影
  k: "#22282d", // 黑色長褲
  s: "#f0c49a", // 皮膚
  S: "#c8946a", // 皮膚陰影
  h: "#4a3a30", // 卷卷的頭髮
  D: "#2d496b", // 深藍外套
  F: "#233855", // 深藍外套的陰影
  H: "#484952", // 黑灰髮
  Z: "#65778b", // 拉鍊

  /* ───── 工具與礦物 ───── */
  g: "#9aa5ab", // 金屬（地質鎚頭、儀器）
  G: "#5d686e", // 深色金屬
  w: "#8a5a34", // 木頭（鎚柄、標本箱）
  W: "#5e3b20", // 深色木頭
  r: "#d9534f", // 紅色（指北針、石榴子石）
  m: "#8e2b2b", // 深紅
  a: "#d8b440", // 黃鐵礦的金色
  A: "#9c7a1c", // 黃鐵礦的陰影
  q: "#e8f4f6", // 石英、方解石（透明白）
  c: "#9fd4e0", // 淡藍（玻璃、水晶的反光）
  e: "#5aa86a", // 綠色（GPS 螢幕、孔雀石）
  L: "#c8fa32", // 傾斜儀的黃綠色水平泡
  p: "#9b6bd3", // 紫水晶

  /* ───── 晶洞（抽人動畫） ───── */
  n: "#8a7f72", // 岩石外殼
  N: "#5f564c", // 岩石陰影
  u: "#b0a596", // 岩石亮面
  x: "var(--c, var(--color-signal))", // 晶洞裡的水晶：組別色
  X: "color-mix(in srgb, var(--c, var(--color-signal)) 55%, #000)", // 水晶的暗面

  /* ───── 營地 ───── */
  j: "#ec8068", // 帳篷正面的亮邊

  /* ───── 化石 ───── */
  t: "#c9b28a", // 化石的淺褐色
  T: "#8f7a55", // 化石的深褐色
};

export interface SpriteData {
  w: number;
  h: number;
  /** 每種顏色字元一條 SVG 路徑 */
  d: Record<string, string>;
}

/** 把格子轉成 SVG 路徑：同一行連續同色的格子合成一個長方形 */
export function toSprite(rows: readonly string[]): SpriteData {
  const d: Record<string, string> = {};
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === c) end++;
      if (PIXEL_COLORS[c]) d[c] = (d[c] ?? "") + `M${x} ${y}h${end - x}v1h${x - end}z`;
      x = end;
    }
  });
  if (import.meta.env.DEV && rows.some((r) => r.length !== rows[0].length)) {
    console.warn("像素圖每一行的字數不一樣：", rows);
  }
  return { w: Math.max(...rows.map((r) => r.length)), h: rows.length, d };
}

/**
 * 畫一張像素圖。
 * - sprite：toSprite() 的結果（先算好、重複使用）
 * - scale：一個像素點畫成幾個 CSS px（整數才會銳利）
 * - crop：只畫其中一塊 [x, y, 寬, 高]，例如只畫老胡的頭當對話框頭像
 */
export function PixelSprite({
  sprite,
  scale = 2,
  crop,
  label,
  className,
  style,
}: {
  sprite: SpriteData;
  scale?: number;
  crop?: [number, number, number, number];
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [x, y, w, h] = crop ?? [0, 0, sprite.w, sprite.h];
  return (
    <svg
      className={`pixel-icon ${className ?? ""}`}
      viewBox={`${x} ${y} ${w} ${h}`}
      width={w * scale}
      height={h * scale}
      style={style}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {Object.entries(sprite.d).map(([c, path]) => (
        // 用 style 而不是 fill 屬性：SVG 屬性裡不能寫 var(--…)
        <path key={c} d={path} style={{ fill: PIXEL_COLORS[c] }} />
      ))}
    </svg>
  );
}

/** 讀 CSS 變數的實際色碼（data URL 的圖片裡不能用 var(--…)） */
function resolveColor(value: string): string {
  const m = value.match(/^var\((--[\w-]+)/);
  if (!m) return value;
  const v = getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim();
  return v || "#000";
}

/**
 * 把格子圖轉成 SVG 的 data URL，讓 CSS 可以當背景圖用（例如排行榜名次旁的海灘球）。
 * colors 可以覆蓋某些字元的顏色，例如 { "#": "#ffd24a" }。
 */
export function spriteDataUrl(rows: readonly string[], colors: Record<string, string> = {}): string {
  const sprite = toSprite(rows);
  const body = Object.entries(sprite.d)
    .map(([c, d]) => `<path fill="${resolveColor(colors[c] ?? PIXEL_COLORS[c])}" d="${d}"/>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sprite.w} ${sprite.h}" shape-rendering="crispEdges">${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
