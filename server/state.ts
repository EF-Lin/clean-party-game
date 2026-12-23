/**
 * 遊戲存檔：存檔格式（Persisted）、讀取舊存檔時補預設值、退回上一步要還原的欄位。
 * 新增狀態欄位時：在 Persisted 加欄位，並在 loadPersisted 的兩個分支（接續舊存檔、開新的一場）都給值；
 * 新遊戲要清掉的欄位，另外加到 game.ts 的 resetGame()。
 */
import { GROUPS, QUIZ, TIMING, type GroupId } from "../shared/config.ts";
import type { MapPoint } from "../shared/scoring.ts";
import type {
  DrawResult,
  FinalKind,
  FinalScene,
  Interlude,
  Phase,
  PublicPlayer,
  QuestionMode,
  QuestionPlan,
  QuizPick,
} from "../shared/types.ts";
import { FINAL_SCENES, INTERLUDES } from "../shared/types.ts";
import { loadState } from "./store.ts";

export interface PlayerRec extends PublicPlayer {
  /** 綁定的裝置 token；null = 尚未被選走 */
  token: string | null;
  /** 被管理員剔除：名字鎖定、不能作答、不會被抽中 */
  kicked: boolean;
  /** 現場新增（不在報名名單） */
  walkIn?: boolean;
  /** 被剔除時綁定的裝置 token：那支手機不能再選任何名字；加回時恢復綁定 */
  kickedToken?: string | null;
}

/** 存檔裡的抽籤結果（落點與距離在送出畫面時才由答案算出） */
export type StoredDraw = Omit<DrawResult, "winnerPoint" | "winnerDistance">;

export interface Answer {
  point: MapPoint;
  score: number;
  distance: number;
}

/** 存檔內容：伺服器重開後可以接續 */
export interface Persisted {
  version: 1;
  players: PlayerRec[];
  /** 本場地質探勘的題目 */
  playlist: string[];
  /** 本場酒精知識王的題目 */
  quizList: string[];
  /** 這場是知識王先玩（對調前開始的舊存檔）；現在開始的遊戲一律 false = 地質探勘先 */
  quizFirst: boolean;
  phase: Phase;
  /**
   * 目前題目的「唯一編號」：先玩的階段從 0 開始編，接著是後玩的階段（順序見 quizFirst）。
   * answers、draws、modes 等都用這個編號當 key。送到畫面時會換算成「該階段的第幾題」。
   */
  qIndex: number;
  deadline: number | null;
  /** answers[qIndex][playerId] */
  answers: Record<number, Record<string, Answer>>;
  /** draws[qIndex] */
  draws: Record<number, StoredDraw[]>;
  adjustments: Partial<Record<GroupId, number>>;
  /** 作廢的題目（不計分） */
  voided: number[];
  /** 抽籤流水號 */
  drawSeq: number;
  /** 流程每推進一次 +1；主持人按鈕用來避免重送 */
  rev: number;
  /** 本場出題設定（新遊戲不會清掉） */
  plan: QuestionPlan;
  /** 接下來開始的題目是否用黑板模式（主持人切換） */
  boardMode: boolean;
  /** 每一題實際使用的模式 */
  modes: Record<number, QuestionMode>;
  /** 黑板模式：主持人輸入的各組答案（null = 放棄） */
  board: Record<number, Partial<Record<GroupId, MapPoint | null>>>;
  /** 被主持人解除綁定的裝置 token（重新選名字前，手機顯示說明用） */
  unbound: string[];
  /** 總結算已經揭曉的組數 */
  finalRevealed: number;
  /** 總結算的片尾播到哪一段 */
  finalScene: FinalScene;
  /** 總結算的種類（探勘結算 / 整場總結算） */
  finalKind: FinalKind;
  /** 地質探勘結算已經播過（重玩或補出探勘的題目不會再播） */
  stageFinalDone: boolean;
  /** 片尾 Star 停幾秒後自動回到排行榜（0 = 一直停著；新遊戲不會清掉） */
  starSeconds: number;
  /** 知識王出題設定（新遊戲不會清掉） */
  quizPlan: QuestionPlan;
  /** 知識王抽組設定（新遊戲不會清掉） */
  quizPick: QuizPick;
  /** 知識王每題被抽中上台的組 */
  quizGroups: Record<number, GroupId[]>;
  /** 知識王各題各組的給分比例（1 = 答對、0 = 答錯；舊存檔是 true / false） */
  quizJudge: Record<number, Partial<Record<GroupId, number>>>;
  /** 知識王各題各組推派的代表（玩家 id）；輪到該組時直接用他，不抽籤 */
  quizNominees: Record<number, Partial<Record<GroupId, string>>>;
  /** 主持人排過的知識王主題順序 */
  quizTopics: string[];
  /** 中場休息排在哪一題（題目編號）之前；= 總題數表示最後一題之後；null = 不排 */
  breakAt: number | null;
  /** 排好的中場已經播過（播過就不會再自動播；改排程會重新排上） */
  breakDone: boolean;
  /** 這場不出的題目 id（排在該階段最後面，照順序不會輪到） */
  omitted: string[];
  /** 插播中：顯示哪個畫面；left = 插播時題目倒數還剩幾毫秒（插播期間倒數停住） */
  interlude: { kind: Interlude; left: number | null } | null;
  /** 冰封暫停中；left = 冰封時題目倒數還剩幾毫秒（冰封期間倒數停住） */
  frozen: { left: number | null } | null;
  /** 這一題這次開始倒數的時間（見 CommonView.attempt） */
  attempt: number;
  /** 地質探勘：揭曉後主持人已經按過「顯示本題最佳」 */
  bestShown: boolean;
  /** 地質探勘：揭曉後主持人已經按過「顯示解說圖片」 */
  explanationShown: boolean;
  /** 中場休息結束、停在下一個階段的大廳（phase 仍是 break），等主持人開始第一題 */
  stageLobby: boolean;
}

/** 退回上一步時要還原的欄位（題目順序、玩家、出題設定、手動加減分不在裡面） */
export const UNDO_FIELDS = [
  "phase",
  "qIndex",
  "answers",
  "draws",
  "board",
  "modes",
  "voided",
  "finalRevealed",
  "finalScene",
  "finalKind",
  "stageFinalDone",
  "quizGroups",
  "quizJudge",
  "quizNominees",
  "breakDone",
  "interlude",
  "omitted",
  "attempt",
  "bestShown",
  "explanationShown",
  "stageLobby",
] as const satisfies readonly (keyof Persisted)[];
/** 最多記住幾步 */
export const UNDO_LIMIT = 30;

const DEFAULT_QUIZ_PICK: QuizPick = { groups: GROUPS.map((g) => g.id), count: QUIZ.groupsPerQuestion };

/** 舊存檔的片尾段落：已刪除的 table（結算表）接到它的下一段 roll；不認得的值回到名次揭曉 */
/** 片尾 Star 的停留秒數：0–600 的整數，其他值用預設 */
export function normalizeStarSeconds(raw: unknown): number {
  return typeof raw === "number" && Number.isInteger(raw) && raw >= 0 && raw <= 600 ? raw : TIMING.starSeconds;
}

function normalizeFinalScene(raw: unknown): FinalScene {
  if (raw === "table") return "roll";
  return (FINAL_SCENES as readonly unknown[]).includes(raw) ? (raw as FinalScene) : "standings";
}

/** 舊存檔的知識王判定是 true / false，換成給分比例 */
function normalizeJudge(raw: Record<number, Partial<Record<GroupId, number | boolean>>>) {
  const out: Record<number, Partial<Record<GroupId, number>>> = {};
  for (const [k, judge] of Object.entries(raw)) {
    out[Number(k)] = Object.fromEntries(
      Object.entries(judge).map(([g, v]) => [g, v === true ? 1 : v === false ? 0 : v]),
    ) as Partial<Record<GroupId, number>>;
  }
  return out;
}

/**
 * 讀取存檔：有存檔就接續（舊存檔缺的欄位補上預設值、名單新增的人補進來），沒有就開新的一場。
 * resumed = 是否從存檔接續（接續時要重新排定倒數截止）。
 */
export function loadPersisted(roster: PublicPlayer[]): { state: Persisted; resumed: boolean } {
  const saved = loadState<Persisted>();
  if (saved?.version === 1) {
    // 舊存檔可能缺欄位，補上預設值
    const state: Persisted = {
      ...saved,
      voided: saved.voided ?? [],
      drawSeq: saved.drawSeq ?? 0,
      rev: saved.rev ?? 0,
      plan: saved.plan ?? { ids: [], shuffle: false, count: null },
      boardMode: saved.boardMode ?? false,
      modes: saved.modes ?? {},
      board: saved.board ?? {},
      unbound: saved.unbound ?? [],
      finalRevealed: saved.finalRevealed ?? 0,
      finalScene: normalizeFinalScene(saved.finalScene),
      finalKind: saved.finalKind === "explore" ? "explore" : "overall",
      stageFinalDone: saved.stageFinalDone ?? false,
      starSeconds: normalizeStarSeconds(saved.starSeconds),
      quizList: saved.quizList ?? [],
      // 沒有這個欄位 = 對調前的存檔：進行中的遊戲照原本的順序（知識王先）玩完
      quizFirst: saved.quizFirst ?? saved.phase !== "lobby",
      quizPlan: saved.quizPlan ?? { ids: [], shuffle: false, count: null },
      quizPick: saved.quizPick ?? DEFAULT_QUIZ_PICK,
      quizGroups: saved.quizGroups ?? {},
      quizJudge: normalizeJudge(saved.quizJudge ?? {}),
      quizNominees: saved.quizNominees ?? {},
      quizTopics: saved.quizTopics ?? [],
      // 舊存檔沒有時間軸：中場固定在兩個階段之間
      breakAt:
        saved.breakAt !== undefined
          ? saved.breakAt
          : (saved.quizList ?? []).length > 0 && saved.playlist.length > 0
            ? (saved.quizList ?? []).length
            : null,
      breakDone: saved.breakDone ?? (saved.phase === "break" || saved.qIndex >= (saved.quizList ?? []).length),
      omitted: saved.omitted ?? [],
      interlude: saved.interlude && INTERLUDES.includes(saved.interlude.kind) ? saved.interlude : null,
      frozen: saved.frozen ?? null,
      attempt: saved.attempt ?? 0,
      bestShown: saved.bestShown ?? false,
      explanationShown: saved.explanationShown ?? false,
      stageLobby: saved.stageLobby ?? false,
    };
    // 名單有新增的人就補進來；既有的人保留綁定狀態
    const known = new Set(saved.players.map((p) => p.id));
    for (const p of roster) {
      if (!known.has(p.id)) state.players.push({ ...p, token: null, kicked: false });
    }
    console.log(`[遊戲] 從存檔接續：階段 ${saved.phase}，第 ${saved.qIndex + 1} 題`);
    return { state, resumed: true };
  }
  return {
    resumed: false,
    state: {
      version: 1,
      players: roster.map((p) => ({ ...p, token: null, kicked: false })),
      playlist: [],
      phase: "lobby",
      qIndex: -1,
      deadline: null,
      answers: {},
      draws: {},
      adjustments: {},
      voided: [],
      drawSeq: 0,
      rev: 0,
      plan: { ids: [], shuffle: false, count: null },
      boardMode: false,
      modes: {},
      board: {},
      unbound: [],
      finalRevealed: 0,
      finalScene: "standings",
      finalKind: "overall",
      stageFinalDone: false,
      starSeconds: TIMING.starSeconds,
      quizList: [],
      quizFirst: false,
      quizPlan: { ids: [], shuffle: false, count: null },
      quizPick: DEFAULT_QUIZ_PICK,
      quizGroups: {},
      quizJudge: {},
      quizNominees: {},
      quizTopics: [],
      breakAt: null,
      breakDone: false,
      omitted: [],
      interlude: null,
      frozen: null,
      attempt: 0,
      bestShown: false,
      explanationShown: false,
      stageLobby: false,
    },
  };
}
