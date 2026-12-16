# 系館猜猜樂

掃除晚會用的像素風派對遊戲。主持人用筆電投影、操作，玩家掃 QR code 用手機參加，以組別（大一～大五以上）計分。

遊戲分兩個階段，分數累計在同一個排行榜：

1. **酒精知識王**：拉霸機抽出上台的組，水晶球抽出各組代表，代表上台回答知識題，主持人判對錯。
2. **地質探勘**：投影顯示系館裡拍的照片，每個人用手機在系館平面圖上猜拍攝地點。時間到後每組抽一個人，他的分數就是全組這題的分數。

兩階段中間有中場休息（夜晚的探勘營地），最後是逐名揭曉的總結算和片尾。網路不行時可以切換「黑板模式」，不用玩家手機也能玩。

完整規格見 [`docs/SPEC.md`](docs/SPEC.md)。

## 需要的東西

- Node.js 20 以上
- 活動當天：一台筆電（跑伺服器 + 接投影機）、[cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)（讓玩家用 4G 也連得到）

## 安裝與開發

```bash
npm install
cp .env.example .env   # 修改管理員密碼
npm run dev
```

| 畫面 | 網址 |
|---|---|
| 玩家（手機） | <http://localhost:5173/> |
| 投影 | <http://localhost:5173/screen> |
| 管理 | <http://localhost:5173/admin> |
| 樣式預覽（假資料） | <http://localhost:5173/styleguide> |

其他指令：

```bash
npm run typecheck   # 型別檢查
npm run build       # 建置正式版
npm run start       # 啟動正式版伺服器（http://localhost:3000）
npm run bots -- 20  # 模擬 20 個玩家（加 --flaky 模擬網路不穩）
npm run check       # 檢查遊戲存檔
```

## 本機資料（不會上傳）

這個 repo 是公開的，名單、題目和存檔都放在 `data/`，已被 `.gitignore` 排除：

| 檔案 | 內容 | 怎麼產生 |
|---|---|---|
| `data/roster.csv` | 報名名單（只讀「姓名」「屆次」兩欄） | 從報名表匯出 |
| `data/questions.json`、`data/images/` | 地質探勘題庫與照片 | 管理畫面的題目編輯器 |
| `data/quiz.json` | 酒精知識王題庫 | 管理畫面 |
| `data/state.json` | 遊戲進度存檔（伺服器重啟會接續） | 自動 |

片尾的工作人員名單放在 `client/src/screen/credits.local.json`（同樣不會上傳），格式見 [`client/src/theme/README.md`](client/src/theme/README.md#片尾名單)。

## 活動當天

1. 關掉開發用的 `npm run dev`。
2. 執行下面的指令。它會建置正式版、啟動伺服器，並自動開 Cloudflare tunnel、抓到網址後更新 QR code：
   ```bash
   npm run event
   ```
3. 投影開 <http://localhost:3000/screen>，主持人開 <http://localhost:3000/admin>。管理畫面和樣式預覽頁**只能在這台筆電上開**；從手機、其他電腦或外網只能開玩家畫面和投影畫面，其他頁面都會看到 `Error 403: Forbidden`。
4. 用一支關掉 Wi-Fi 的手機掃 QR code，確認連得進來。

cloudflared 斷掉時會自動重開，網址換新、QR code 跟著更新。沒裝 cloudflared 時，QR code 改用區域網路 IP，只有同一個 Wi-Fi 的手機連得到。

細節與注意事項見 [`docs/SPEC.md` 第 9 節](docs/SPEC.md#9-部署活動當天)。

## 技術

TypeScript、React 19 + Vite、Node.js + Express + Socket.IO。伺服器是唯一權威：遊戲狀態、計分、抽籤都在伺服器進行，前端只顯示伺服器送來的狀態。字型是開源的俐方體 11 號（Cubic 11），授權見 `client/public/fonts/Cubic_11-OFL.txt`；音效與配樂都由程式即時合成，沒有音檔。
