import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { YEAR_TO_GROUP } from "../shared/config.ts";
import type { PublicPlayer, RosterSkip } from "../shared/types.ts";
import { DATA_DIR } from "./paths.ts";

const ROSTER_FILE = path.join(DATA_DIR, "roster.csv");

/**
 * 讀取報名表 CSV（Google Form 匯出）。
 * 只取「姓名」「屆次」兩欄，其餘個資不讀進記憶體。
 */
export function loadRoster(): { players: PublicPlayer[]; skipped: RosterSkip[] } {
  if (!fs.existsSync(ROSTER_FILE)) {
    console.warn(`[名單] 找不到 ${ROSTER_FILE}，名單為空`);
    return { players: [], skipped: [] };
  }
  const rows: Record<string, string>[] = parse(fs.readFileSync(ROSTER_FILE), {
    columns: true,
    bom: true,
    skip_empty_lines: true,
  });

  const players: PublicPlayer[] = [];
  const skipped: RosterSkip[] = [];
  rows.forEach((row, i) => {
    const name = row["姓名"]?.trim();
    const year = row["屆次"]?.trim();
    const group = year ? YEAR_TO_GROUP[year] : undefined;
    if (!name) return;
    if (!group) {
      console.warn(`[名單] 第 ${i + 2} 列「${name}」的屆次「${year}」無法對應組別，已略過`);
      // 只記姓名與屆次，給管理員看（不含其他個資）
      skipped.push({ row: i + 2, name, year: year ?? "" });
      return;
    }
    // 名單沒有同名，用姓名當 id：CSV 列順序改變也不會對錯人
    players.push({ id: `r:${name}`, name, group });
  });
  console.log(`[名單] 讀入 ${players.length} 人${skipped.length ? `，略過 ${skipped.length} 人` : ""}`);
  return { players, skipped };
}
