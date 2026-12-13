import { PIXEL_COLORS } from "../components/PixelSprite.tsx";
import { iconRows, type PixelIconName } from "../components/PixelIcon.tsx";
import type { Surface } from "./motion.ts";
import { currentTheme, onThemeChange } from "./theme.ts";
import type { StructureKind } from "../geologist/lines.ts";

/**
 * 岩層背景：整頁後面的像素地層剖面，畫成一張圖放在 body 的背景（--backdrop 變數）。
 * 地層裡有構造（褶皺、斷層…）、依年代嵌著化石、深處散著礦物。
 *
 * - 地層顏色：tokens.css 的 --color-strata-1～5
 * - 淡或濃：INTENSITY（投影明顯、玩家淡、管理很淡，才不會干擾地圖與表格）
 * - 構造：setBackdropStructure("thrust") 換成別的構造（投影每題往下挖時會用）
 * - 地質圖：setBackdropMap(true) 換成「紙本地質圖」（從上往下看的地質圖，總結算用）
 *
 * 只在開頁、換構造、換主題時畫一次，不會一直重畫，投影的舊筆電也跑得動。
 * 只有地質主題有岩層；聖誕主題時拿掉，回到 base.css 的網點底紋。
 */

/** 背景有多明顯：0 = 看不到，1 = 原色 */
const INTENSITY: Record<Surface, number> = {
  screen: 0.32,
  styleguide: 0.42,
  player: 0.24,
  admin: 0.1,
};

/**
 * 構造是照 160 × 90 格的剖面設計的（16:9 投影剛好一格一格對上）。
 * 實際畫的時候依畫面大小決定格數：每格 5～12 個 CSS px，手機直式就畫成高高瘦瘦的一張，
 * 化石才不會被放得太大。
 */
const DESIGN_W = 160;
const DESIGN_H = 90;
/** 每一層的厚度，依序循環 */
const THICK = [6, 4, 7, 3, 5, 8, 4, 6];
const CYCLE = THICK.reduce((a, b) => a + b, 0);

/** 化石依深度（地層年代）出現：淺層新、深層老 */
const FOSSILS: { name: PixelIconName; from: number; to: number }[] = [
  { name: "foram", from: 0, to: 0.4 },
  { name: "shell", from: 0.05, to: 0.45 },
  { name: "ammonite", from: 0.3, to: 0.7 },
  { name: "crinoid", from: 0.45, to: 0.85 },
  { name: "trilobite", from: 0.6, to: 1 },
];
const MINERALS: PixelIconName[] = ["pyrite", "quartz", "calcite", "garnet", "amethyst", "malachite"];

/** 固定的亂數（同一種構造每次畫出來都一樣） */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** 斷層面的高度：左邊下層滑脫面 → 斷坡往上 → 右邊上層滑脫面 */
function faultY(x: number, lo: number, hi: number, x1: number, x2: number) {
  if (x <= x1) return lo;
  if (x >= x2) return hi;
  return lo + ((hi - lo) * (x - x1)) / (x2 - x1);
}

interface Section {
  /** 這一格在原本地層裡的深度（地層座標），用來決定是哪一層 */
  depth: (x: number, y: number) => number;
  /** 這一格是不是斷層線 */
  fault: (x: number, y: number) => boolean;
}

function section(kind: StructureKind): Section {
  const fold = (x: number, amp: number, len: number, phase = 0) => amp * Math.sin((x / len) * Math.PI * 2 + phase);
  switch (kind) {
    case "fold":
      // 背斜、向斜：上下起伏，越往下起伏越大一點
      return {
        depth: (x, y) => y - fold(x, 5 + y * 0.06, 90, 0.6),
        fault: () => false,
      };
    case "faultBendFold": {
      // 上盤沿著斷坡往上推，地層跟著斷層的轉彎彎曲
      const [lo, hi, x1, x2, slip] = [70, 44, 50, 86, 26];
      return {
        depth: (x, y) => {
          const fy = faultY(x - slip, lo, hi, x1, x2);
          return y < fy ? y + (lo - fy) : y;
        },
        fault: (x, y) => Math.abs(y - faultY(x, lo, hi, x1, x2)) < 0.6 && x < x2 + slip + 30,
      };
    }
    case "thrust": {
      // 逆衝斷層：斷層上方整塊往上推，同一層在兩邊重複出現
      const k = 1.1;
      const line = (x: number) => 118 - k * x * 0.55;
      return {
        depth: (x, y) => (y < line(x) ? y + 14 : y),
        fault: (x, y) => Math.abs(y - line(x)) < 0.7,
      };
    }
    case "ramp": {
      // 斷坡（跳階）：下層滑脫面 → 斜坡 → 上層滑脫面，斷層線很清楚
      const [lo, hi, x1, x2, slip] = [64, 30, 62, 92, 14];
      return {
        depth: (x, y) => {
          const fy = faultY(x - slip, lo, hi, x1, x2);
          return y < faultY(x, lo, hi, x1, x2) ? y + (lo - fy) * 0.7 : y;
        },
        fault: (x, y) => Math.abs(y - faultY(x, lo, hi, x1, x2)) < 0.6,
      };
    }
    case "detachment": {
      // 滑脫斷層：上面縮短變形成小褶皺，下面平平的不受影響
      const d = 58;
      return {
        depth: (x, y) => (y < d ? y - fold(x, 4, 36) * (y / d) : y),
        fault: (x, y) => Math.abs(y - d) < 0.6,
      };
    }
  }
}

/** 讀 CSS 變數的實際色碼 */
function cssColor(value: string): string {
  const m = value.match(/^var\((--[\w-]+)\)$/);
  if (!m) return value;
  const v = getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim();
  // 樣式還沒載入時讀不到，先用黑色，不讓背景壞掉
  return /^#[0-9a-f]{6}$/i.test(v) ? v : "#000000";
}

/** 兩個顏色依比例混合（k = 0 是 a，k = 1 是 b） */
function mix(a: string, b: string, k: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("");
}

/**
 * 紙本地質圖：從上往下看的地質圖。地層出露成彎彎的色帶（褶皺），中間被一條斷層錯開，
 * 加上方格線、地層界線和走向傾角符號（T 字）。
 */
function renderMap(k: number, W: number, H: number): string {
  const night = cssColor("var(--color-night)");
  const paper = cssColor("var(--color-paper)");
  const ink = mix(night, cssColor("var(--color-ink)"), Math.min(1, k * 1.2));
  const grid = mix(night, paper, k * 0.45);
  // 地質圖比剖面淡一點：總結算上面還有排行榜要看清楚
  const units = [1, 2, 3, 4, 5].map((n) => mix(night, mix(cssColor(`var(--color-strata-${n})`), paper, 0.2), k * 0.7));
  const ox = Math.round((DESIGN_W - W) / 2);
  const oy = Math.max(0, Math.round((DESIGN_H - H) / 2));
  // 斷層：斜斜的一條線，右邊的地層整塊錯開
  const faultX = (y: number) => 96 - 0.45 * y;
  const unitAt = (x: number, y: number) => {
    const X = x + ox;
    const Y = y + oy;
    const g = X * 0.5 + 9 * Math.sin(Y / 13) + 5 * Math.sin((X + Y) / 21) + (X > faultX(Y) ? 7 : 0);
    return Math.floor(g / 6);
  };
  const cells: string[][] = [];
  for (let y = 0; y < H; y++) {
    const r: string[] = [];
    for (let x = 0; x < W; x++) {
      const u = unitAt(x, y);
      let c = units[((u % units.length) + units.length) % units.length];
      // 地層界線：右邊或下面那格是別的地層
      if (unitAt(x + 1, y) !== u || unitAt(x, y + 1) !== u) c = ink;
      // 方格線（每 20 格一條虛線）
      else if (((x + ox) % 20 === 0 && y % 2 === 0) || ((y + oy) % 20 === 0 && x % 2 === 0)) c = grid;
      if (Math.abs(x + ox - faultX(y + oy)) < 0.7) c = ink;
      r.push(c);
    }
    cells.push(r);
  }
  // 走向傾角符號：一條短線（走向）加一小段垂直的線（傾向）
  const rand = rng(4242);
  const n = Math.max(3, Math.round((10 * W * H) / (DESIGN_W * DESIGN_H)));
  for (let i = 0; i < n; i++) {
    const cx = 3 + Math.floor(rand() * (W - 6));
    const cy = 3 + Math.floor(rand() * (H - 6));
    const vertical = rand() < 0.5;
    for (let d = -2; d <= 2; d++) {
      const [x, y] = vertical ? [cx, cy + d] : [cx + d, cy];
      cells[y][x] = ink;
    }
    const [tx, ty] = vertical ? [cx + 1, cy] : [cx, cy + 1];
    cells[ty][tx] = ink;
  }
  const paths = new Map<string, string>();
  cells.forEach((r, y) => {
    let x = 0;
    while (x < W) {
      let end = x + 1;
      while (end < W && r[end] === r[x]) end++;
      paths.set(r[x], (paths.get(r[x]) ?? "") + `M${x} ${y}h${end - x}v1h${x - end}z`);
      x = end;
    }
  });
  const body = [...paths].map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" shape-rendering="crispEdges">${body}</svg>`;
}

function render(kind: StructureKind, k: number, W: number, H: number): string {
  const night = cssColor("var(--color-night)");
  const ink = mix(night, cssColor("var(--color-ink)"), Math.min(1, k * 1.6));
  const strata = [1, 2, 3, 4, 5].map((n) => mix(night, cssColor(`var(--color-strata-${n})`), k));
  const base = section(kind);
  // 把畫面的格子對到設計剖面的中間
  const ox = Math.round((DESIGN_W - W) / 2);
  const oy = Math.max(0, Math.round((DESIGN_H - H) / 2));
  const sec: Section = {
    depth: (x, y) => base.depth(x + ox, y + oy),
    fault: (x, y) => base.fault(x + ox, y + oy),
  };

  // 先算每一格的顏色
  const cells: string[][] = [];
  for (let y = 0; y < H; y++) {
    const r: string[] = [];
    for (let x = 0; x < W; x++) {
      if (sec.fault(x, y)) {
        r.push(ink);
        continue;
      }
      let z = ((Math.floor(sec.depth(x, y)) % CYCLE) + CYCLE) % CYCLE;
      let layer = 0;
      while (z >= THICK[layer]) z -= THICK[layer++];
      // 每層的顏色依序輪替；層與層之間有一條細細的層理線
      r.push(z === 0 && layer % 2 === 0 ? ink : strata[layer % strata.length]);
    }
    cells.push(r);
  }

  // 再把化石、礦物印上去
  const rand = rng(kind.length * 7919 + 17);
  const stamp = (name: PixelIconName, cx: number, cy: number) => {
    iconRows(name).forEach((row, dy) =>
      [...row].forEach((c, dx) => {
        const color = PIXEL_COLORS[c];
        const x = cx + dx;
        const y = cy + dy;
        if (!color || c === "#" || x >= W || y >= H || sec.fault(x, y)) return;
        cells[y][x] = mix(night, cssColor(color), k * 0.9);
      }),
    );
  };
  const many = (n: number) => Math.max(2, Math.round((n * W * H) / (DESIGN_W * DESIGN_H)));
  for (let i = 0; i < many(14); i++) {
    const f = FOSSILS[Math.floor(rand() * FOSSILS.length)];
    const y = Math.floor((f.from + rand() * (f.to - f.from)) * (H - 12));
    stamp(f.name, Math.floor(rand() * (W - 12)), y);
  }
  for (let i = 0; i < many(7); i++) {
    stamp(MINERALS[Math.floor(rand() * MINERALS.length)], Math.floor(rand() * (W - 12)), Math.floor((0.5 + rand() * 0.45) * (H - 12)));
  }

  // 同一行連續同色的格子合成一個長方形，依顏色分組成路徑
  const paths = new Map<string, string>();
  cells.forEach((r, y) => {
    let x = 0;
    while (x < W) {
      let end = x + 1;
      while (end < W && r[end] === r[x]) end++;
      paths.set(r[x], (paths.get(r[x]) ?? "") + `M${x} ${y}h${end - x}v1h${x - end}z`);
      x = end;
    }
  });
  const body = [...paths].map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" shape-rendering="crispEdges">${body}</svg>`;
}

let current: { kind: StructureKind; k: number; map: boolean } = { kind: "fold", k: INTENSITY.player, map: false };
let lastKey = "";

function paint() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cell = Math.min(12, Math.max(5, Math.round(Math.max(vw, vh) / DESIGN_W)));
  const W = Math.ceil(vw / cell);
  const H = Math.ceil(vh / cell);
  const root = document.documentElement.style;
  // 岩層只屬於地質主題；聖誕主題拿掉，回到網點底紋（顏色跟著聖誕配色）
  if (currentTheme() !== "geology") {
    lastKey = "";
    root.removeProperty("--backdrop");
    root.removeProperty("--backdrop-size");
    return;
  }
  // 顏色是從 CSS 讀的，主題也放進 key：換回地質主題時一定重畫
  const key = `${currentTheme()}|${current.map ? "map" : current.kind}|${current.k}|${W}|${H}|${cell}`;
  if (key === lastKey) return;
  lastKey = key;
  const svg = current.map ? renderMap(current.k, W, H) : render(current.kind, current.k, W, H);
  root.setProperty("--backdrop", `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  root.setProperty("--backdrop-size", `${W * cell}px ${H * cell}px`);
}

/** 開頁時呼叫一次 */
export function initBackdrop(surface: Surface) {
  current = { kind: "fold", k: INTENSITY[surface], map: false };
  paint();
  onThemeChange(paint);
  // 視窗大小變了（轉橫、拉視窗）才重畫，等使用者停下來再畫
  let t: ReturnType<typeof setTimeout> | undefined;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(paint, 250);
  });
}

/** 換成另一種構造（例如投影每往下挖一層） */
export function setBackdropStructure(kind: StructureKind) {
  if (kind === current.kind) return;
  current = { ...current, kind };
  paint();
}

/** 調整背景濃淡（例如玩家作答時調淡，0～1） */
export function setBackdropIntensity(k: number) {
  if (k === current.k) return;
  current = { ...current, k };
  paint();
}

/** 換成紙本地質圖（true）或換回地層剖面（false） */
export function setBackdropMap(on: boolean) {
  if (on === current.map) return;
  current = { ...current, map: on };
  paint();
}
