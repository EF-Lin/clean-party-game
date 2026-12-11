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
  | "final"; // 總結算

export type Role = "player" | "screen" | "admin";

/** phone：玩家用手機作答；board：黑板模式（先抽代表，代表上台在黑板作答，主持人代為輸入） */
export type QuestionMode = "phone" | "board";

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
}

/** 某組這題的抽籤結果 */
export interface DrawResult {
  /** 每次抽籤的流水號；重抽時會換新的，畫面靠它重播動畫 */
  seq: number;
  group: GroupId;
  /** 輪盤上的候選人姓名（這題有作答的組員） */
  candidates: string[];
  /** 中選者；該組沒人作答時為 null */
  winnerId: string | null;
  winnerName: string | null;
  score: number;
}

export interface GroupStanding {
  group: GroupId;
  total: number;
  /** 同分並列 */
  rank: number;
}

/** 所有畫面共用的遊戲進度 */
export interface CommonView {
  /** 伺服器送出這份狀態時的時間，前端用來校正時差 */
  serverNow: number;
  phase: Phase;
  /** 目前這一題的模式 */
  mode: QuestionMode;
  /** 第幾題（從 0 開始）；大廳時為 -1 */
  qIndex: number;
  qTotal: number;
  /** 作答截止時間（伺服器時間，毫秒） */
  deadline: number | null;
  timeLimit: number;
  /** 揭曉後才有 */
  reveal: RevealInfo | null;
  /** 已經公布的抽籤結果（依抽出順序） */
  draws: DrawResult[];
  standings: GroupStanding[];
}

/**
 * 玩家加入用的網址資訊。
 * publicUrl：對外網址（例如 Cloudflare tunnel），有的話優先使用。
 * lanIp：伺服器在區域網路的 IP，沒有 publicUrl 時用「這個 IP + 目前頁面的埠號」。
 */
export interface JoinInfo {
  publicUrl: string | null;
  lanIp: string | null;
}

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
  qIndex: number;
  answerName: string;
  voided: boolean;
}

/** 管理畫面 */
export interface AdminView extends CommonView {
  /** 目前進度的識別碼；主持人按「下一步」時帶回來，避免重送造成連跳兩步 */
  step: string;
  question: Question | null;
  /** 整個題庫（含正解，只有管理員看得到） */
  bank: Question[];
  plan: QuestionPlan;
  /** 依目前設定，開始後會出幾題 */
  planCount: number;
  /** 本場正在使用的題目（遊戲進行中不能修改或刪除） */
  playlist: string[];
  played: PlayedQuestion[];
  adjustments: Partial<Record<GroupId, number>>;
  /** 接下來開始的題目是否用黑板模式 */
  boardMode: boolean;
  /** 黑板模式：主持人已輸入的各組答案（null = 放棄） */
  boardEntries: Partial<Record<GroupId, MapPoint | null>>;
  bankSize: number;
  groups: GroupProgress[];
  players: AdminPlayerRow[];
  join: JoinInfo;
}

/** 送出答案的回覆 */
export type SubmitAck = { ok: true } | { ok: false; error: string };
