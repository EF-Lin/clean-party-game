import { SCORING, type Floor } from "./config.ts";

export interface MapPoint {
  floor: Floor;
  /** 0–1，向右 */
  x: number;
  /** 0–1，向下 */
  y: number;
}

/** 兩點的相對距離（同一樓層才有意義） */
export function distance(a: MapPoint, b: MapPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 依猜測與正解計算分數。樓層錯誤 = 0。 */
export function score(guess: MapPoint, answer: MapPoint): number {
  if (guess.floor !== answer.floor) return 0;
  const d = distance(guess, answer);
  if (d < SCORING.perfectRadius) return SCORING.max;
  return Math.round(SCORING.max * Math.exp(-d / SCORING.scale));
}
