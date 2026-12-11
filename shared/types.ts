import type { GroupId } from "./config.ts";

/** 送到前端的玩家資料：只有姓名與組別，不能有其他個資 */
export interface PublicPlayer {
  id: string;
  name: string;
  group: GroupId;
}

/** 單題流程的階段（見 docs/SPEC.md 第 3 節） */
export type Phase =
  | "lobby"
  | "question"
  | "locked"
  | "reveal"
  | "draw"
  | "leaderboard"
  | "final";

export type Role = "player" | "screen" | "admin";

/** 骨架階段的連線歡迎訊息；之後會換成完整的狀態快照 */
export interface HelloPayload {
  role: Role;
  serverTime: number;
  playerCount: number;
}
