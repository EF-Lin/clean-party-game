import { MAP_ASPECT, SCORING, type Floor } from "./config.ts";

export interface MapPoint {
  floor: Floor;
  /** 0–1，向右 */
  x: number;
  /** 0–1，向下 */
  y: number;
}

/**
 * 兩點的相對距離（以樓層圖寬度為 1）。
 * y 是相對於圖片高度的比例，所以要乘上長寬比換回同一個單位。
 */
export function distance(a: MapPoint, b: MapPoint): number {
  return Math.hypot(a.x - b.x, (a.y - b.y) * MAP_ASPECT);
}

/** 依猜測與正解計算分數。樓層錯誤 = 0。 */
export function score(guess: MapPoint, answer: MapPoint): number {
  if (guess.floor !== answer.floor) return 0;
  const d = distance(guess, answer);
  if (d < SCORING.perfectRadius) return SCORING.max;
  return Math.round(SCORING.max * Math.exp(-d / SCORING.scale));
}

/** 檢查前端送來的座標是否合法 */
export function isValidPoint(p: unknown, floors: readonly string[]): p is MapPoint {
  if (!p || typeof p !== "object") return false;
  const { floor, x, y } = p as Record<string, unknown>;
  return (
    typeof floor === "string" &&
    floors.includes(floor) &&
    typeof x === "number" &&
    typeof y === "number" &&
    x >= 0 && x <= 1 && y >= 0 && y <= 1
  );
}

/** 知識王給分比例的文字：1 → 答對、0 → 答錯、之間 → 部分給分 50% */
export function creditLabel(credit: number): string {
  if (credit >= 1) return "答對";
  if (credit <= 0) return "答錯";
  return `部分給分 ${Math.round(credit * 100)}%`;
}
