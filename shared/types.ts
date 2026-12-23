import type { Floor, GroupId } from "./config.ts";
import type { MapPoint } from "./scoring.ts";

/** 送到前端的玩家資料：只有姓名與組別，不能有其他個資 */
export interface PublicPlayer {
  id: string;
  name: string;
  group: GroupId;
}

/** 單題流程的階段（見 docs/SPEC.md 第 3 節） */
export type Phase =
  | "lobby" // 大廳，等待開始
  | "question" // 出題中，倒數
  | "locked" // 時間到
  | "reveal" // 揭曉正解
  | "draw" // 一組一組抽人
  | "leaderboard" // 排行榜
  | "break" // 中場休息（主持人按了才繼續；下一個階段的大廳也算在這裡，見 stageLobby）
  | "final"; // 總結算

/**
 * 總結算之後的片尾，每一段都由主持人按「下一步」切換：
 * standings 名次逐一揭曉 → roll 製作名單 → farewell 老胡的退休動畫 → star 專案 QR code
 */
/** 總結算：explore = 地質探勘結束後的探勘結算（只算探勘的分數、不宣布冠軍）；overall = 整場的總結算 */
export type FinalKind = "explore" | "overall";

export const FINAL_SCENES = ["standings", "roll", "farewell", "star"] as const;
export type FinalScene = (typeof FINAL_SCENES)[number];

/**
 * 插播：主持人隨時可以讓投影切到這些畫面，按「返回」回到原本那一步（分數、進度、倒數剩餘時間都保留）。
 * lobby 大廳（加入 QR code）、break 中場營地、roll／farewell／star 片尾的三段。
 */
export const INTERLUDES = ["lobby", "break", "roll", "farewell", "star"] as const;
export type Interlude = (typeof INTERLUDES)[number];

/** 時間軸上一題的狀態 */
export type TimelineStatus =
  | "current" // 正在進行
  | "played" // 出過了
  | "voided" // 出過但作廢（不計分）
  | "upcoming" // 還沒出，照順序會輪到
  | "skipped" // 還沒出，但已經被跳過（之後不會自動輪到，可以手動跳回來）
  | "omitted"; // 這場不出

/** 管理畫面時間軸上的一題 */
export interface TimelineItem {
  /** 題目編號（兩階段合起來的位置；跳轉、重玩時帶回來） */
  pos: number;
  stage: Stage;
  /** 該階段的第幾題（從 1 開始） */
  number: number;
  /** 卡片上的短標題（知識王是題目、地質探勘是地點名稱） */
  title: string;
  /** 知識王的主題 */
  topic?: string;
  /** 測試題（不計分） */
  practice?: boolean;
  /** 知識王：這題不抽的組 */
  exclude?: GroupId[];
  status: TimelineStatus;
}

/** 管理畫面的時間軸 */
export interface TimelineView {
  items: TimelineItem[];
  /** 目前（或最後一次）進行的題目編號；還沒開始為 -1 */
  current: number;
  /** 照順序下一題的題目編號；沒有了為 null（接著是總結算） */
  next: number | null;
  /** 中場休息排在哪一題之前（= 題數表示排在最後一題之後）；null = 不排 */
  breakAt: number | null;
  /** 排好的中場已經播過了 */
  breakDone: boolean;
  /** 還有沒有可以退回的上一步 */
  canUndo: boolean;
}

export type Role = "player" | "screen" | "admin";

/**
 * phone：玩家用手機作答；board：黑板模式（先抽代表，代表上台在黑板作答，主持人代為輸入）；
 * quiz：地質知識王（抽組、抽代表上台回答知識題，主持人判對錯）
 */
export type QuestionMode = "phone" | "board" | "quiz";

/** 遊戲分兩階段：explore = 地質探勘（第一階段，猜地點），quiz = 酒精知識王（第二階段） */
export type Stage = "quiz" | "explore";

/** 地質知識王的題目（完整版，只有伺服器與管理員看得到答案） */
export interface QuizQuestion {
  id: string;
  /** 題目文字 */
  text: string;
  /** 選填：data/images/ 底下的檔名 */
  image?: string;
  /** 正解 */
  answer: string;
  /** 選填：揭曉時的解說 */
  explanation?: string;
  timeLimit?: number;
  /** 選填：主題（回合）；同一主題的題目連在一起出，沒填的歸在「未分類」 */
  topic?: string;
  /** 選填：揭曉時和解說一起顯示的圖片（data/images/ 底下的檔名） */
  explanationImage?: string;
  /** 選填：這題不抽的組（從抽組設定的組別扣掉這些再抽） */
  exclude?: GroupId[];
  /** 選填：測試題（流程照常，但不計分、不算上台次數） */
  practice?: boolean;
}

/** 知識王抽組設定：從哪些組裡抽、每題抽幾組（優先抽上台次數少的組） */
export interface QuizPick {
  groups: GroupId[];
  count: number;
}

/** 送到各畫面的知識王本題資訊 */
export interface QuizView {
  /** 本題被抽中上台的組（還沒抽組時為空陣列） */
  groups: GroupId[];
  /** 題目：代表都抽完、進入出題後才有 */
  text: string | null;
  imageUrl: string | null;
  /** 揭曉後才有 */
  answer: string | null;
  explanation: string | null;
  /** 解說圖片：揭曉後才有 */
  explanationImageUrl: string | null;
  /** 本題的主題；沒填主題的題目為 null */
  topic: QuizTopicInfo | null;
}

/** 知識王本題所屬的主題（回合） */
export interface QuizTopicInfo {
  name: string;
  /** 第幾個主題（從 1 開始）／本場共幾個主題（只算有名稱的） */
  round: number;
  rounds: number;
  /** 這個主題的第幾題（從 1 開始）／這個主題共幾題 */
  index: number;
  count: number;
  /** 這題是該主題的第一題、還沒抽組：投影顯示主題卡 */
  intro: boolean;
}

/** 題目（完整版，只有伺服器與管理員看得到正解） */
export interface Question {
  id: string;
  /** data/images/ 底下的檔名 */
  image: string;
  floor: Floor;
  x: number;
  y: number;
  answerName: string;
  timeLimit?: number;
  note?: string;
  /** 選填：解說圖片（data/images/ 底下的檔名），揭曉後主持人按「顯示解說圖片」才放到投影 */
  explanationImage?: string;
  /** 選填：測試題（流程照常，但不計分） */
  practice?: boolean;
}

/**
 * 本場要出哪些題目（只能在大廳設定）。
 * ids：勾選的題目（依出題順序）；空陣列 = 整個題庫。
 * shuffle：打亂順序；count：只取前 N 題（null = 全部）。
 */
export interface QuestionPlan {
  ids: string[];
  shuffle: boolean;
  count: number | null;
}

/** 揭曉後才公開的正解資訊 */
export interface RevealInfo {
  answer: MapPoint;
  answerName: string;
  note?: string;
  /** 解說圖片的網址（揭曉時就送出，讓投影先載入）；沒有附圖為 null */
  explanationImageUrl: string | null;
  /** 主持人已經按過「顯示解說圖片」（公布本題最佳後，投影換回地圖） */
  explanationShown: boolean;
  /** 本題最接近正解的人（最多 3 位，同分都列；黑板模式為空）。主持人按「顯示本題最佳」前為空。只有姓名、組別、得分與落點 */
  best: { name: string; group: GroupId; score: number; point: MapPoint }[];
}

/** 某組這題的抽籤結果 */
export interface DrawResult {
  /** 每次抽籤的流水號；重抽時會換新的，畫面靠它重播動畫 */
  seq: number;
  group: GroupId;
  /** 抽籤動畫上的候選人姓名（這題有作答的組員） */
  candidates: string[];
  /** 中選者；該組沒人作答時為 null */
  winnerId: string | null;
  winnerName: string | null;
  /** 揭曉前（黑板模式的抽代表、作答階段）一律是 0，避免提早透露 */
  score: number;
  /** 中選者這題的落點；揭曉前或沒有作答時為 null */
  winnerPoint: MapPoint | null;
  /** 中選者和正解的距離（同樓層才有，樓層錯為 -1）；揭曉前或沒有作答時為 null */
  winnerDistance: number | null;
  /** 抽出的時間（伺服器時間）；手機用它算抽籤動畫何時播完，重連後不用重等 */
  at: number;
  /** 知識王：有得分（答對或部分給分）為 true / 答錯為 false；還沒判或不是知識王為 null。揭曉前一律 null */
  correct: boolean | null;
  /** 知識王：給分比例（1 = 答對、0 = 答錯、之間 = 部分給分）；還沒判為 null。揭曉前一律 null */
  credit: number | null;
  /** 知識王：這位代表是該組推派的（沒有抽籤） */
  nominated?: boolean;
}

/** 某組在某一題的得分（排行榜「本題 +多少」與名次變化用） */
export interface RoundResult {
  group: GroupId;
  /** 本題得分（作廢的題目為 0） */
  delta: number;
  /** 加上本題之前的名次 */
  prevRank: number;
}

/** 已出過的某一題，各組的得分明細 */
export interface RoundHistory {
  /** 題目的唯一編號（跨兩個階段，作廢時用） */
  key: number;
  stage: Stage;
  /** 該階段的第幾題（從 0 開始） */
  qIndex: number;
  voided: boolean;
  scores: Partial<Record<GroupId, number>>;
}

export interface GroupStanding {
  group: GroupId;
  total: number;
  /** 同分並列 */
  rank: number;
}

/** 整場總結算的一列：兩關各自的分數、手動加減分與總分（名次與 standings 同一套） */
export interface FinaleRow extends GroupStanding {
  explore: number;
  quiz: number;
  /** 手動加減分（可能是負的） */
  adjust: number;
}

/** 所有畫面共用的遊戲進度 */
export interface CommonView {
  /** 伺服器送出這份狀態時的時間，前端用來校正時差 */
  serverNow: number;
  phase: Phase;
  /** 正在插播的畫面（投影顯示它，底下的遊戲停住）；沒有插播為 null */
  interlude: Interlude | null;
  /** 中場休息結束、停在下一個階段（stage）的大廳（phase 仍是 break）；投影和手機顯示大廳 */
  stageLobby: boolean;
  /** 冰封暫停中：投影和手機蓋上冰封畫面，倒數停住（deadline 為 null），不能作答 */
  frozen: boolean;
  /** 這一題這次開始倒數的時間；手機用它（不是 deadline）辨認同一次作答，冰封、插播後點過的圖釘還在 */
  attempt: number;
  /** 目前的階段；大廳時是「接下來要開始的階段」，中場營地、總結算與片尾固定是 explore（地質風格） */
  stage: Stage;
  /** 目前這一題的模式 */
  mode: QuestionMode;
  /** 目前階段的第幾題（從 0 開始）；大廳時為 -1 */
  qIndex: number;
  /** 目前階段的題數 */
  qTotal: number;
  /** 兩個階段各有幾題 */
  stageTotals: Record<Stage, number>;
  /** 知識王本題資訊；不是知識王時為 null */
  quiz: QuizView | null;
  /** 作答截止時間（伺服器時間，毫秒） */
  deadline: number | null;
  timeLimit: number;
  /** 目前這題是測試題（不計分） */
  practice: boolean;
  /** 揭曉後才有 */
  reveal: RevealInfo | null;
  /** 已經公布的抽籤結果（依抽出順序） */
  draws: DrawResult[];
  standings: GroupStanding[];
  /** 目前這一題各組得分與上一輪名次；大廳時為 null */
  lastRound: RoundResult[] | null;
  /** 已出過的每一題各組得分明細（依題號） */
  history: RoundHistory[];
  /**
   * 總結算：已經揭曉了幾組（由最後一名往第一名，主持人按一次揭曉一個名次，並列的同時揭曉）。
   * 不是總結算時為 0。
   */
  finalRevealed: number;
  /** 總結算目前在片尾的哪一段；不是總結算時為 "standings" */
  finalScene: FinalScene;
  /** 總結算的種類；不是總結算時為 "overall" */
  finalKind: FinalKind;
  /** 中場休息時，下一關是哪個階段（中場排在同一個階段中間時為 null） */
  breakNext: Stage | null;
  /** 整場總結算（finalKind 為 overall）時，各組的兩關分數與加減分，依名次排好（第 1 名在前）；其他時候為 null */
  finale: FinaleRow[] | null;
}

/**
 * 玩家加入用的網址資訊。
 * publicUrl：對外網址（例如 Cloudflare tunnel），有的話優先使用。
 * lanIp：伺服器在區域網路的 IP，沒有 publicUrl 時用「這個 IP + 目前頁面的埠號」。
 * tunnel：伺服器自動開的 Cloudflare tunnel 狀態（見 TunnelStatus）。
 */
export interface JoinInfo {
  publicUrl: string | null;
  lanIp: string | null;
  tunnel: TunnelStatus;
}

/**
 * off：沒有自動開 tunnel（一般啟動，或用 PUBLIC_URL 指定了網址）；
 * starting：cloudflared 啟動中；checking：已註冊，正在確認網址連得上；
 * unreachable：等了一陣子網址還是連不上，繼續重試中；up：網址確認可以用了；down：cloudflared 結束，等一下自動重開；
 * missing：這台電腦沒裝 cloudflared
 */
export type TunnelStatus = "off" | "starting" | "checking" | "unreachable" | "up" | "down" | "missing";

export interface GroupProgress {
  group: GroupId;
  joined: number;
  total: number;
  answered: number;
}

/** 投影畫面 */
export interface ScreenView extends CommonView {
  /** 題目照片網址（出題後才有） */
  imageUrl: string | null;
  groups: GroupProgress[];
  join: JoinInfo;
  /** 揭曉後：所有人的落點 */
  guesses: { group: GroupId; point: MapPoint }[];
}

/** 玩家畫面 */
export interface PlayerView extends CommonView {
  /** 尚未選人時：可選的名單 */
  roster: (PublicPlayer & { taken: boolean })[] | null;
  me: PublicPlayer | null;
  /** 這一題我的答案 */
  myGuess: MapPoint | null;
  /** 揭曉後才有 */
  myScore: number | null;
  myDistance: number | null;
  /**
   * 這支手機沒有身分時的原因（重新整理後也會保留）：
   * kicked = 被主持人剔除（不能選名字，roster 為 null）；unbound = 被解除綁定，可以重新選名字。
   */
  notice: "kicked" | "unbound" | null;
}

export interface AdminPlayerRow extends PublicPlayer {
  online: boolean;
  bound: boolean;
  answered: boolean;
  kicked: boolean;
  /** 現場新增的玩家（不在報名名單裡） */
  walkIn: boolean;
  /** 離線的話，最後一次在線的時間（伺服器時間）；在線或從沒連過為 null */
  lastSeen: number | null;
}

/** 已經出過的題目（管理員作廢用） */
export interface PlayedQuestion {
  /** 題目的唯一編號（跨兩個階段，作廢時帶回來） */
  key: number;
  stage: Stage;
  qIndex: number;
  answerName: string;
  voided: boolean;
}

/** 管理畫面 */
export interface AdminView extends CommonView {
  /** 目前進度的識別碼；主持人按「下一步」時帶回來，避免重送造成連跳兩步 */
  step: string;
  question: Question | null;
  /** 本題最佳（揭曉後就有，不用等主持人公布）；沒有人得分或黑板模式為空 */
  best: RevealInfo["best"];
  /** 揭曉中，按「下一步」會先顯示解說圖片 */
  explanationNext: boolean;
  /** 已經在投影公布本題最佳 */
  bestShown: boolean;
  /** 中場休息中，按「下一步」會先進哪個階段的大廳；直接出題或不在中場為 null */
  stageLobbyNext: Stage | null;
  /** 知識王目前這題（含答案） */
  quizQuestion: QuizQuestion | null;
  /** 知識王題庫（含答案） */
  quizBank: QuizQuestion[];
  quizPlan: QuestionPlan;
  /** 主持人排過的知識王主題順序（沒排過的主題接在後面，見 shared/quizTopics.ts） */
  quizTopics: string[];
  /** 依目前設定，知識王會出幾題 */
  quizPlanCount: number;
  quizPick: QuizPick;
  /** 本場知識王題目順序 */
  quizList: string[];
  /** 知識王本題各組的判定（揭曉前也看得到） */
  /** 值是給分比例：1 = 答對、0 = 答錯、之間 = 部分給分 */
  quizJudge: Partial<Record<GroupId, number>>;
  /** 知識王本題各組推派的代表（玩家 id），還沒公布的組才有意義 */
  quizNominees: Partial<Record<GroupId, string>>;
  /** 知識王各組本場已上台次數 */
  quizAppearances: Partial<Record<GroupId, number>>;
  /** 整個題庫（含正解，只有管理員看得到） */
  bank: Question[];
  plan: QuestionPlan;
  /** 依目前設定，開始後會出幾題 */
  planCount: number;
  /** 本場正在使用的題目（遊戲進行中不能修改或刪除） */
  playlist: string[];
  played: PlayedQuestion[];
  timeline: TimelineView;
  adjustments: Partial<Record<GroupId, number>>;
  /** 接下來開始的題目是否用黑板模式 */
  boardMode: boolean;
  /** 片尾 Star 停幾秒後回到排行榜（0 = 一直停著） */
  starSeconds: number;
  /** 黑板模式：主持人已輸入的各組答案（null = 放棄） */
  boardEntries: Partial<Record<GroupId, MapPoint | null>>;
  bankSize: number;
  groups: GroupProgress[];
  players: AdminPlayerRow[];
  join: JoinInfo;
  /** 目前連線中的投影畫面數 */
  screens: number;
  /** 報名名單匯入時被略過的列（屆次無法對應組別） */
  rosterSkipped: RosterSkip[];
}

export interface RosterSkip {
  /** CSV 的列號（含標題列，從 1 開始） */
  row: number;
  name: string;
  year: string;
}

/** 送出答案的回覆 */
export type SubmitAck = { ok: true } | { ok: false; error: string };
