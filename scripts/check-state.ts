/**
 * 檢查遊戲存檔 data/state.json 是否合理（壓力測試後用）：npm run check
 */
import fs from "node:fs";
import path from "node:path";

const file = path.join(import.meta.dirname, "..", "data", "state.json");
const s = JSON.parse(fs.readFileSync(file, "utf-8"));
const problems: string[] = [];
const players = new Map<string, { group: string; token: string | null }>(
  s.players.map((p: { id: string; group: string; token: string | null }) => [p.id, p]),
);

// 一支手機只能綁一個名字
const tokens = s.players.map((p: { token: string | null }) => p.token).filter(Boolean);
if (new Set(tokens).size !== tokens.length) problems.push("有裝置同時綁了兩個名字");

for (const [qi, answers] of Object.entries<Record<string, { score: number }>>(s.answers)) {
  for (const pid of Object.keys(answers)) {
    if (!players.has(pid)) problems.push(`第 ${+qi + 1} 題：答案屬於不存在的玩家 ${pid}`);
  }
  const draws = s.draws[qi] ?? [];
  const groups = draws.map((d: { group: string }) => d.group);
  if (new Set(groups).size !== groups.length) problems.push(`第 ${+qi + 1} 題：同一組被抽了兩次`);
  for (const d of draws) {
    // 知識王：分數由主持人判定，答對 3000、答錯或沒判 0
    if (s.modes?.[qi] === "quiz") {
      const expect = d.correct === true ? 3000 : 0;
      if (d.score !== expect) problems.push(`第 ${+qi + 1} 題 ${d.group}：知識王分數和判定不符`);
      continue;
    }
    if (d.winnerId === null) {
      if (d.score !== 0) problems.push(`第 ${+qi + 1} 題 ${d.group}：沒人中選卻有分數`);
      continue;
    }
    const a = answers[d.winnerId];
    // 黑板模式：代表放棄（null）時沒有答案，0 分是正常的
    const forfeited = s.modes?.[qi] === "board" && s.board?.[qi]?.[d.group] === null;
    if (!a && forfeited) {
      if (d.score !== 0) problems.push(`第 ${+qi + 1} 題 ${d.group}：放棄卻有分數`);
      continue;
    }
    if (!a) problems.push(`第 ${+qi + 1} 題 ${d.group}：中選者沒有作答`);
    else if (a.score !== d.score) problems.push(`第 ${+qi + 1} 題 ${d.group}：分數和中選者的答案不符`);
  }
  console.log(`第 ${+qi + 1} 題：${Object.keys(answers).length} 份答案，${draws.length} 組已抽`);
}

if (problems.length) {
  console.log("\n❌ 發現問題：");
  for (const p of problems) console.log(" - " + p);
  process.exit(1);
}
console.log("\n✅ 存檔檢查通過");
