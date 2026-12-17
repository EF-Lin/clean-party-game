import text from "../content/geologist.json";

/**
 * 老胡的台詞（文字在 content/geologist.json，改字、加台詞只要改那個檔案）。
 * - screen：投影，每個情境一組，畫面會從裡面隨機挑一句
 * - phone：手機（等待畫面、結果畫面）；總結算的台詞不能透露冠軍
 * - structures：往下挖時遇到的構造，名稱與老胡的台詞
 */
export const LINES = text.screen;
export const PHONE_LINES = text.phone;
export type PhoneLineKey = keyof typeof PHONE_LINES;
export const STRUCTURES = text.structures;

export type LineKey = keyof typeof LINES;
export type StructureKind = keyof typeof STRUCTURES;
/** 往下挖的順序：題數多少都平均分配到這幾種構造 */
export const STRUCTURE_ORDER: StructureKind[] = ["fold", "faultBendFold", "thrust", "ramp", "detachment"];

/** 第 qIndex 題（從 0 開始）、總共 qTotal 題時，正在挖的是哪一種構造 */
export function structureFor(qIndex: number, qTotal: number): StructureKind {
  if (qTotal <= 0 || qIndex < 0) return STRUCTURE_ORDER[0];
  const k = Math.floor((qIndex / qTotal) * STRUCTURE_ORDER.length);
  return STRUCTURE_ORDER[Math.min(k, STRUCTURE_ORDER.length - 1)];
}
