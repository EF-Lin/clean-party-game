# Clean Party Game

掃除晚會用的即時多人派對遊戲（像素風）。主持人筆電執行伺服器並輸出投影，玩家以手機掃描 QR code 加入，依組別（大一～大五以上）計分。

## Overview

遊戲分兩階段，共用同一份排行榜：

| 階段 | 程式代號 | 玩法 |
|---|---|---|
| 地質探勘 | `explore` | 投影顯示系館照片，玩家在手機上的樓層平面圖標記拍攝位置；鎖定後各組隨機抽一名作答者，其得分即為該組得分 |
| 酒精知識王 | `quiz` | 依抽組設定抽出上台組別，各組抽一名代表作答，主持人判定對錯 |

流程：大廳 → 地質探勘 → 中場休息 → 酒精知識王大廳 → 酒精知識王 → 總結算 → 片尾，全程由管理畫面推進。網路中斷時可切換黑板模式，不需玩家手機。

完整規格：[`docs/SPEC.md`](docs/SPEC.md)。

## Requirements

- Node.js 20 以上
- [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)：活動當天對外開放用；未安裝時僅同網段裝置可連線

## Installation and Development

```bash
npm install
cp .env.example .env
npm run dev
```

環境變數（`.env`）：

| 變數 | 預設 | 說明 |
|---|---|---|
| `ADMIN_PASSWORD` | `admin` | 管理畫面密碼；改掉預設值後，同一個區域網路的裝置才能開管理畫面 |
| `GAME_PORT` | `3000` | 伺服器埠號 |
| `PUBLIC_URL` | — | 固定對外網址；設定後不自動啟動 tunnel |
| `TUNNEL` | — | `1`：啟動時自動開 tunnel，等同 `--tunnel` |
| `ADMIN_ALLOW_REMOTE` | — | `1`：解除來源限制，外網也能開 `/admin`、`/styleguide`（緊急時使用） |

## Routes

| 路徑 | 用途 | 存取範圍 |
|---|---|---|
| `/` | 玩家（手機） | 公開 |
| `/screen` | 投影 | 公開 |
| `/admin` | 管理（需密碼） | 本機與同一個區域網路 |
| `/styleguide` | 樣式預覽（測試資料，不連伺服器） | 僅本機 |

開發模式使用 5173 埠，正式版使用 `GAME_PORT`。不在存取範圍內的裝置會收到 `403`（`Error 403: Forbidden`）。

## Scripts

| 指令 | 說明 |
|---|---|
| `npm run dev` | 開發模式：Vite（5173）與伺服器（3000），檔案變更時自動重新載入 |
| `npm run build` | 建置前端至 `dist/client/` |
| `npm run start` | 啟動伺服器並提供建置後的前端 |
| `npm run event` | 活動用：建置 → 啟動伺服器 → 自動啟動 Cloudflare tunnel |
| `npm run typecheck` | TypeScript 型別檢查 |
| `npm run bots -- <人數> [網址] [--flaky]` | 模擬玩家連線作答；`--flaky` 模擬斷線與重送 |
| `npm run check` | 檢查遊戲存檔的一致性 |

## 本地資料

以下檔案存放於 `data/`，已列入 `.gitignore`，不納入版本控制：

| 檔案 | 內容 | 來源 |
|---|---|---|
| `data/roster.csv` | 報名名單（只讀取「姓名」「屆次」兩欄） | 報名表匯出 |
| `data/questions.json`、`data/images/` | 地質探勘題庫與照片 | 管理畫面題目編輯器 |
| `data/quiz.json` | 酒精知識王題庫 | 管理畫面 |
| `data/state.json` | 遊戲進度存檔；伺服器重啟後自動接續 | 伺服器自動寫入 |

片尾工作人員名單與片尾文字：把 `client/src/content/credits.json` 複製成 `client/src/content/credits.local.json` 再修改（`*.local.json` 不納入版本控制），格式見 [`client/src/theme/README.md`](client/src/theme/README.md#片尾名單)。

## Event

1. 停止 `npm run dev`（同樣佔用 3000 埠）。
2. 執行 `npm run event`：建置前端、啟動伺服器並啟動 cloudflared quick tunnel；取得網址並確認連得上後自動更新 QR code。
3. 投影開啟 `http://localhost:3000/screen`，管理開啟 `http://localhost:3000/admin`。
4. 以行動網路（非場地 Wi-Fi）裝置掃描 QR code，確認外部連線正常。

Tunnel ：

- cloudflared 異常結束時自動重啟（2～30 秒退避），網址會變更並同步至 QR code；已加入的玩家需重新掃描。
- 網址 45 秒內連不上時顯示警示並持續重試，連上後自動更新 QR code。
- 未安裝 cloudflared、tunnel 尚未就緒或網址連不上時，QR code 改用區域網路 IP。
- 狀態顯示於管理畫面「進階 → 玩家網址」；連不上、中斷或未安裝時，流程分頁頂端顯示警示。

細節見 [`docs/SPEC.md` 第 9 節](docs/SPEC.md#9-部署活動當天)。

## Tech Stack

- 前端：TypeScript、React 19、Vite；數學式用 KaTeX（`$...$`）
- 後端：Node.js、Express 5、Socket.IO 4（以 `tsx` 直接執行 TypeScript）
- 伺服器為唯一權威：遊戲狀態、計分、抽籤皆在伺服器端執行，前端只負責呈現伺服器推送的狀態快照
- 字型：俐方體 11 號（Cubic 11），授權見 `client/public/fonts/Cubic_11-OFL.txt`
- 音效與配樂由 Web Audio 即時合成，不含音檔

## Contributors

| 貢獻者 | 角色 |
|---|---|
| [EF-Lin](https://github.com/EF-Lin) | 維護者、開發 |
| [Quack3-3](https://github.com/Quack3-3) | 視覺設計 |
| Claude（Anthropic） | AI 協作開發 |
| Codex（OpenAI） | AI 協作開發 |

## License

本專案以 [GNU General Public License v3.0](LICENSE) 授權（GPL-3.0-or-later）。

第三方素材依其原授權：字型俐方體 11 號（Cubic 11）採用 SIL Open Font License 1.1，見 `client/public/fonts/Cubic_11-OFL.txt`。
