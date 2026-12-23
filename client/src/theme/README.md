# 樣式說明

這個資料夾放「系館猜猜樂」所有的樣式。改完存檔，瀏覽器會自動更新。

## 先打開樣式預覽頁

執行 `npm run dev` 之後，打開 <http://localhost:5173/styleguide>。

這一頁用假資料列出所有共用樣式：顏色、字級、按鈕的各種狀態、分頁、輸入框、組別色塊、圖示、排行榜、抽人動畫「老胡敲晶洞」（有「重敲一次」按鈕）。不用開遊戲、不用名單就能看到改的效果。

## 兩套主題：地質探勘、酒精知識王（聖誕）

整個網站同一時間用一套主題，寫在 `<html data-theme="geology | christmas">`：

- **geology（地質探勘，預設）**：深成岩配色、岩層背景、老胡戴黃色安全帽。
- **christmas（酒精知識王）**：酒紅＋墨綠的聖誕配色、投影大廳的聖誕插畫與針織紋、老胡戴聖誕帽。

正式遊戲時主題會跟著階段自動換：酒精知識王（含它的大廳）與整場總結算的名次表（及手機掌機結算）用聖誕，其他（地質探勘、探勘結算、中場休息、片尾）用地質。
想強制看另一套：網址後面加 `?theme=christmas` 或 `?theme=geology`（三個畫面都可以），樣式預覽頁上方也有切換按鈕。

| 我想改 | 檔案 |
|---|---|
| 兩套主題各自的配色 | `tokens.css`：地質在最上面的 `:root`，聖誕在「聖誕主題（酒精知識王）的配色」 |
| 只屬於某套主題的裝飾（例如地質主題要藏起聖誕插畫） | `themes.css` |
| 投影大廳的聖誕插畫、針織紋本身 | `screen.css` |
| 主題的名字、預設主題 | `theme.ts` 的 `THEMES`、`DEFAULT_THEME` |

## 酒精知識王的投影、中場、片尾

這些畫面的樣式大多放在 `../styleguide/`（當初先在預覽頁做好，再接上投影）。每一個都有自己的預覽頁，從 <http://localhost:5173/styleguide> 上方的連結進去。

| 畫面 | 程式 | 樣式 | 預覽 |
|---|---|---|---|
| 知識王大廳（聖誕研究室） | `../screen/StudyRoom.tsx` | `../styleguide/study.css` | `?preview=study` |
| 新主題的主題卡（沿用拉霸機外框） | `../screen/TopicCard.tsx` | `../styleguide/topicCard.css` | `?preview=topic-card` |
| 抽組：拉霸機 | `../screen/SlotMachine.tsx` | `../styleguide/slots.css` | `?preview=slots` |
| 抽代表：雪克杯吧台 | `../screen/CrystalDraw.tsx` | `../styleguide/crystal.css` | `?preview=crystal` |
| 出題與倒數：復古電視 | `../screen/QuizTelevision.tsx` | `../styleguide/tvQuestion.css` | `?preview=tv-question` |
| 顯示答案、對錯印章 | `../screen/QuizAnswer.tsx` | `../styleguide/quizReveal.css` | 電視出題預覽裡 |
| 排行榜：復古街機 | `../screen/ArcadeBoard.tsx` | `../styleguide/arcadeStandings.css` | `?preview=arcade-standings` |
| 整場總結算：兩關合計（街機機台 × 地質探勘風格） | `../screen/GrandFinale.tsx` | `../styleguide/grandFinale.css` | `?preview=grand-finale` |
| 整場總結算：手機掌機版 | `../player/FinaleHandheld.tsx` | `../styleguide/grandFinale.css` | 同上 |
| 開場大廳：清晨探勘營地 | `../screen/MorningCamp.tsx` | `../styleguide/morningCamp.css` | `?preview=morning-camp` |
| 換畫面的針織緞帶 | `../screen/StageTransition.tsx` | `../screen/quizProjection.css` | |
| 知識王投影在大螢幕（1920 寬）的放大比例 | | `../screen/quizProjection.css` | |
| 銜接動畫（反向版：中場營地 → 知識王大廳） | `../screen/ReturnHandoff.tsx` | `../styleguide/returnHandoff.css` | `?preview=return-handoff` |
| 銜接動畫（舊版：知識王 → 探勘，順序對調後先停用） | `../screen/Handoff.tsx` | `../styleguide/handoff.css` | `?preview=handoff` |
| 中場休息：夜晚探勘營地 | `../screen/BreakCamp.tsx` | `../screen/breakCamp.css` | `?preview=screen` 選「中場」 |
| 野外筆記本排名（營地右邊） | `../components/FieldNotebook.tsx` | `../components/fieldNotebook.css` | 同上 |
| 玩家手機的掌機外框 | `../player/HandheldScene.tsx` | `../styleguide/handheld.css` | `?preview=handheld` |
| 老胡的退休片尾 | `../screen/Farewell.tsx` | `../styleguide/farewell.css` | `?preview=farewell` |
| 配樂的旋律 | `../styleguide/themeMusic.ts` | | `?preview=music` |
| 投影音效的音色 | `../screen/sound.ts` 的 `SOUNDS` | | `?preview=feedback` |
| 手機的提示音 | `../player/usePlayerFeedback.ts` | | `?preview=feedback` |
| 老胡與吉祥物（小岩石、小水晶…）的像素圖 | `../components/characterArt.ts` | | `?preview=characters` |

## 我想改…… → 打開哪個檔案

| 我想改 | 檔案 | 位置 |
|---|---|---|
| 整體配色（背景、文字、黃色按鈕…） | `tokens.css` | 「顏色」段落，每個顏色旁邊有註解寫用在哪 |
| 字的大小 | `tokens.css` | 「字級」段落的 `--want-*`（見下面說明） |
| 間距、外框粗細 | `tokens.css` | 「像素單位與間距」段落 |
| 投影畫面的外框、次要文字顏色 | `tokens.css` | 「投影畫面的變數」段落 |
| 岩層背景的地層顏色 | `tokens.css` | `--color-strata-1`～`5` |
| 岩層背景的濃淡、構造、化石和礦物 | `backdrop.ts` | 開頭的 `INTENSITY`、`section()`、`FOSSILS`、`MINERALS` |
| 按鈕、分頁、輸入框、面板、排行榜 | `components.css` | 按鈕只要改開頭的 4 個顏色變數 |
| 停用按鈕、「送出中」按鈕 | `states.css` | |
| 組別色塊、像素圖示的大小 | `components.css` | 最後兩段 |
| 圖示的圖案 | `../components/PixelIcon.tsx` | `ICONS` 裡的格子，一個字元 = 一個像素點 |
| 像素圖每個字元代表的顏色 | `../components/PixelSprite.tsx` | `PIXEL_COLORS` |
| 老胡的造型、動作 | `../components/Geologist.tsx` | `BASE` 格子與各動作的函式 |
| 玩家手機、投影畫面上的文字 | `../content/player.json`、`../content/screen.json` | `{name}` 是會被換掉的變數，`**字**` 會變粗體 |
| 老胡的台詞、構造的名稱 | `../content/geologist.json` | 一行一句 |
| 投影上的老胡、地層柱、「地殼抬升！」（只在地質主題出現） | `../geologist/GeoLayer.tsx`、`themes.css` 的「GeoLayer」段落 | 預覽：<http://localhost:5173/styleguide?preview=screen> |
| 投影的頭燈電量、野帳本、標本箱、HP 條（只在地質主題） | `themes.css` 的「地質主題：投影畫面的 RPG 外觀」 | 用 `:root[data-theme="geology"]` 開頭 |
| 關卡開場卡、岩層轉場、野外營地、標本箱寶箱、海灘球徽章、片尾（只在地質主題） | `../geologist/GeoLayer.tsx`、`themes.css` 的「第 4 階段補完」段落 | 預覽頁底部控制列的「片尾」下拉選單可以直接看片尾 |
| 片尾工作人員名單、片尾各段文字（含退休台詞） | `../content/credits.local.json`（從 `credits.json` 複製，不會上傳） | 格式見下面「片尾名單」；預設內容在 `../content/credits.json` |
| 手機的老胡、稱號、傾斜儀、裝備欄（只在地質主題） | `../geologist/PlayerGeo.tsx`、`themes.css` 的「手機」段落 | 預覽：<http://localhost:5173/styleguide?preview=player> |
| 對話框、赤平投影載入動畫的外觀 | `components.css` | 「對話框」「赤平投影」段落 |
| 抽人動畫「老胡敲晶洞」的外觀 | `../animations/geode.css` | 開頭的「可調外觀」段落 |
| 老胡敲晶洞的節奏、晶洞的圖案 | `../animations/Geode.tsx` | 開頭的「可調：節奏」、晶洞的像素圖 |
| 抽人動畫的名字框、人數、「砰」的震動（晶洞沿用） | `../animations/roulette.css` | 開頭的「可調外觀」 |
| 地質探勘每題開始前的待機頁（野外筆記本） | `../screen/ExploreStandby.tsx`、`../screen/exploreStandby.css` | 預覽：<http://localhost:5173/styleguide?preview=screen> 的「待機」 |
| 冰封暫停的畫面（投影與手機） | `../components/freeze/FreezeOverlay.tsx`、`../components/freeze/freeze.css` | 冰河小知識在 `../content/iceCards.json` |
| 野外筆記本的紙張、鉛筆顏色 | `tokens.css` | `--color-notebook-*` |
| 玩家手機畫面的排版 | `player.css` | |
| 投影畫面的排版 | `screen.css` | |
| 管理畫面的排版 | `admin.css` | |
| 地圖、樓層分頁、地圖上的標記 | `map.css` | |

`index.css` 決定這些檔案的先後順序，一般不用改。

## 字級怎麼調

字型「俐方體 11 號」是 12px 格線：字的大小剛好是「12 個螢幕像素」的倍數時最清楚，不然邊緣會糊。

所以 `tokens.css` 裡填的是「目標字級」，例如 `--want-body: 16;`。程式會依照每台裝置的螢幕，自動換成「不小於目標、而且清楚」的大小：

- 一般筆電、投影機：16 → 24px
- iPhone：16 → 16px
- Windows 縮放 150%：16 → 16px

想讓字大一點，就把數字改大；改完到樣式預覽頁的「字級」段落看實際大小，後面打 ✓ 就是清楚的。

## 注意

- 顏色、字級請只在 `tokens.css` 定義，其他檔案用 `var(--color-…)`、`var(--fs-…)` 引用，以後換配色只要改一個地方。
- 組別的顏色（大一紅、大二橘…）是遊戲資料，在 `shared/config.ts`。
- 抽人動畫的總長度在 `shared/config.ts` 的 `TIMING.rouletteMs`，晶洞動畫、手機公布結果、管理畫面「抽下一組」的冷卻時間都跟著它。
- 投影畫面一律播放動畫；網址加 `?motion=reduce` 可以關掉動畫（例如 `/screen?motion=reduce`）。玩家和管理畫面跟著系統的「減少動態效果」設定。
- 投影的音效和配樂預設開啟；測試時嫌吵，網址加 `?sound=off`（例如 `/screen?sound=off`）。

## 片尾名單

總結算的名次全部揭曉後，主持人每按一次「下一步」，投影播片尾的下一段：工作人員名單（捲完停在夜空）→ 老胡的退休動畫（有配樂）→ 專案 QR code（野外筆記本風格，`../screen/StarNote.tsx`）。每一段都停著等主持人，不會自動換頁。手機版在 `../player/PlayerCredits.tsx`：製作名單共用 `FinalCredits.tsx` 的 `CreditRoll`（靜態列出），Star 共用 `StarNote`（多一個連結按鈕，尺寸覆寫寫在 `starNote.css`，因為 `player.css` 在 `@layer player` 裡會被蓋掉）。

片尾的內容放在 `client/src/content/credits.local.json`（`*.local.json` 不納入版本控制；可從 `credits.json` 複製），依播放順序分成三段。檔案不存在或省略某一段時，該段使用預設內容（`../content/credits.json`）。

```json
{
  "roll": [
    { "title": "地質探勘" },
    { "role": "主持", "names": ["王小明"] },
    { "role": "出題", "names": ["陳怡君", "林志豪"] },
    { "role": "主角", "names": ["老胡"] },
    { "thanks": "感謝大家一起探勘！" }
  ],
  "farewell": {
    "title": "老胡的退休片尾",
    "line": "下課啦。石頭可以帶走，作業就免了！",
    "heading": "辛苦了，老胡！",
    "message": "謝謝大家陪我們走完這一程。"
  },
  "star": {
    "title": "歡迎賜予 Star!",
    "url": "https://github.com/EF-Lin/clean-party-game",
    "note": "這個遊戲是開源的，掃描看看程式碼"
  }
}
```

| 段落 | 欄位 | 位置 |
|---|---|---|
| `roll` | 區塊陣列 | 製作名單，由上而下依序捲動 |
| `farewell` | `title` | 退休動畫開頭標題 |
| | `line` | 老胡的退休台詞（自動加上「」） |
| | `heading`、`message` | 退休動畫最後的謝幕卡 |
| `star` | `title`、`note` | 最後一頁筆記本的大字與小字 |
| | `url` | QR code 連到的網址；留空則不畫 QR code |

`roll` 的每一項是下列區塊之一，可任意排序、重複或刪除：

| 區塊 | 顯示為 |
|---|---|
| `{ "title": "…" }` | 大標題 |
| `{ "role": "…", "names": ["…"] }` | 職稱與名字（`role` 為 `""` 時只顯示名字） |
| `{ "thanks": "…" }` | 感謝詞（強調色） |

- `farewell`、`star` 中省略的欄位使用預設值，寫成 `""` 則不顯示。不認得的欄位與非字串的值會被忽略。
- `roll` 中格式不對的項目會被略過；整段沒有可用的項目時使用預設名單。
- 內容在建置時打包進前端：開發模式存檔即更新；正式版需重新建置（`npm run event` 每次啟動都會建置）。
- 打包後會隨前端一起下載到所有裝置（包含經由 tunnel 連線的玩家），不要放不能公開的內容。
- 預覽：`/styleguide?preview=screen` 右上角的「片尾1～3」。
