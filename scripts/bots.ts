/**
 * 模擬玩家（測試用）
 *
 *   npm run bots -- 20            20 個機器人
 *   npm run bots -- 20 --flaky    模擬網路不穩：隨機斷線再重連、重複送出答案
 *
 * 每個機器人會選一個還沒被選走的名字，出題時隨機點一個位置送出。
 * 之後的 80 人壓力測試也用這個腳本。測完可以用 `npm run check` 檢查存檔是否正確。
 *
 * 注意：機器人會佔用真實名單的名字，測完把 data/state.json 刪掉即可還原。
 */
import { io } from "socket.io-client";
import { FLOORS } from "../shared/config.ts";
import type { PlayerView } from "../shared/types.ts";

const args = process.argv.slice(2);
const FLAKY = args.includes("--flaky");
const nums = args.filter((a) => !a.startsWith("--"));
const COUNT = Number(nums[0]) || 10;
const URL = nums[1] || `http://localhost:${process.env.GAME_PORT || 3000}`;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
let disconnects = 0;

for (let i = 0; i < COUNT; i++) {
  const token = `bot-${i}`;
  const socket = io(URL, { auth: { role: "player", token }, reconnectionDelay: 300 });
  let answeredQ = "";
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
    // 只有地質探勘的手機作答題要作答（知識王、黑板模式不用手機）
    const qKey = `${v.stage}:${v.qIndex}`;
    if (v.me && v.mode === "phone" && v.phase === "question" && !v.myGuess && answeredQ !== qKey) {
      answeredQ = qKey;
      // 隨機延遲 1–8 秒再作答，比較像真人
      setTimeout(() => {
        const point = { floor: FLOORS[Math.floor(Math.random() * FLOORS.length)], x: Math.random(), y: Math.random() };
        const send = () =>
          socket.timeout(4000).emitWithAck("player:submit", { qIndex: v.qIndex, point }).catch(() => null);
        send();
        // 網路不穩模式：同一個答案重送好幾次，伺服器應該只記一次
        if (FLAKY) for (let k = 1; k <= 3; k++) setTimeout(send, k * 300);
      }, rand(1000, 8000));
    }
  });

  if (FLAKY) {
    // 每 5–15 秒有機會斷線 1–6 秒
    const chaos = () => {
      setTimeout(() => {
        if (socket.connected && Math.random() < 0.5) {
          socket.disconnect();
          disconnects++;
          setTimeout(() => socket.connect(), rand(1000, 6000));
        }
        chaos();
      }, rand(5000, 15000));
    };
    chaos();
  }
}

console.log(`[機器人] ${COUNT} 個機器人連到 ${URL}${FLAKY ? "（網路不穩模式）" : ""}`);
if (FLAKY) setInterval(() => console.log(`[機器人] 累計斷線 ${disconnects} 次`), 30000);
