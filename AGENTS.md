# AGENTS.md — 系館猜猜樂

這份文件寫給在這個專案裡工作的 AI 程式助理。給人看的入門說明在 [`README.md`](README.md)。

專案的語言是**繁體中文**：回答、程式註解、commit 訊息、文件，一律用繁體中文（程式碼的變數名稱維持英文）。

## 這是什麼

掃除晚會用的派對遊戲，分兩個階段，分數累計在同一個排行榜：

1. **酒精知識王**（程式代號 `quiz`，聖誕風格）：抽組、抽代表上台回答知識題，主持人判對錯。
2. **地質探勘**（程式代號 `explore`，地質風格）：投影顯示系館裡的照片，玩家用手機在系館平面圖上猜地點，以組別計分，每題從各組隨機抽一人的分數當全組分數。

兩階段中間有中場休息，最後是總結算和片尾，全部由主持人在管理畫面按「下一步」推進。

## 先讀哪些文件

| 文件 | 內容 |
|---|---|
| [`docs/SPEC.md`](docs/SPEC.md) | 完整需求：流程、計分、管理功能、資料格式、斷線處理、部署。**動手前先讀**，需求有變動就同步更新 |
| [`client/src/theme/README.md`](client/src/theme/README.md) | 樣式系統：兩套主題、配色與字級、各畫面的程式與樣式檔對照、預覽頁 |
| [`README.md`](README.md) | 安裝、開發、活動當天的啟動步驟 |

## 技術

- TypeScript + React 19（Vite）前端；Node.js 20 以上 + Express + Socket.IO 後端
- 同一個 `package.json`，套件管理用 npm
- 後端直接用 `tsx` 執行 TypeScript，不需要另外編譯

## 常用指令

```bash
npm install        # 第一次，或 package.json 有變動時
npm run dev        # 開發模式：同時啟動前端（5173）與後端（3000），存檔會自動更新
npm run build      # 建置前端正式版到 dist/
npm run start      # 啟動伺服器（同時提供建置好的前端）
npm run event      # 活動當天：建置 + 啟動伺服器 + 自動開 Cloudflare tunnel（網址自動更新到 QR code）
npm run typecheck  # 檢查 TypeScript 型別錯誤
npm run bots -- 20 # 模擬 20 個玩家連線作答（加 --flaky 模擬網路不穩；後面可加網址測別台伺服器；測完刪掉 data/state.json）
npm run check      # 檢查遊戲存檔是否合理（壓力測試後用）
```

開發模式下打開：

- 玩家畫面 <http://localhost:5173/>
- 投影畫面 <http://localhost:5173/screen>（加 `?sound=off` 關音效、`?motion=reduce` 關動畫、`?theme=christmas` / `?theme=geology` 強制主題）
- 管理畫面 <http://localhost:5173/admin>（密碼在 `.env` 的 `ADMIN_PASSWORD`，沒設定時預設 `admin`）。**只能用 localhost 開**，用區網 IP 或手機開會看到 `Error 403: Forbidden`
- 樣式預覽頁 <http://localhost:5173/styleguide>（假資料，不需要名單和題目；同樣只能用 localhost 開）

`.env` 可以設定的項目：`ADMIN_PASSWORD`、`GAME_PORT`（預設 3000）、`PUBLIC_URL`（固定的對外網址；設定了就不自動開 tunnel）、`TUNNEL=1`（等同 `--tunnel`，自動開 tunnel）、`ADMIN_ALLOW_REMOTE=1`（解除管理畫面與樣式預覽頁只限本機）。範本在 `.env.example`。

## 資料夾

```
client/            前端（四個網址共用一個 React App，依網址切換）
  public/          樓層平面圖（maps/）、字型（fonts/）、投影插圖（screen/）
  src/player/      玩家（手機）畫面
  src/screen/      投影畫面（含知識王投影、中場營地、片尾、音效與配樂）
  src/admin/       管理畫面
  src/components/  共用元件
  src/geologist/   老胡（角色）的台詞、出場、片尾名單
  src/theme/       像素風樣式、字型、顏色、兩套主題
  src/animations/  抽人動畫（晶洞）
  src/styleguide/  /styleguide 預覽頁，以及知識王投影各畫面的樣式檔
server/            後端：遊戲邏輯、連線、存檔        ← 核心
shared/            前後端共用的型別、設定、計分公式  ← 核心
scripts/           測試腳本（機器人玩家、存檔檢查）
data/              本機資料（名單、兩份題庫、照片、存檔）—— 不 commit
asset/             原始參考照片 —— 不 commit
docs/              文件
```

重要的檔案：

- `server/game.ts`：遊戲狀態機（`advance()` 決定每個階段按「下一步」之後去哪），所有管理員動作都在這裡
- `server/index.ts`：Express、Socket.IO 連線、身分驗證、圖片上傳
- `server/access.ts`：判斷連線是不是本機、哪些網址只給本機（管理畫面、管理 API、樣式預覽頁）
- `server/tunnel.ts`：自動開 cloudflared、抓網址、斷線重開
- `shared/types.ts`：前後端之間傳的所有資料型別（`PlayerView`、`ScreenView`、`AdminView`）
- `shared/config.ts`：組別、計分常數、倒數秒數、動畫長度等可調設定
- `client/src/connection.ts`：前端連線、重連、時鐘校正

## 一定要遵守的規則

1. **`data/` 和 `asset/` 永遠不能 commit。** 裡面有報名者的個資（email、學號）和題目答案，而這個 repo 是**公開的**。`.gitignore` 已經排除它們，不要修改這兩行，也不要用 `git add -f`。
2. **`.env` 和 `*.local.json` 不能 commit**（`.env` 有管理員密碼；`*.local.json` 例如 `client/src/screen/credits.local.json` 有工作人員的真實姓名）。
3. **伺服器是唯一權威。** 遊戲狀態、計分、抽籤都在 `server/` 進行。前端只顯示伺服器送來的資料，不能自己算分或抽籤。
4. **正解座標只能在「揭曉」階段送到前端；知識王的答案只能在「顯示答案」之後送出。** 不能為了方便提早送出。
5. **網路不穩是常態。** 前端要能承受斷線重連：重連後以伺服器送來的完整狀態為準，不依賴漏掉的訊息。
6. 送到玩家手機的玩家資料只能有姓名和組別，不能有其他個資。
7. **外網只開放玩家畫面 `/` 和投影畫面 `/screen`。** 管理畫面、管理 API、樣式預覽頁只給本機：新增管理用的 HTTP 路徑要放在 `/api/admin/` 底下；新增只給本機的頁面要加進 `server/access.ts` 的 `isLocalOnlyPath()`（正式版的伺服器和開發用的 Vite 共用這個規則）；Socket 的管理連線一律經過 `adminAllowed()`。被拒絕時只回 `Error 403: Forbidden`，不說明原因。
8. 遊戲狀態改變後要能從 `data/state.json` 接續；新增狀態欄位時，讀舊存檔要給預設值。
9. 改完程式後執行 `npm run typecheck`，確認沒有型別錯誤。改到流程或計分時，同步更新 `docs/SPEC.md`。

## 寫程式的慣例

- **樣式**：顏色、字級只在 `client/src/theme/tokens.css` 定義，其他地方用 `var(--color-…)`、`var(--fs-…)`。組別顏色是遊戲資料，在 `shared/config.ts`。
- **動畫**：投影一律播放動畫，`?motion=reduce` 時要能關掉；玩家和管理畫面跟著系統的「減少動態效果」設定。
- **畫面**：玩家畫面以**手機直式**為主，投影以**大螢幕橫式**（1280×720 為基準，1920 寬要能放大）為主，管理畫面手機和筆電都要能用。投影在遠處也要看得清楚：字要夠大、對比要夠強。
- **新畫面或動畫**：先在 `/styleguide` 做一個用假資料的預覽，方便不開遊戲就能檢查。
- **管理員動作**：會改變狀態的按鈕要帶「目前進度」（`expect`），避免網路重送造成連跳兩步；破壞性的動作要有確認對話框。

## Git

- commit 訊息用繁體中文，寫清楚改了什麼。
- 只 `git add` 這次真正修改的檔案；commit 前用 `git status` 確認沒有 `data/`、`asset/`、`.env`、`*.local.json`。
- 不要 `git push --force`、`git reset --hard`、修改已推送的歷史。
