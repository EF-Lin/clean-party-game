/**
 * 模擬玩家（測試用）：npm run bots -- 20
 * 每個機器人會選一個還沒被選走的名字，出題時隨機點一個位置送出。
 * 之後的 80 人壓力測試也用這個腳本。
 *
 * 注意：機器人會佔用真實名單的名字，測完把 data/state.json 刪掉即可還原。
 */
import { io } from "socket.io-client";
import { FLOORS } from "../shared/config.ts";
import type { PlayerView } from "../shared/types.ts";

const COUNT = Number(process.argv[2]) || 10;
const URL = process.argv[3] || `http://localhost:${process.env.GAME_PORT || 3000}`;

for (let i = 0; i < COUNT; i++) {
  const token = `bot-${i}`;
  const socket = io(URL, { auth: { role: "player", token } });
  let answeredQ = -2;
  let claiming = false;

  socket.on("state", async (v: PlayerView) => {
    if (!v.me && v.roster && !claiming) {
      const free = v.roster.filter((p) => !p.taken);
      if (!free.length) return;
      claiming = true;
      const pick = free[Math.floor(Math.random() * free.length)];
      await socket.timeout(5000).emitWithAck("player:claim", pick.id).catch(() => null);
      claiming = false;
      return;
    }
    if (v.me && v.phase === "question" && !v.myGuess && answeredQ !== v.qIndex) {
      answeredQ = v.qIndex;
      // 隨機延遲 1–8 秒再作答，比較像真人
      setTimeout(() => {
        const point = {
          floor: FLOORS[Math.floor(Math.random() * FLOORS.length)],
          x: Math.random(),
          y: Math.random(),
        };
        socket.timeout(5000).emitWithAck("player:submit", { qIndex: v.qIndex, point }).catch(() => null);
      }, 1000 + Math.random() * 7000);
    }
  });
}
console.log(`[機器人] ${COUNT} 個機器人連到 ${URL}`);
