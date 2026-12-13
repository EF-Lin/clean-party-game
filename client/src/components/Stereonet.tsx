import { useEffect, useMemo, useState } from "react";
import { motionMode } from "../theme/motion.ts";

/**
 * 赤平投影的載入動畫：取代一般的轉圈圈，用在「連線中」「載入中」。
 * 像在野外量了一堆層面：每個平面隨機的走向、傾角，畫成大圓弧（黃色），
 * 它的極點（紅點）跟著出現；一條一條畫上去，畫滿之後換一批新的平面重來。
 * 用下半球等面積投影（Schmidt 網），外圈上方的小刻度是北。
 * 減少動態效果時直接顯示畫好的一張，不動。樣式在 theme/components.css 的「赤平投影」段落。
 *
 * - label：下面的文字，例如「連線中…」；不給就只有圖
 * - scale：一個像素點畫成幾個 CSS px
 */
const N = 25; // 格子大小（奇數，正中間才有一格）
const R = (N - 1) / 2;
/** 每一批畫幾個平面 */
const PLANES = 5;
const DEG = Math.PI / 180;

type Vec = [number, number, number]; // 東、北、下

/** 下半球的方向 → 格子座標（等面積投影） */
function project([e, n, d]: Vec): [number, number] {
  const plunge = Math.asin(Math.min(1, Math.max(0, d)));
  const trend = Math.atan2(e, n);
  const r = Math.SQRT2 * Math.sin((Math.PI / 2 - plunge) / 2); // 0（正下方）～ 1（水平）
  return [Math.round(R + R * r * Math.sin(trend)), Math.round(R - R * r * Math.cos(trend))];
}

/** 一個像素點的路徑 */
const dot = ([x, y]: [number, number]) => `M${x} ${y}h1v1h-1z`;

/** 走向 strike、傾角 dip（度，右手定則）的平面：大圓弧與極點 */
function plane(strike: number, dip: number) {
  const s = strike * DEG;
  const dd = s + Math.PI / 2; // 傾向
  const p = dip * DEG;
  const along: Vec = [Math.sin(s), Math.cos(s), 0];
  const down: Vec = [Math.cos(p) * Math.sin(dd), Math.cos(p) * Math.cos(dd), Math.sin(p)];
  // 平面上從走向一端掃到另一端，經過傾向方向（都在下半球）
  const seen = new Set<string>();
  let arc = "";
  for (let i = 0; i <= 120; i++) {
    const t = (i / 120) * Math.PI;
    const v: Vec = [0, 1, 2].map((k) => Math.cos(t) * along[k] + Math.sin(t) * down[k]) as Vec;
    const c = project(v);
    const key = c.join(",");
    if (!seen.has(key)) {
      seen.add(key);
      arc += dot(c);
    }
  }
  // 極點：垂直平面、朝下的方向（傾向的反方向）
  const pole: Vec = [-Math.sin(p) * Math.sin(dd), -Math.sin(p) * Math.cos(dd), Math.cos(p)];
  return { arc, pole: dot(project(pole)) };
}

/** 一批隨機的平面；給 seed 就每次一樣（減少動態效果時用） */
function batch(seed?: number) {
  let s = seed ?? Math.floor(Math.random() * 2 ** 31);
  const rand = () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s / 2 ** 32;
  };
  return Array.from({ length: PLANES }, () => plane(rand() * 360, 15 + rand() * 70));
}

/** 外圈：一圈像素點 */
const RING = (() => {
  let d = "";
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const r = Math.hypot(x - R, y - R);
      if (r <= R + 0.5 && r > R - 0.6) d += `M${x} ${y}h1v1h-1z`;
    }
  // 北方刻度：外圈正上方往內兩格
  return d + `M${R} 1h1v2h-1z`;
})();
/** 圓心的小十字 */
const CENTER = `M${R - 1} ${R}h3v1h-3zM${R} ${R - 1}h1v3h-1z`;
/** 一輪的步數：畫 PLANES 個平面，畫滿之後停 3 步 */
const STEPS = PLANES + 4;

export function Stereonet({ label, scale = 3 }: { label?: string; scale?: number }) {
  const still = motionMode() === "reduce";
  const [tick, setTick] = useState(0);
  const round = Math.floor(tick / STEPS);
  const n = still ? PLANES : tick % STEPS;
  // 每一輪換一批新的平面
  const planes = useMemo(() => batch(still ? 7 : undefined), [round, still]);

  useEffect(() => {
    if (still) return;
    const t = setInterval(() => setTick((v) => v + 1), 220);
    return () => clearInterval(t);
  }, [still]);

  const shown = planes.slice(0, Math.min(n, PLANES));
  return (
    <div className="stereonet" role="status">
      <svg viewBox={`0 0 ${N} ${N}`} width={N * scale} height={N * scale} aria-hidden="true">
        <path className="stereonet-ring" d={RING} />
        <path className="stereonet-cross" d={CENTER} />
        {shown.map((p, i) => (
          <path key={`a${i}`} className="stereonet-arc" d={p.arc} />
        ))}
        {shown.map((p, i) => (
          <path key={`p${i}`} className="stereonet-pole" d={p.pole} />
        ))}
      </svg>
      {label && <span className="stereonet-label">{label}</span>}
    </div>
  );
}
