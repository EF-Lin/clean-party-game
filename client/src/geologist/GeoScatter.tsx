import { useMemo } from "react";
import { createPortal } from "react-dom";
import { PixelIcon, type PixelIconName } from "../components/PixelIcon.tsx";

/**
 * 散落的地質小物：礦物、化石、野外工具的像素圖示，隨機撒在投影畫面的四周。
 * 每換一個畫面（換階段、換題）就重新撒一次，位置、種類、大小都不一樣，一個一個冒出來。
 *
 * 這一層在內容的「後面」（z-index: -1，岩層背景的前面），
 * 只在空白處看得到，不會擋到照片、地圖、倒數和排行榜。樣式在 themes.css 的「散落的地質小物」。
 * 投影（screen）和手機（phone）各有一套數量、範圍和大小。
 *
 * 想調整：改下面 LAYOUTS 裡的 count（每個畫面撒幾個）、zones（可以撒的範圍，畫面寬高的百分比）、size（大小，em）。
 */

const ICONS: PixelIconName[] = [
  "hammer",
  "compass",
  "lens",
  "acid",
  "gps",
  "notebook",
  "clinometer",
  "headlamp",
  "specimenBox",
  "seismogram",
  "pyrite",
  "quartz",
  "amethyst",
  "calcite",
  "garnet",
  "malachite",
  "trilobite",
  "ammonite",
  "foram",
  "shell",
  "crinoid",
];

type Zone = { x: [number, number]; y: [number, number]; weight: number };

const LAYOUTS: Record<"screen" | "phone", { count: number; zones: Zone[]; size: [number, number]; gap: number }> = {
  // 投影：上緣、右側邊緣、下緣中間（避開左邊地層柱、左下營地、右下老胡）
  screen: {
    count: 9,
    zones: [
      { x: [8, 92], y: [5.5, 10], weight: 4 },
      { x: [94.5, 96], y: [18, 68], weight: 2 },
      { x: [22, 72], y: [88, 93], weight: 3 },
    ],
    size: [1.4, 2.5],
    gap: 7,
  },
  // 手機：內容幾乎佔滿寬度，只撒在左右兩條邊和最下面
  phone: {
    count: 6,
    zones: [
      { x: [3, 6], y: [14, 90], weight: 3 },
      { x: [94, 97], y: [14, 90], weight: 3 },
      { x: [12, 88], y: [95, 97], weight: 2 },
    ],
    size: [1.3, 1.8],
    gap: 12,
  },
};

interface Piece {
  name: PixelIconName;
  x: number;
  y: number;
  /** 大小（em） */
  size: number;
  /** 第幾個冒出來（決定延遲） */
  order: number;
  /** 輕輕晃動的週期（毫秒），每個不一樣才不會整齊劃一 */
  bob: number;
}

function scatter(variant: "screen" | "phone"): Piece[] {
  const { count, zones, size, gap } = LAYOUTS[variant];
  const total = zones.reduce((a, z) => a + z.weight, 0);
  const pick = () => {
    let r = Math.random() * total;
    for (const z of zones) {
      if ((r -= z.weight) < 0) return z;
    }
    return zones[0];
  };
  const pieces: Piece[] = [];
  let tries = 0;
  while (pieces.length < count && tries++ < 200) {
    const z = pick();
    const x = z.x[0] + Math.random() * (z.x[1] - z.x[0]);
    const y = z.y[0] + Math.random() * (z.y[1] - z.y[0]);
    // 不要疊在一起
    if (pieces.some((p) => Math.hypot(p.x - x, (p.y - y) * 0.6) < gap)) continue;
    pieces.push({
      name: ICONS[Math.floor(Math.random() * ICONS.length)],
      x,
      y,
      size: size[0] + Math.random() * (size[1] - size[0]),
      order: pieces.length,
      bob: 1600 + Math.floor(Math.random() * 1600),
    });
  }
  return pieces;
}

/**
 * screenKey 一換就重新撒（例如「explore-leaderboard-3」）。
 * 手機版畫在整個視窗上（portal 到 body、固定位置），不用改玩家畫面的排版。
 */
export function GeoScatter({ screenKey, variant = "screen" }: { screenKey: string; variant?: "screen" | "phone" }) {
  // 每個畫面撒一次；同一個畫面重新渲染時不要亂跳
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pieces = useMemo(() => scatter(variant), [screenKey, variant]);
  const layer = (
    <div className={`geo-scatter ${variant}`} aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={`${screenKey}-${p.order}`}
          className="geo-scatter-piece"
          style={
            {
              left: `${p.x}%`,
              top: `${p.y}%`,
              "--s": `${p.size}em`,
              "--d": `${300 + p.order * 180}ms`,
              "--bob": `${p.bob}ms`,
            } as React.CSSProperties
          }
        >
          <PixelIcon name={p.name} scale={4} />
        </span>
      ))}
    </div>
  );
  return variant === "phone" ? createPortal(layer, document.body) : layer;
}
