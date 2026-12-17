// 前後端共用設定。改規則時改這裡，並同步更新 docs/SPEC.md。

export const SERVER_PORT = 3000;

export const FLOORS = ["1F", "2F", "3F"] as const;
export type Floor = (typeof FLOORS)[number];

/** 組別（順序 = 顯示順序） */
export const GROUPS = [
  { id: "y1", name: "大一", color: "#ff5c5c" },
  { id: "y2", name: "大二", color: "#ffb02e" },
  { id: "y3", name: "大三", color: "#3ecf6e" },
  { id: "y4", name: "大四", color: "#3fa7ff" },
  { id: "y5", name: "大五以上", color: "#b77cff" },
] as const;
export type GroupId = (typeof GROUPS)[number]["id"];

/** 報名表「屆次」欄位 → 組別 */
export const YEAR_TO_GROUP: Record<string, GroupId> = {
  B15: "y1",
  B14: "y2",
  B13: "y3",
  B12: "y4",
  "B11以上": "y5",
};

export const SCORING = {
  /** 滿分 */
  max: 5000,
  /** 距離尺度：越大越寬鬆 */
  scale: 0.08,
  /** 小於這個距離直接給滿分 */
  perfectRadius: 0.01,
};

/** 地質知識王（第一階段） */
export const QUIZ = {
  /** 答對得分（答錯、放棄 0 分） */
  correctScore: 3000,
  /**
   * 部分給分的選項（答對分數的比例）。主持人判定時可選，得分 = 答對分數 × 比例（四捨五入）。
   * 存的是比例不是分數，之後改 correctScore 也會跟著變。
   */
  partialCredits: [0.75, 0.5, 0.25],
  /** 每題預設抽幾組上台 */
  groupsPerQuestion: 2,
};

export const TIMING = {
  /** 預設倒數秒數 */
  defaultTimeLimit: 30,
  /** 時間到之後額外接受答案的寬限（毫秒），吸收網路延遲 */
  graceMs: 2000,
  /** 抽籤動畫長度（毫秒）。投影的抽籤動畫和手機公布抽籤結果的時間都依這個值 */
  rouletteMs: 3500,
  /** 片尾 Star（專案 QR code）預設停幾秒後回到排行榜；0 = 一直停著。主持人可在管理畫面的「進階」修改 */
  starSeconds: 30,
};

/** 投影的音量（0–1）。配樂和音效都經過總音量，實際音量 = 各自的值 × master */
export const AUDIO = {
  /** 總音量：所有音效與配樂 */
  master: 0.8,
  /** 關卡背景配樂（知識王、地質探勘） */
  stageMusic: 0.45,
  /** 冰封暫停時的風聲 */
  wind: 0.7,
  /** 片尾老胡退休動畫的配樂 */
  farewellMusic: 0.65,
};

/**
 * 樓層平面圖的長寬比（高 / 寬）。三張樓層圖必須是同樣比例。
 * 三層共用同一個框（1200×960）：建築的南翼底邊、東側樓梯在每層都在同一個位置。
 * 改這個值會改變計分距離（y 方向的權重），也會讓已存的題目座標跑位。
 */
export const MAP_ASPECT = 960 / 1200;

/** 樓層地圖圖檔路徑 */
export const MAP_URL: Record<Floor, string> = {
  "1F": "/maps/1F.svg",
  "2F": "/maps/2F.svg",
  "3F": "/maps/3F.svg",
};
