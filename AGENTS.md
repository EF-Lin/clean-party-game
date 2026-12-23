# AGENTS.md — clean-party-game

AI 程式助理的專案說明。安裝、指令與部署的完整說明見 [`README.md`](README.md)。

語言：回覆、程式註解、commit 訊息、文件一律使用繁體中文；識別字（變數、函式、型別）使用英文。

## 專案概要

掃除晚會用的即時多人派對遊戲，兩階段共用同一份排行榜：

| 階段 | 程式代號 | 主題 | 玩法 |
|---|---|---|---|
| 地質探勘 | `explore` | `geology` | 玩家在樓層平面圖標記照片拍攝位置；每題各組隨機抽一名作答者，其得分即為該組得分 |
| 酒精知識王 | `quiz` | `christmas` | 抽組、抽代表上台作答，主持人判定對錯 |

流程：大廳 → 地質探勘 → 中場休息（`break`）→ 知識王大廳（仍是 `break`，`stageLobby`）→ 知識王 → 總結算（`final`）→ 片尾，全部由管理畫面的 `advance` 推進。

## 參考文件

| 文件 | 內容 |
|---|---|
| [`docs/SPEC.md`](docs/SPEC.md) | 需求規格：流程、計分、管理功能、資料格式、斷線處理、部署。修改前先讀；需求變動時同步更新 |
| [`client/src/theme/README.md`](client/src/theme/README.md) | 樣式系統：主題、design tokens、各畫面的元件與樣式檔對照、預覽頁 |
| [`README.md`](README.md) | 安裝、環境變數、路徑與存取範圍、指令、活動當天的部署步驟 |

## 技術

- 前端：TypeScript、React 19、Vite；題目的數學式用 KaTeX（`client/src/components/MathText.tsx`，需要時才載入）
- 後端：Node.js 20 以上、Express 5、Socket.IO 4，以 `tsx` 直接執行 TypeScript（無編譯步驟）
- 單一 `package.json`，套件管理使用 npm

## 指令

```bash
npm install
npm run dev        # Vite（5173）＋ 伺服器（3000），檔案變更時自動重新載入
npm run build      # 建置前端至 dist/client/
npm run start      # 啟動伺服器並提供建置後的前端
npm run event      # 建置 → 啟動伺服器 → 自動啟動 Cloudflare tunnel
npm run typecheck  # TypeScript 型別檢查
npm run bots -- 20 [網址] [--flaky]  # 模擬玩家；會佔用名單並寫入 data/state.json
npm run check      # 檢查存檔一致性
```

開發用網址（`localhost:5173`）：`/` 玩家、`/screen` 投影、`/admin` 管理、`/styleguide` 樣式預覽。`/admin` 限本機與同一個區域網路，`/styleguide` 僅限本機（見規則 7）。

網址參數：`?motion=reduce|full` 強制動畫開關、`?theme=christmas|geology` 強制主題（所有畫面）；`?sound=off` 關閉投影的音效與配樂。

環境變數見 `.env.example`：`ADMIN_PASSWORD`、`GAME_PORT`、`PUBLIC_URL`、`TUNNEL`、`ADMIN_ALLOW_REMOTE`。

## 目錄結構

```
client/            前端（單一 React App，依路徑切換畫面）
  public/          樓層平面圖（maps/）、字型（fonts/）、投影插圖（screen/）
  src/player/      玩家畫面
  src/screen/      投影畫面（含知識王投影、中場營地、片尾、音效與配樂）
  src/admin/       管理畫面
  src/components/  共用元件
  src/content/     畫面文字（玩家、投影、老胡台詞、片尾預設、冰河小知識），改字只改 JSON；片尾姓名放 credits.local.json（不 commit）
  src/geologist/   角色「老胡」：隨機出場、片尾名單（姓名放 content/credits.local.json）
  src/theme/       樣式、design tokens、主題切換
  src/animations/  抽人動畫（晶洞）
  src/styleguide/  /styleguide 預覽頁，以及知識王投影各畫面的樣式檔
server/            遊戲邏輯、連線、存檔        ← 核心
shared/            前後端共用的型別、設定、計分公式  ← 核心
scripts/           測試腳本（機器人玩家、存檔檢查）
data/              名單、題庫、照片、存檔（不納入版本控制）
asset/             原始參考照片（不納入版本控制）
docs/              規格文件
```

主要檔案：

| 檔案 | 職責 |
|---|---|
| `server/game.ts` | 遊戲狀態機；`advance()` 定義各階段的下一步，所有管理員動作都在這裡（時間軸、插播、冰封、退回上一步也是） |
| `server/state.ts` | 存檔格式（`Persisted`）、讀取舊存檔時補預設值（`loadPersisted`）、退回上一步要還原的欄位 |
| `server/index.ts` | Express 路由、Socket.IO 連線與身分驗證、圖片上傳 |
| `server/access.ts` | 連線來源判定（`isLocalRequest`、`adminAllowed`）與各路徑的存取範圍（`pathAllowed`） |
| `server/tunnel.ts` | 啟動 cloudflared、解析對外網址、異常結束時重啟 |
| `shared/types.ts` | 前後端傳輸的資料型別（`PlayerView`、`ScreenView`、`AdminView`） |
| `shared/config.ts` | 組別、計分常數、倒數秒數、動畫長度 |
| `client/src/connection.ts` | Socket 連線、重連、伺服器時鐘校正 |
| `client/src/interlude.ts` | 插播（大廳、中場、片尾段落）時把畫面換成對應的場景，投影與手機共用 |
| `client/src/admin/AdminApp.tsx` | 管理畫面的登入與版面；本題面板在 `QuizPanels.tsx`（知識王）、`RoundPanels.tsx`（地質探勘、進階），時間軸在 `Timeline.tsx` |

## 規則

1. **`data/`、`asset/` 不可 commit。** 內含報名者個資與題目答案，且本 repo 公開。不可修改 `.gitignore` 中這兩行，不可使用 `git add -f`。
2. **`.env`、`*.local.json` 不可 commit。** 前者含管理員密碼，後者（如 `client/src/content/credits.local.json`）含工作人員姓名。
3. **伺服器是唯一權威。** 遊戲狀態、計分、抽籤只在 `server/` 執行；前端不可自行計分或抽籤。
4. **答案延後送出。** 地質探勘的正解座標只在 `reveal` 階段送出；知識王的答案只在「顯示答案」後送出。
5. **假設網路不穩。** 每次狀態變更都推送完整快照；前端重連後以快照為準，不依賴先前的事件。
6. **玩家個資最小化。** 送到玩家裝置的玩家資料只含姓名與組別。
7. **外部只開放 `/` 與 `/screen`。** `/admin`、`/api/admin/*` 限本機與同一個區域網路（預設密碼時僅限本機），`/styleguide` 僅限本機：
   - 新增管理用 HTTP 路徑放在 `/api/admin/` 之下；新增受限頁面加進 `pathAllowed()`（正式版伺服器與開發用 Vite 共用）。
   - 管理員 Socket 連線必須經過 `adminAllowed()`。
   - 拒絕時只回應 `Error 403: Forbidden`，不說明原因。
8. **存檔向下相容。** 狀態寫入 `data/state.json`，重啟後接續；新增狀態欄位時，在 `server/state.ts` 的 `loadPersisted()` 給讀取舊存檔的預設值。
9. **驗證。** 修改後執行 `npm run typecheck`；變更流程或計分時同步更新 `docs/SPEC.md`。

## 實作慣例

- **文字**：玩家與投影看得到的文字放在 `client/src/content/*.json`，以 `content/text.tsx` 的 `fill()`（`{變數}`）、`<Rich>`（`**粗體**`）顯示；伺服器回給玩家的錯誤訊息放在 `shared/content/playerMessages.json`。管理畫面的文字留在程式碼。
- **樣式**：顏色與字級只在 `client/src/theme/tokens.css` 定義，其他檔案以 `var(--color-…)`、`var(--fs-…)` 引用。組別顏色屬於遊戲資料，定義在 `shared/config.ts`。
- **動畫**：投影預設一律播放，`?motion=reduce` 時必須能停用；玩家與管理畫面依系統的 `prefers-reduced-motion`。
- **版面**：
  - 玩家畫面以手機直式為主。
  - 投影以 1280×720 為基準，1920 寬時等比放大，字級與對比需足以遠距閱讀。
  - 管理畫面以筆電為主，版面仍需支援手機（同一個區域網路可以用手機開）。
- **預覽**：新畫面或新動畫先在 `/styleguide` 以假資料建立預覽，再接上遊戲。
- **管理員動作**：改變狀態的動作需附帶目前進度（`expect`），防止網路重送造成重複推進；破壞性動作需經確認對話框。

## Git

- commit 訊息使用繁體中文，描述變更內容。
- 只 `git add` 本次修改的檔案；commit 前以 `git status` 確認不含 `data/`、`asset/`、`.env`、`*.local.json`。
- 禁止 `git push --force`、`git reset --hard`，以及改寫已推送的歷史。
