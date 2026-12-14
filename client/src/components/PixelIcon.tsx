import { PixelSprite, toSprite, type SpriteData } from "./PixelSprite.tsx";

/**
 * 像素圖示：每個圖示都是一張「文字格子圖」，一個字元 = 一個像素點。
 * 每個字元代表什麼顏色，寫在 PixelSprite.tsx 的 PIXEL_COLORS（例如 # 主色、o 黑框、* 亮點、y 黃色）。
 *
 * 美編想改圖案：直接改下面 ICONS 裡的格子就好，每一行的字數要一樣。
 * 想加新圖示：在 ICONS 加一個名字和格子，就能用 <PixelIcon name="新名字" />。
 * 這些圖示全部是自己畫的，沒有授權問題。
 *
 * 用法：<PixelIcon name="hammer" scale={3} label="地質鎚" />
 * - scale：一個像素點畫成幾個 CSS px（預設 2）。用整數才會銳利。
 * - label：有填才會被螢幕閱讀器念出來；純裝飾的圖示不用填。
 */

/** 畫一個圓形的像素圖：圓圈外框用 o，裡面每一格用 fill(x, y) 決定（x、y 是 -1～1） */
function disc(size: number, fill: (x: number, y: number) => string): string[] {
  const r = size / 2;
  const rows: string[] = [];
  for (let y = 0; y < size; y++) {
    let row = "";
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - r;
      const dy = y + 0.5 - r;
      const d = Math.hypot(dx, dy);
      if (d > r) row += ".";
      else if (d > r - 1.2) row += "o";
      else row += fill(dx / (r - 1), dy / (r - 1));
    }
    rows.push(row);
  }
  return rows;
}

/** 震源機制解（海灘球）：# 是壓縮象限（塗色），* 是伸張象限（白色） */
const beachball = (kind: "reverse" | "normal" | "strike") =>
  disc(12, (x, y) => {
    if (kind === "strike") return (x < 0) !== (y < 0) ? "#" : "*";
    // 兩條節面畫成彎的弧線：中間那一塊
    const inside = Math.abs(x) < 0.45 * Math.sqrt(1.2 - y * y);
    if (kind === "reverse") return inside ? "#" : "*";
    return inside ? "*" : "#";
  });

/** 赤平投影網：外圈 + 兩條大圓弧 */
const stereonet = disc(12, (x, y) => {
  const arc1 = 0.55 * Math.sqrt(Math.max(0, 1 - y * y));
  const arc2 = -0.25 * Math.sqrt(Math.max(0, 1 - y * y));
  if (Math.abs(x - arc1) < 0.16 || Math.abs(x - arc2) < 0.16) return "#";
  if (Math.abs(y) < 0.08 || Math.abs(x) < 0.08) return "o";
  return "*";
});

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
  /* ───── 地質工具 ───── */
  hammer: [
    "...ooooooooo",
    ".oogggggggGo",
    "oggggggggGGo",
    ".ooooowoooo.",
    ".....owo....",
    ".....owo....",
    ".....owo....",
    ".....owo....",
    ".....owo....",
    ".....owo....",
    ".....oyo....",
    ".....ooo....",
  ],
  compass: [
    "...oooooo...",
    "..o******o..",
    ".o***rr***o.",
    "o****rr****o",
    "o****rr****o",
    "o****oo****o",
    "o****gg****o",
    "o****gg****o",
    ".o***gg***o.",
    "..o******o..",
    "...oooooo...",
  ],
  lens: [
    "..oooo......",
    ".occcco.....",
    "occ**cco....",
    "oc*cccco....",
    "occcccco....",
    ".occcco.....",
    "..oooogo....",
    "......ogo...",
    ".......owo..",
    "........owo.",
    ".........owo",
    "..........oo",
  ],
  acid: [
    "..oooo..",
    "..orro..",
    "..oooo..",
    "...oo...",
    "..o**o..",
    ".o*cc*o.",
    "o*cccc*o",
    "occcccco",
    "oc*cccco",
    "occcccco",
    ".occcco.",
    "..oooo..",
  ],
  gps: [
    "..o.....",
    "..o.....",
    ".oooooo.",
    "oGGGGGGo",
    "oGeeeeGo",
    "oGe*eeGo",
    "oGeeeeGo",
    "oGGGGGGo",
    "oGgGgGGo",
    "oGGgGgGo",
    "oGGGGGGo",
    ".oooooo.",
  ],
  notebook: [
    "oooooooooo",
    "oyyyyyyyyo",
    "oyoooooyyo",
    "oyo***oyyo",
    "oyoooooyyo",
    "oyyyyyyyyo",
    "oyyyyyyyyo",
    "oyyyyyyyyo",
    "oYYYYYYYYo",
    "oyyyyyyyyo",
    "oYYYYYYYYo",
    "oooooooooo",
  ],
  clinometer: [
    ".ooooooooooooooo...",
    "oqGqqqGqGqGqqqGqo..",
    "ogqqGqqqqqqqGqqgo..",
    "oqqGqqoooooqqGqoyy.",
    "ogqqqokqgqqoqqqgogy",
    "oqGqoqkoqqqqoqGoyy.",
    "ogqqogqoyqqGoqqgo..",
    "oqGqoqqqqrqqoqGgo..",
    "ogqqqoqqgqroqeLLo..",
    "oqGgqqoooooqeLqLo..",
    "oggggggggggggeego..",
    ".ooooooooooooooo...",
  ],
  headlamp: [
    "....oooo....",
    "..oo****oo..",
    "oo*yyyyyy*oo",
    "o*yyy**yyy*o",
    "oo*yyyyyy*oo",
    "..oo****oo..",
    "....oooo....",
  ],
  specimenBox: [
    "oooooooooooo",
    "owwwwwwwwwwo",
    "oooooooooooo",
    "owwwwyywwwwo",
    "owwwwyywwwwo",
    "owwwwwwwwwwo",
    "owwwwwwwwwwo",
    "oWWWWWWWWWWo",
    "oooooooooooo",
  ],
  seismogram: [
    ".....#......",
    ".....##.....",
    "...#.##.#...",
    "##.#####.###",
    "..#.##.##...",
    ".....##.....",
    "......#.....",
  ],
  stereonet,
  beachballReverse: beachball("reverse"),
  beachballNormal: beachball("normal"),
  beachballStrike: beachball("strike"),

  /* ───── 礦物 ───── */
  pyrite: [
    "...ooooooo",
    "..o**aaaoo",
    ".oooooooAo",
    ".oaaaaaoAo",
    ".oaaa*aoAo",
    ".oaaaaaoAo",
    ".oaaaaaoAo",
    ".oaaaaaoo.",
    ".ooooooo..",
  ],
  quartz: [
    ".....oo.....",
    "....oqqo....",
    "...oqqcco...",
    "..oqqqccgo..",
    ".oqqqqccgGo.",
    "oqqqccccggGo",
    "oqccqqqqcGGo",
    "oqqcqqqqcGGo",
    "oqqcqcqqcGGo",
    "oqqcqqqqcGGo",
    "oqqcqqqqcGGo",
    "oqqcqqqqcGGo",
    ".oogccccgoo.",
    "...oooooo...",
  ],
  amethyst: [
    "...oo...",
    "..op*o..",
    ".opppmo.",
    "op*ppmmo",
    "opppppmo",
    "op*ppmmo",
    "opppppmo",
    "oooooooo",
  ],
  calcite: [
    "....oooooooo",
    "...oqqqqqqo.",
    "..oq*qqqqo..",
    ".oqqqqqqo...",
    "oooooooo....",
  ],
  garnet: [
    "..oooo..",
    ".orrrro.",
    "or*rrrro",
    "orrrrrro",
    "ormrrmro",
    "ormmmmro",
    ".ommmmo.",
    "..oooo..",
  ],
  malachite: [
    "..oooooo..",
    ".oeeeeeeo.",
    "oe*eGeeeeo",
    "oeeGeeGeeo",
    "oeGeeGeeeo",
    ".oeeeeeeo.",
    "..oooooo..",
  ],

  /* ───── 化石 ───── */
  trilobite: [
    "..oooooo..",
    ".otTttTto.",
    "otttttttto",
    "oTotTTtoTo",
    ".otTttTto.",
    "oTotTTtoTo",
    ".otTttTto.",
    "oTotTTtoTo",
    ".otTttTto.",
    "..otTTto..",
    "...otto...",
    "....oo....",
  ],
  ammonite: [
    "..oooooo..",
    ".otTtTtTo.",
    "oToooooTto",
    "otottTtoTo",
    "oToTootoTo",
    "ototTotoTo",
    "oTotttToto",
    "otoooooTto",
    ".oTtTtTto.",
    "..oooooo..",
  ],
  foram: [
    "..oooo..",
    ".otTtTo.",
    "oTo**oTo",
    "oto**oto",
    "oTooooTo",
    ".otTtTo.",
    "..oooo..",
  ],
  shell: [
    "....oo....",
    "...oTto...",
    "..otTtTo..",
    ".oTtTtTto.",
    "otTtTtTtTo",
    "otTtTtTtTo",
    ".oooooooo.",
  ],
  crinoid: [
    ".o.o.o.o.",
    "oTotototo",
    ".oTtTtTo.",
    "..otTto..",
    "...oto...",
    "...oto...",
    "...oTo...",
    "...oto...",
    "...oTo...",
    "...oto...",
  ],
} satisfies Record<string, string[]>;

export type PixelIconName = keyof typeof ICONS;
export const PIXEL_ICON_NAMES = Object.keys(ICONS) as PixelIconName[];

const CACHE = new Map<PixelIconName, SpriteData>();
/** 圖示的格子轉好的 SVG 資料（岩層背景也會用到化石、礦物的圖） */
export function iconSprite(name: PixelIconName): SpriteData {
  let s = CACHE.get(name);
  if (!s) {
    s = toSprite(ICONS[name]);
    CACHE.set(name, s);
  }
  return s;
}

/** 圖示原本的格子（岩層背景直接把化石、礦物的格子印進地層裡） */
export function iconRows(name: PixelIconName): readonly string[] {
  return ICONS[name];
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
  return <PixelSprite sprite={iconSprite(name)} scale={scale} label={label} className={className} style={style} />;
}
