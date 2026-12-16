import { FLOORS, GROUPS, QUIZ, TIMING, type GroupId } from "../shared/config.ts";
import { distance, isValidPoint, score, type MapPoint } from "../shared/scoring.ts";
import type {
  AdminView,
  CommonView,
  DrawResult,
  FinalScene,
  GroupProgress,
  GroupStanding,
  JoinInfo,
  Phase,
  PlayerView,
  PublicPlayer,
  Question,
  QuestionMode,
  QuestionPlan,
  QuizPick,
  QuizQuestion,
  QuizTopicInfo,
  QuizView,
  RevealInfo,
  RosterSkip,
  RoundHistory,
  RoundResult,
  ScreenView,
  Stage,
  SubmitAck,
} from "../shared/types.ts";
import { FINAL_SCENES } from "../shared/types.ts";
import { deleteImage, normalizeQuestion, saveQuestions } from "./questions.ts";
import { normalizeQuiz, saveQuiz } from "./quiz.ts";
import { topicOrder, UNTITLED_TOPIC } from "../shared/quizTopics.ts";
import { loadState, saveState } from "./store.ts";

interface PlayerRec extends PublicPlayer {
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
type StoredDraw = Omit<DrawResult, "winnerPoint" | "winnerDistance">;

interface Answer {
  point: MapPoint;
  score: number;
  distance: number;
}

/** 存檔內容：伺服器重開後可以接續 */
interface Persisted {
  version: 1;
  players: PlayerRec[];
  /** 本場地質探勘的題目 */
  playlist: string[];
  /** 本場地質知識王的題目（排在地質探勘前面） */
  quizList: string[];
  phase: Phase;
  /**
   * 目前題目的「唯一編號」：先是知識王的題目（0 ~ quizList.length-1），接著是地質探勘的題目。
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
  /** 知識王出題設定（新遊戲不會清掉） */
  quizPlan: QuestionPlan;
  /** 知識王抽組設定（新遊戲不會清掉） */
  quizPick: QuizPick;
  /** 知識王每題被抽中上台的組 */
  quizGroups: Record<number, GroupId[]>;
  /** 知識王每題各組的判定 */
  /** 知識王各題各組的給分比例（1 = 答對、0 = 答錯；舊存檔是 true / false） */
  quizJudge: Record<number, Partial<Record<GroupId, number>>>;
  /** 主持人排過的知識王主題順序 */
  quizTopics: string[];
}

const DEFAULT_QUIZ_PICK: QuizPick = { groups: GROUPS.map((g) => g.id), count: QUIZ.groupsPerQuestion };

export type ActionResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): ActionResult => ({ ok: false, error });
const OK: ActionResult = { ok: true };

const isGroup = (g: unknown): g is GroupId => GROUPS.some((x) => x.id === g);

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
 * 遊戲狀態機。伺服器是唯一權威：計分、抽籤都在這裡。
 * 玩家身分一律用「裝置 token」查：剔除或解除綁定時清掉 token，那支手機就自動回到選人畫面。
 * 任何改變狀態的方法最後都要呼叫 this.changed()。
 */
export class Game {
  private s: Persisted;
  private bank: Question[];
  private quizBank: QuizQuestion[];
  /** token → 目前連線中的 socket 數 */
  private online = new Map<string, number>();
  /** token → 最後一次離線的時間 */
  private lastSeen = new Map<string, number>();
  private lockTimer: NodeJS.Timeout | null = null;
  /** 連線中的投影畫面數 */
  private screens = 0;
  public join: JoinInfo = { publicUrl: null, lanIp: null, tunnel: "off" };
  public rosterSkipped: RosterSkip[] = [];

  constructor(
    roster: PublicPlayer[],
    bank: Question[],
    quizBank: QuizQuestion[],
    private onChange: () => void,
  ) {
    this.bank = bank;
    this.quizBank = quizBank;
    const saved = loadState<Persisted>();
    if (saved?.version === 1) {
      // 舊存檔可能缺欄位，補上預設值
      this.s = {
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
        finalScene: saved.finalScene ?? "standings",
        quizList: saved.quizList ?? [],
        quizPlan: saved.quizPlan ?? { ids: [], shuffle: false, count: null },
        quizPick: saved.quizPick ?? DEFAULT_QUIZ_PICK,
        quizGroups: saved.quizGroups ?? {},
        quizJudge: normalizeJudge(saved.quizJudge ?? {}),
        quizTopics: saved.quizTopics ?? [],
      };
      // 名單有新增的人就補進來；既有的人保留綁定狀態
      const known = new Set(saved.players.map((p) => p.id));
      for (const p of roster) {
        if (!known.has(p.id)) this.s.players.push({ ...p, token: null, kicked: false });
      }
      console.log(`[遊戲] 從存檔接續：階段 ${saved.phase}，第 ${saved.qIndex + 1} 題`);
      this.scheduleLock();
    } else {
      this.s = {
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
        quizList: [],
        quizPlan: { ids: [], shuffle: false, count: null },
        quizPick: DEFAULT_QUIZ_PICK,
        quizGroups: {},
        quizJudge: {},
        quizTopics: [],
      };
    }
  }

  // ───────── 內部工具 ─────────

  private changed() {
    saveState(this.s);
    this.onChange();
  }

  /** 流程推進（主持人按鈕的防重送依據） */
  private stepped() {
    this.s.rev++;
    this.changed();
  }

  /** 兩個階段合起來的總題數 */
  private get totalCount() {
    return this.s.quizList.length + this.s.playlist.length;
  }

  /** 某個題目編號屬於哪個階段 */
  private stageOf(key: number): Stage {
    return key < this.s.quizList.length ? "quiz" : "explore";
  }

  /** 題目編號 → 該階段的第幾題 */
  private relIndex(key: number) {
    return this.stageOf(key) === "quiz" ? key : key - this.s.quizList.length;
  }

  /** 地質探勘的題目（知識王的題目編號回傳 null） */
  private questionAt(key: number): Question | null {
    if (this.stageOf(key) !== "explore") return null;
    const id = this.s.playlist[key - this.s.quizList.length];
    return id ? (this.bank.find((q) => q.id === id) ?? null) : null;
  }

  private get question(): Question | null {
    return this.questionAt(this.s.qIndex);
  }

  /** 知識王的題目 */
  private quizAt(key: number): QuizQuestion | null {
    if (key < 0 || this.stageOf(key) !== "quiz") return null;
    const id = this.s.quizList[key];
    return id ? (this.quizBank.find((q) => q.id === id) ?? null) : null;
  }

  private get timeLimit(): number {
    return (this.quizAt(this.s.qIndex) ?? this.question)?.timeLimit ?? TIMING.defaultTimeLimit;
  }

  /** 目前的階段；大廳時是接下來要開始的階段 */
  private get stage(): Stage {
    if (this.s.phase === "lobby") return this.quizPlanIds(false).length ? "quiz" : "explore";
    // 中場休息：知識王已經結束，畫面先換成地質探勘
    if (this.s.phase === "break" || this.s.qIndex < 0) return "explore";
    return this.stageOf(this.s.qIndex);
  }

  private answersOf(qIndex = this.s.qIndex): Record<string, Answer> {
    return (this.s.answers[qIndex] ??= {});
  }

  private drawsOf(qIndex = this.s.qIndex): StoredDraw[] {
    return (this.s.draws[qIndex] ??= []);
  }

  private player(id: unknown): PlayerRec | undefined {
    return typeof id === "string" ? this.s.players.find((p) => p.id === id) : undefined;
  }

  private byToken(token: string | undefined): PlayerRec | undefined {
    if (!token) return undefined;
    return this.s.players.find((p) => p.token === token && !p.kicked);
  }

  private isOnline(p: PlayerRec) {
    return !!p.token && this.online.has(p.token);
  }

  /** 倒數結束 + 寬限後自動鎖定 */
  private scheduleLock() {
    if (this.lockTimer) clearTimeout(this.lockTimer);
    this.lockTimer = null;
    if (this.s.phase !== "question" || this.s.deadline === null) return;
    const wait = this.s.deadline + TIMING.graceMs - Date.now();
    const qIndex = this.s.qIndex;
    this.lockTimer = setTimeout(
      () => {
        if (this.s.phase === "question" && this.s.qIndex === qIndex) this.lock();
      },
      Math.max(0, wait),
    );
  }

  private get mode(): QuestionMode {
    return this.s.modes[this.s.qIndex] ?? "phone";
  }

  /**
   * 開始一題。
   * 一般模式：直接出題倒數。
   * 黑板模式：先進入「抽代表」階段，五組都抽完才出題倒數。
   */
  private beginQuestion(qIndex: number) {
    this.s.qIndex = qIndex;
    this.s.answers[qIndex] = {};
    this.s.draws[qIndex] = [];
    this.s.board[qIndex] = {};
    if (this.stageOf(qIndex) === "quiz") {
      // 知識王：先抽組、抽代表，再出題
      this.s.modes[qIndex] = "quiz";
      this.s.quizGroups[qIndex] = [];
      this.s.quizJudge[qIndex] = {};
      this.s.phase = "draw";
      this.s.deadline = null;
      this.scheduleLock();
      return;
    }
    this.s.modes[qIndex] = this.s.boardMode ? "board" : "phone";
    if (this.s.boardMode) {
      this.s.phase = "draw";
      this.s.deadline = null;
      this.scheduleLock();
    } else {
      this.startCountdown();
    }
  }

  /** 出題並開始倒數 */
  private startCountdown() {
    this.s.phase = "question";
    this.s.deadline = Date.now() + this.timeLimit * 1000;
    this.scheduleLock();
  }

  /** 黑板模式：還沒輸入答案的組別（沒有代表的組別視為已放棄） */
  private missingBoardGroups(): string[] {
    const entries = this.s.board[this.s.qIndex] ?? {};
    return this.drawsOf()
      .filter((d) => d.winnerId !== null && !(d.group in entries))
      .map((d) => GROUPS.find((g) => g.id === d.group)!.name);
  }

  /** 知識王：抽中的組裡還沒判定對錯的（沒有代表的組不用判） */
  private missingJudge(): string[] {
    const judge = this.s.quizJudge[this.s.qIndex] ?? {};
    return this.drawsOf()
      .filter((d) => d.winnerId !== null && !(d.group in judge))
      .map((d) => GROUPS.find((g) => g.id === d.group)!.name);
  }

  /** 知識王：各組在本場已上台的次數。抽組時不含目前這題（重新抽組才不會算到自己） */
  private quizAppearances(includeCurrent = false): Partial<Record<GroupId, number>> {
    const out: Partial<Record<GroupId, number>> = {};
    for (const [k, groups] of Object.entries(this.s.quizGroups)) {
      if (Number(k) > this.s.qIndex || (Number(k) === this.s.qIndex && !includeCurrent)) continue;
      for (const g of groups) out[g] = (out[g] ?? 0) + 1;
    }
    return out;
  }

  /** 知識王：依抽組設定抽出這題上台的組（上台次數少的優先，同次數隨機） */
  private pickQuizGroups(): GroupId[] {
    const eligible = this.s.quizPick.groups.filter(isGroup);
    const count = Math.max(1, Math.min(this.s.quizPick.count, eligible.length));
    const seen = this.quizAppearances();
    const shuffled = [...eligible];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    // 有參與者的組優先（沒人加入的組抽到也沒有代表），其次是上台次數少的組
    const hasPlayers = (g: GroupId) => this.s.players.some((p) => p.group === g && !p.kicked && p.token !== null);
    const chosen = shuffled
      .sort((a, b) => Number(hasPlayers(b)) - Number(hasPlayers(a)) || (seen[a] ?? 0) - (seen[b] ?? 0))
      .slice(0, count);
    // 投影依組別順序顯示
    return GROUPS.map((g) => g.id).filter((id) => chosen.includes(id));
  }

  /** 前往下一題；沒有下一題就到總結算 */
  private gotoNext() {
    if (this.s.qIndex + 1 < this.totalCount) {
      this.beginQuestion(this.s.qIndex + 1);
    } else {
      this.s.phase = "final";
      this.s.deadline = null;
      this.s.finalRevealed = 0;
      this.s.finalScene = "standings";
      this.scheduleLock();
    }
  }

  /**
   * 抽一組的代表。
   * 一般模式：從這題有作答、沒被剔除的人裡抽。
   * 黑板模式：還沒作答，從這組所有沒被剔除的人裡抽（不用手機也能被抽到）。
   */
  private makeDraw(group: GroupId, exclude?: string | null): StoredDraw {
    const answers = this.answersOf();
    const board = this.mode === "board" || this.mode === "quiz";
    let pool = this.s.players.filter((p) => p.group === group && !p.kicked && (board || answers[p.id]));
    if (this.mode === "quiz") {
      // 知識王：只從參與者（已經用手機選了名字的人）裡抽；斷線不影響
      pool = pool.filter((p) => p.token !== null);
      // 知識王：同一場盡量不抽到已經上過台的人；全組都上過了才重新輪
      const used = new Set<string>();
      for (const [k, list] of Object.entries(this.s.draws)) {
        if (Number(k) < this.s.qIndex && this.s.modes[Number(k)] === "quiz") {
          for (const d of list) if (d.winnerId) used.add(d.winnerId);
        }
      }
      const fresh = pool.filter((p) => !used.has(p.id));
      if (fresh.length) pool = fresh;
    }
    // 重抽時盡量不要抽到同一個人
    const pickFrom = pool.length > 1 && exclude ? pool.filter((p) => p.id !== exclude) : pool;
    const winner = pickFrom.length ? pickFrom[Math.floor(Math.random() * pickFrom.length)] : null;
    return {
      seq: ++this.s.drawSeq,
      group,
      candidates: pool.map((p) => p.name),
      winnerId: winner?.id ?? null,
      winnerName: winner?.name ?? null,
      score: winner && answers[winner.id] ? answers[winner.id].score : 0,
      at: Date.now(),
      correct: null,
      credit: null,
    };
  }

  // ───────── 連線 ─────────

  connect(token: string) {
    if (!token) return;
    this.online.set(token, (this.online.get(token) ?? 0) + 1);
    this.lastSeen.delete(token);
    this.onChange();
  }

  disconnect(token: string) {
    if (!token) return;
    const n = (this.online.get(token) ?? 0) - 1;
    if (n <= 0) {
      this.online.delete(token);
      this.lastSeen.set(token, Date.now());
    } else {
      this.online.set(token, n);
    }
    this.onChange();
  }

  /** 投影畫面連線數（由 socket 層回報） */
  setScreens(n: number) {
    if (n === this.screens) return;
    this.screens = n;
    this.onChange();
  }

  // ───────── 玩家動作 ─────────

  /** 玩家選自己的名字，綁定這台裝置 */
  claim(token: string, playerId: unknown): ActionResult {
    if (!token) return fail("裝置識別碼遺失，請重新整理");
    if (this.byToken(token)) return fail("你已經選過名字了");
    if (this.isKickedToken(token)) return fail("你已經被主持人移出遊戲，有問題請找主持人");
    const p = this.player(playerId);
    if (!p) return fail("找不到這個名字");
    if (p.kicked) return fail("這個名字目前無法使用，請找主持人");
    if (p.token && p.token !== token) return fail("這個名字已經被別的手機選走了，請找主持人");
    p.token = token;
    this.s.unbound = this.s.unbound.filter((t) => t !== token);
    this.changed();
    return OK;
  }

  private isKickedToken(token: string) {
    return this.s.players.some((p) => p.kicked && p.kickedToken === token);
  }

  submit(token: string, qIndex: unknown, point: unknown): SubmitAck {
    const p = this.byToken(token);
    if (!p) return fail("你目前無法作答，請找主持人");
    // 前端送的是「該階段的第幾題」
    if (this.stageOf(this.s.qIndex) !== "explore" || qIndex !== this.relIndex(this.s.qIndex)) {
      return fail("這一題已經結束了");
    }
    if (this.mode !== "phone") return fail("這題不用手機作答，請看前面！");
    const answers = this.answersOf();
    // 重送的答案：已經收過就直接回 ok（同一題只記錄一次）
    if (answers[p.id]) return OK;
    if (this.s.phase !== "question" || this.s.deadline === null) return fail("時間到了");
    if (Date.now() > this.s.deadline + TIMING.graceMs) return fail("時間到了");
    if (!isValidPoint(point, FLOORS)) return fail("座標格式錯誤");
    const q = this.question!;
    const answer: MapPoint = { floor: q.floor, x: q.x, y: q.y };
    answers[p.id] = {
      point: { floor: point.floor, x: point.x, y: point.y },
      score: score(point, answer),
      distance: point.floor === q.floor ? distance(point, answer) : -1,
    };
    this.changed();
    return OK;
  }

  // ───────── 主持人：流程 ─────────

  private stepKey() {
    return `${this.s.rev}`;
  }

  /**
   * 依目前階段，推進到下一步。
   * expect：主持人按下按鈕時看到的進度；和現在不同就拒絕，
   * 避免網路不穩造成同一個按鈕被重送、連跳兩步。
   */
  advance(expect?: unknown): ActionResult {
    if (expect !== undefined && expect !== this.stepKey()) {
      return fail("畫面已經更新過了，請確認後再按一次");
    }
    switch (this.s.phase) {
      case "lobby": {
        const quiz = this.quizPlanIds(true);
        const ids = this.planIds(true);
        if (quiz.length + ids.length === 0) return fail("沒有可以出的題目，請先在題庫新增題目");
        this.s.quizList = quiz;
        this.s.playlist = ids;
        this.beginQuestion(0);
        break;
      }
      case "question":
        // 知識王：題目先顯示，主持人再按「開始倒數」
        if (this.mode === "quiz" && this.s.deadline === null) {
          this.startCountdown();
          break;
        }
        return this.lock();
      case "locked": {
        if (this.mode === "board") {
          const missing = this.missingBoardGroups();
          if (missing.length) return fail(`還沒輸入答案：${missing.join("、")}`);
        }
        // 一般模式：時間到先一組一組抽人，抽完才揭曉正解和被抽中者的分數
        if (this.mode === "phone") {
          this.drawsOf().push(this.makeDraw(GROUPS[0].id));
          this.s.phase = "draw";
          break;
        }
        this.s.phase = "reveal";
        break;
      }
      case "reveal":
      case "draw": {
        const draws = this.drawsOf();
        if (this.mode === "quiz") {
          if (this.s.phase === "reveal") {
            const missing = this.missingJudge();
            if (missing.length) return fail(`還沒判定對錯：${missing.join("、")}`);
            this.s.phase = "leaderboard";
            break;
          }
          // 抽人階段：先抽組 → 一組一組抽代表 → 顯示題目（還不倒數）
          const groups = this.s.quizGroups[this.s.qIndex] ?? [];
          if (groups.length === 0) {
            this.s.quizGroups[this.s.qIndex] = this.pickQuizGroups();
            break;
          }
          const nextGroup = groups.find((g) => !draws.some((d) => d.group === g));
          if (nextGroup) {
            draws.push(this.makeDraw(nextGroup));
          } else {
            this.s.phase = "question";
            this.s.deadline = null;
            this.scheduleLock();
          }
          break;
        }
        // 揭曉之後就看排行榜（一般模式在揭曉前抽人；黑板模式的分數由主持人輸入算好）
        if (this.s.phase === "reveal") {
          this.s.phase = "leaderboard";
          break;
        }
        const next = GROUPS.find((g) => !draws.some((d) => d.group === g.id));
        if (next) {
          draws.push(this.makeDraw(next.id));
          this.s.phase = "draw";
        } else if (this.mode === "board") {
          // 黑板模式：五組代表都抽完 → 出題倒數
          this.startCountdown();
        } else {
          // 一般模式：五組都抽完 → 揭曉
          this.s.phase = "reveal";
        }
        break;
      }
      case "leaderboard":
        // 知識王的最後一題之後、地質探勘開始之前，先進中場休息（活動中間會休息）
        if (
          this.stageOf(this.s.qIndex) === "quiz" &&
          this.s.qIndex + 1 === this.s.quizList.length &&
          this.s.playlist.length > 0
        ) {
          this.s.phase = "break";
          this.s.deadline = null;
          this.scheduleLock();
          break;
        }
        this.gotoNext();
        break;
      case "break":
        this.gotoNext();
        break;
      case "final": {
        // 由最後一名往第一名，一次揭曉一個名次（並列的同時揭曉）
        const order = [...this.standings()].sort((a, b) => b.rank - a.rank);
        if (this.s.finalRevealed < order.length) {
          const rank = order[this.s.finalRevealed].rank;
          this.s.finalRevealed += order.filter((x) => x.rank === rank).length;
          break;
        }
        // 名次都揭曉了：接著一段一段播片尾（結算表 → 製作名單 → 退休動畫）
        const next = FINAL_SCENES[FINAL_SCENES.indexOf(this.s.finalScene) + 1];
        if (!next) return fail("遊戲已經結束");
        this.s.finalScene = next;
        break;
      }
    }
    this.stepped();
    return OK;
  }

  lock(): ActionResult {
    if (this.s.phase !== "question") return fail("現在不是作答時間");
    this.s.phase = "locked";
    this.scheduleLock();
    this.stepped();
    return OK;
  }

  /** 跳過本題：本題作廢（不計分），直接進下一題 */
  skip(): ActionResult {
    if (["lobby", "break", "final"].includes(this.s.phase)) return fail("現在沒有進行中的題目");
    if (!this.s.voided.includes(this.s.qIndex)) this.s.voided.push(this.s.qIndex);
    this.gotoNext();
    this.stepped();
    return OK;
  }

  /** 作廢 / 恢復某一題的分數 */
  toggleVoid(qIndex: unknown /* 題目編號 key */): ActionResult {
    if (typeof qIndex !== "number" || !this.s.draws[qIndex]) return fail("找不到這一題");
    const i = this.s.voided.indexOf(qIndex);
    if (i >= 0) this.s.voided.splice(i, 1);
    else this.s.voided.push(qIndex);
    this.changed();
    return OK;
  }

  /** 切換「接下來的題目用黑板模式」 */
  setBoardMode(on: unknown): ActionResult {
    this.s.boardMode = on === true;
    this.changed();
    return OK;
  }

  /**
   * 黑板模式：主持人輸入某組代表在黑板上標的位置。point = null 表示放棄（0 分）。
   * 出題中或鎖定後都可以輸入，揭曉前都可以改。
   */
  boardAnswer(group: unknown, point: unknown): ActionResult {
    if (this.mode !== "board") return fail("這題不是黑板模式");
    if (this.s.phase !== "question" && this.s.phase !== "locked") return fail("現在不能輸入答案");
    if (!isGroup(group)) return fail("組別錯誤");
    const d = this.drawsOf().find((x) => x.group === group);
    if (!d || !d.winnerId) return fail("這組沒有代表");
    if (point !== null && !isValidPoint(point, FLOORS)) return fail("座標格式錯誤");
    const answers = this.answersOf();
    const entries = (this.s.board[this.s.qIndex] ??= {});
    if (point === null) {
      entries[group] = null;
      delete answers[d.winnerId];
      d.score = 0;
    } else {
      const q = this.question!;
      const answer: MapPoint = { floor: q.floor, x: q.x, y: q.y };
      const p: MapPoint = { floor: point.floor, x: point.x, y: point.y };
      entries[group] = p;
      // 存成代表的答案：揭曉畫面、計分、存檔檢查都跟一般模式共用
      answers[d.winnerId] = {
        point: p,
        score: score(p, answer),
        distance: p.floor === q.floor ? distance(p, answer) : -1,
      };
      d.score = answers[d.winnerId].score;
    }
    this.changed();
    return OK;
  }

  /** 知識王：設定抽組條件（從哪些組抽、每題幾組），下一次抽組時生效 */
  setQuizPick(raw: unknown): ActionResult {
    const p = (raw ?? {}) as Record<string, unknown>;
    const groups = Array.isArray(p.groups) ? [...new Set(p.groups.filter(isGroup))] : [];
    if (groups.length === 0) return fail("至少要選一組");
    const count = typeof p.count === "number" ? Math.floor(p.count) : QUIZ.groupsPerQuestion;
    if (count < 1 || count > GROUPS.length) return fail("抽組數量錯誤");
    this.s.quizPick = { groups: GROUPS.map((g) => g.id).filter((id) => groups.includes(id)), count };
    this.changed();
    return OK;
  }

  /** 知識王：重新抽組（只能在抽人階段；已抽的代表會一起清掉） */
  quizRepick(): ActionResult {
    if (this.mode !== "quiz" || this.s.phase !== "draw") return fail("只能在出題前重新抽組");
    this.s.quizGroups[this.s.qIndex] = this.pickQuizGroups();
    this.s.draws[this.s.qIndex] = [];
    this.stepped();
    return OK;
  }

  /**
   * 知識王：判定某組的給分比例（1 = 答對、0 = 答錯、之間 = 部分給分）/ 取消判定（null）。時間到之後都可以改。
   * 也接受舊的 true / false。
   */
  quizJudge(group: unknown, raw: unknown): ActionResult {
    if (this.mode !== "quiz") return fail("這題不是地質知識王");
    if (!["locked", "reveal", "leaderboard"].includes(this.s.phase)) return fail("時間到之後才能判定對錯");
    if (!isGroup(group)) return fail("組別錯誤");
    const d = this.drawsOf().find((x) => x.group === group);
    if (!d || !d.winnerId) return fail("這組沒有代表");
    const credit = raw === true ? 1 : raw === false ? 0 : raw;
    if (credit !== null && !(typeof credit === "number" && credit >= 0 && credit <= 1)) return fail("判定格式錯誤");
    const judge = (this.s.quizJudge[this.s.qIndex] ??= {});
    if (credit === null) delete judge[group];
    else judge[group] = credit;
    d.credit = credit;
    d.correct = credit === null ? null : credit > 0;
    d.score = credit === null ? 0 : Math.round(QUIZ.correctScore * credit);
    this.changed();
    return OK;
  }

  /** 重抽某一組（本題）。投影會重播輪盤 */
  redraw(group: unknown): ActionResult {
    if (this.mode === "board" || this.mode === "quiz") {
      // 黑板模式只能在出題前（抽代表階段）重抽，例如被抽到的人不在現場
      if (this.s.phase !== "draw") return fail("只能在出題前重抽代表");
    } else if (!["draw", "reveal", "leaderboard"].includes(this.s.phase)) {
      return fail("現在不是抽籤階段");
    }
    if (!isGroup(group)) return fail("組別錯誤");
    const draws = this.drawsOf();
    const i = draws.findIndex((d) => d.group === group);
    if (i < 0) return fail("這組還沒抽過");
    const [old] = draws.splice(i, 1);
    // 放到最後面，投影上就會變成「正在抽的這一組」
    draws.push(this.makeDraw(group, old.winnerId));
    this.s.phase = "draw";
    this.stepped();
    return OK;
  }

  /** 新遊戲：分數與進度歸零，名單綁定與題庫保留 */
  resetGame(): ActionResult {
    Object.assign(this.s, {
      playlist: [],
      phase: "lobby",
      qIndex: -1,
      deadline: null,
      answers: {},
      draws: {},
      adjustments: {},
      voided: [],
      modes: {},
      board: {},
      finalRevealed: 0,
      finalScene: "standings",
      quizList: [],
      quizGroups: {},
      quizJudge: {},
    } satisfies Partial<Persisted>);
    this.scheduleLock();
    this.stepped();
    return OK;
  }

  // ───────── 主持人：出題設定與題庫 ─────────

  /** 地質探勘：依出題設定算出題目清單 */
  private planIds(doShuffle: boolean): string[] {
    return this.planIdsFor(this.bank, this.s.plan, doShuffle);
  }

  /** 依出題設定算出題目清單。shuffle=false 時不打亂（只用來算題數） */
  private planIdsFor(bank: { id: string }[], plan: QuestionPlan, doShuffle: boolean): string[] {
    const exists = new Set(bank.map((q) => q.id));
    let ids = plan.ids.length ? plan.ids.filter((id) => exists.has(id)) : bank.map((q) => q.id);
    if (plan.shuffle && doShuffle) {
      ids = [...ids];
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
    }
    return plan.count ? ids.slice(0, plan.count) : ids;
  }

  /**
   * 知識王：依出題設定算出題目清單，同一主題的題目連在一起、主題依主持人排的順序。
   * 打亂只在同一主題內打亂；「只出 N 題」在排好之後取前 N 題。
   */
  private quizPlanIds(doShuffle: boolean): string[] {
    const plan = this.s.quizPlan;
    const picked = this.planIdsFor(this.quizBank, { ...plan, shuffle: false, count: null }, false);
    const order = topicOrder(this.quizBank, this.s.quizTopics);
    const topicOf = (id: string) => this.quizBank.find((q) => q.id === id)?.topic ?? UNTITLED_TOPIC;
    const ids: string[] = [];
    for (const topic of order) {
      const group = picked.filter((id) => topicOf(id) === topic);
      if (plan.shuffle && doShuffle) {
        for (let i = group.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [group[i], group[j]] = [group[j], group[i]];
        }
      }
      ids.push(...group);
    }
    return plan.count ? ids.slice(0, plan.count) : ids;
  }

  private get inGame() {
    return this.s.phase !== "lobby" && this.s.phase !== "final";
  }

  setPlan(raw: unknown): ActionResult {
    if (this.s.phase !== "lobby") return fail("出題設定只能在大廳（遊戲開始前）修改");
    this.s.plan = this.parsePlan(raw, this.bank);
    this.changed();
    return OK;
  }

  /** 知識王出題設定 */
  setQuizPlan(raw: unknown): ActionResult {
    if (this.s.phase !== "lobby") return fail("出題設定只能在大廳（遊戲開始前）修改");
    this.s.quizPlan = this.parsePlan(raw, this.quizBank);
    this.changed();
    return OK;
  }

  /** 知識王主題順序 */
  setQuizTopics(raw: unknown): ActionResult {
    if (this.s.phase !== "lobby") return fail("出題設定只能在大廳（遊戲開始前）修改");
    if (!Array.isArray(raw)) return fail("主題順序格式錯誤");
    const topics = raw.filter((t): t is string => typeof t === "string");
    this.s.quizTopics = [...new Set(topics)];
    this.changed();
    return OK;
  }

  private parsePlan(raw: unknown, bank: { id: string }[]): QuestionPlan {
    const p = (raw ?? {}) as Record<string, unknown>;
    const exists = new Set(bank.map((q) => q.id));
    const ids = Array.isArray(p.ids) ? p.ids.filter((x): x is string => typeof x === "string" && exists.has(x)) : [];
    const count = typeof p.count === "number" && p.count > 0 ? Math.floor(p.count) : null;
    return { ids: [...new Set(ids)], shuffle: p.shuffle === true, count };
  }

  /** 照片還有沒有被任何一題用到（兩個題庫都要看） */
  private imageInUse(image: string) {
    return this.bank.some((x) => x.image === image) || this.quizBank.some((x) => x.image === image);
  }

  /** 新增或修改一題 */
  saveQuestion(raw: unknown): ActionResult {
    const q = normalizeQuestion(raw);
    if (typeof q === "string") return fail(q);
    if (this.inGame && this.s.playlist.includes(q.id)) {
      return fail("這題在本場遊戲中，遊戲進行時不能修改");
    }
    const i = this.bank.findIndex((x) => x.id === q.id);
    if (i >= 0) {
      const oldImage = this.bank[i].image;
      this.bank[i] = q;
      if (oldImage !== q.image && !this.imageInUse(oldImage)) deleteImage(oldImage);
    } else {
      this.bank.push(q);
    }
    saveQuestions(this.bank);
    this.changed();
    return OK;
  }

  deleteQuestion(id: unknown): ActionResult {
    const i = this.bank.findIndex((x) => x.id === id);
    if (i < 0) return fail("找不到這一題");
    if (this.s.playlist.includes(this.bank[i].id) && this.s.phase !== "lobby") {
      return fail("這題已經在本場遊戲中使用，請先開新遊戲再刪除");
    }
    const [removed] = this.bank.splice(i, 1);
    if (!this.imageInUse(removed.image)) deleteImage(removed.image);
    this.s.plan.ids = this.s.plan.ids.filter((x) => x !== removed.id);
    saveQuestions(this.bank);
    this.changed();
    return OK;
  }

  /** 新增或修改一題知識王題目 */
  saveQuiz(raw: unknown): ActionResult {
    const q = normalizeQuiz(raw);
    if (typeof q === "string") return fail(q);
    if (this.inGame && this.s.quizList.includes(q.id)) {
      return fail("這題在本場遊戲中，遊戲進行時不能修改");
    }
    const i = this.quizBank.findIndex((x) => x.id === q.id);
    if (i >= 0) {
      const oldImage = this.quizBank[i].image;
      this.quizBank[i] = q;
      if (oldImage && oldImage !== q.image && !this.imageInUse(oldImage)) deleteImage(oldImage);
    } else {
      this.quizBank.push(q);
    }
    saveQuiz(this.quizBank);
    this.changed();
    return OK;
  }

  deleteQuiz(id: unknown): ActionResult {
    const i = this.quizBank.findIndex((x) => x.id === id);
    if (i < 0) return fail("找不到這一題");
    if (this.s.quizList.includes(this.quizBank[i].id) && this.s.phase !== "lobby") {
      return fail("這題已經在本場遊戲中使用，請先開新遊戲再刪除");
    }
    const [removed] = this.quizBank.splice(i, 1);
    if (removed.image && !this.imageInUse(removed.image)) deleteImage(removed.image);
    this.s.quizPlan.ids = this.s.quizPlan.ids.filter((x) => x !== removed.id);
    saveQuiz(this.quizBank);
    this.changed();
    return OK;
  }

  // ───────── 主持人：玩家與分數 ─────────

  /**
   * 剔除：那支手機顯示「已被移出遊戲」、不能再選任何名字；
   * 這個名字鎖定、不能作答、不會被抽中。
   */
  kick(playerId: unknown): ActionResult {
    const p = this.player(playerId);
    if (!p) return fail("找不到這位玩家");
    if (p.kicked) return OK;
    p.kicked = true;
    p.kickedToken = p.token;
    p.token = null;
    this.changed();
    return OK;
  }

  /** 加回：解除鎖定；原本那支手機自動恢復身分，沒綁過手機的話可以重新選這個名字 */
  unkick(playerId: unknown): ActionResult {
    const p = this.player(playerId);
    if (!p) return fail("找不到這位玩家");
    if (!p.kicked) return OK;
    p.kicked = false;
    // 那支手機被剔除後不能選名字，不會綁到別人，可以直接恢復
    const t = p.kickedToken;
    if (t && !this.s.players.some((x) => x.token === t)) p.token = t;
    p.kickedToken = null;
    this.changed();
    return OK;
  }

  /** 解除裝置綁定：讓這個名字可以換一支手機登入（原本的手機會回到選人畫面） */
  unbind(playerId: unknown): ActionResult {
    const p = this.player(playerId);
    if (!p) return fail("找不到這位玩家");
    if (p.token && !this.s.unbound.includes(p.token)) this.s.unbound.push(p.token);
    p.token = null;
    this.changed();
    return OK;
  }

  setGroup(playerId: unknown, group: unknown): ActionResult {
    const p = this.player(playerId);
    if (!p) return fail("找不到這位玩家");
    if (!isGroup(group)) return fail("組別錯誤");
    p.group = group;
    this.changed();
    return OK;
  }

  addPlayer(name: unknown, group: unknown): ActionResult {
    const n = typeof name === "string" ? name.trim() : "";
    if (!n) return fail("請輸入名字");
    if (n.length > 20) return fail("名字太長了");
    if (!isGroup(group)) return fail("組別錯誤");
    if (this.s.players.some((p) => p.name === n)) return fail("已經有同名的玩家");
    this.s.players.push({ id: `w:${n}`, name: n, group, token: null, kicked: false, walkIn: true });
    this.changed();
    return OK;
  }

  /** 手動加減組別分數 */
  adjust(group: unknown, delta: unknown): ActionResult {
    if (!isGroup(group)) return fail("組別錯誤");
    if (typeof delta !== "number" || !Number.isFinite(delta)) return fail("分數格式錯誤");
    this.s.adjustments[group] = (this.s.adjustments[group] ?? 0) + Math.round(delta);
    this.changed();
    return OK;
  }

  // ───────── 各畫面的狀態快照 ─────────

  /** 各組累計分數與名次。exclude：不算這一題（用來求「上一輪名次」） */
  private standings(exclude?: number): GroupStanding[] {
    const totals = GROUPS.map((g) => {
      let total = this.s.adjustments[g.id] ?? 0;
      for (const [qi, list] of Object.entries(this.s.draws)) {
        if (this.s.voided.includes(Number(qi)) || Number(qi) === exclude) continue;
        // 目前這題揭曉前不算分，免得抽人時分數提早送出
        if (Number(qi) === this.s.qIndex && !this.scoresOpen()) continue;
        for (const d of list) if (d.group === g.id) total += d.score;
      }
      return { group: g.id as GroupId, total };
    });
    return totals.map((t) => ({
      ...t,
      rank: 1 + totals.filter((o) => o.total > t.total).length,
    }));
  }

  /** 某一題各組的得分（作廢 = 0；揭曉前一律 0） */
  private roundScores(qIndex: number): Partial<Record<GroupId, number>> {
    const out: Partial<Record<GroupId, number>> = {};
    const hidden = qIndex === this.s.qIndex && !this.scoresOpen();
    for (const d of this.s.draws[qIndex] ?? []) {
      out[d.group] = this.s.voided.includes(qIndex) || hidden ? 0 : d.score;
    }
    return out;
  }

  private lastRound(): RoundResult[] | null {
    if (this.s.qIndex < 0 || this.s.phase === "lobby") return null;
    const prev = this.standings(this.s.qIndex);
    const scores = this.roundScores(this.s.qIndex);
    return GROUPS.map((g) => ({
      group: g.id,
      delta: scores[g.id] ?? 0,
      prevRank: prev.find((x) => x.group === g.id)!.rank,
    }));
  }

  private history(): RoundHistory[] {
    if (this.s.phase === "lobby") return [];
    return Object.keys(this.s.draws)
      .map(Number)
      .filter((qi) => qi <= this.s.qIndex)
      .sort((a, b) => a - b)
      .map((qi) => ({
        key: qi,
        stage: this.stageOf(qi),
        qIndex: this.relIndex(qi),
        voided: this.s.voided.includes(qi),
        scores: this.roundScores(qi),
      }));
  }

  /** 知識王本題資訊：抽人時只有被抽中的組；出題後才有題目；揭曉後才有答案 */
  private quizView(): QuizView | null {
    if (["lobby", "break", "final"].includes(this.s.phase) || this.mode !== "quiz") return null;
    const q = this.quizAt(this.s.qIndex);
    const shown = this.s.phase !== "draw";
    const rev = this.revealed();
    return {
      groups: this.s.quizGroups[this.s.qIndex] ?? [],
      text: shown && q ? q.text : null,
      imageUrl: shown && q?.image ? `/images/${encodeURIComponent(q.image)}` : null,
      answer: rev && q ? q.answer : null,
      explanation: rev && q?.explanation ? q.explanation : null,
      topic: this.quizTopicInfo(),
    };
  }

  /** 本題所屬的主題：第幾個主題、主題內第幾題；該主題第一題還沒抽組時，投影顯示主題卡 */
  private quizTopicInfo(): QuizTopicInfo | null {
    const topics = this.s.quizList.map((id) => this.quizBank.find((q) => q.id === id)?.topic ?? UNTITLED_TOPIC);
    const k = this.s.qIndex;
    const name = topics[k];
    if (!name) return null;
    const named = [...new Set(topics.filter((t) => t))];
    const before = topics.slice(0, k).filter((t) => t === name).length;
    return {
      name,
      round: named.indexOf(name) + 1,
      rounds: named.length,
      index: before + 1,
      count: topics.filter((t) => t === name).length,
      intro: this.s.phase === "draw" && (this.s.quizGroups[k] ?? []).length === 0 && topics[k - 1] !== name,
    };
  }

  /** 本題最接近正解的人（一般模式；最多 3 位，同分都列） */
  private best(): RevealInfo["best"] {
    if (this.mode !== "phone") return [];
    const list = Object.entries(this.answersOf())
      .flatMap(([pid, a]) => {
        const p = this.player(pid);
        return p && !p.kicked && a.score > 0 ? [{ name: p.name, group: p.group, score: a.score }] : [];
      })
      .sort((a, b) => b.score - a.score);
    const cut = list[Math.min(2, list.length - 1)]?.score ?? 0;
    return list.filter((x) => x.score >= cut);
  }

  /** 送到畫面的抽籤結果：揭曉前隱藏分數與落點 */
  private publicDraws(): DrawResult[] {
    if (this.s.phase === "lobby") return [];
    const shown = this.revealed();
    const answers = this.answersOf();
    return this.drawsOf().map((d) => {
      const a = shown && d.winnerId ? answers[d.winnerId] : undefined;
      return {
        ...d,
        at: d.at ?? 0,
        score: shown ? d.score : 0,
        winnerPoint: a?.point ?? null,
        winnerDistance: a ? a.distance : null,
        correct: shown ? (d.correct ?? null) : null,
        credit: shown ? (d.credit ?? (d.correct == null ? null : d.correct ? 1 : 0)) : null,
      };
    });
  }

  private groupProgress(): GroupProgress[] {
    const answers = this.s.phase === "lobby" ? {} : this.answersOf();
    return GROUPS.map((g) => {
      const members = this.s.players.filter((p) => p.group === g.id && !p.kicked);
      return {
        group: g.id,
        total: members.length,
        joined: members.filter((p) => p.token).length,
        answered: members.filter((p) => answers[p.id]).length,
      };
    });
  }

  /** 目前這題的分數可以公開了嗎（揭曉之後，包含中場休息、總結算） */
  private scoresOpen(): boolean {
    return this.revealed() || this.s.phase === "break" || this.s.phase === "final";
  }

  private revealed(): boolean {
    // 抽人一律在揭曉前：一般模式時間到先抽人；黑板模式、知識王是出題前抽代表。抽人時還不能公開正解和分數
    return this.s.phase === "reveal" || this.s.phase === "leaderboard";
  }

  private common(): CommonView {
    const q = this.question;
    const showAnswer = this.revealed() && q;
    const stage = this.stage;
    const lobby = this.s.phase === "lobby";
    // 中場休息：知識王結束、地質探勘還沒開始，畫面像大廳一樣等主持人開始下一階段
    const pause = this.s.phase === "break";
    const stageTotals = lobby
      ? {
          quiz: this.quizPlanIds(false).length,
          explore: this.planIds(false).length,
        }
      : { quiz: this.s.quizList.length, explore: this.s.playlist.length };
    return {
      serverNow: Date.now(),
      phase: this.s.phase,
      stage,
      mode: lobby || pause ? (stage === "quiz" ? "quiz" : this.s.boardMode ? "board" : "phone") : this.mode,
      qIndex: lobby || pause || this.s.qIndex < 0 ? -1 : this.relIndex(this.s.qIndex),
      qTotal: stageTotals[stage],
      stageTotals,
      quiz: this.quizView(),
      deadline: this.s.deadline,
      timeLimit: this.timeLimit,
      // 正解只在揭曉後送出
      reveal: showAnswer
        ? {
            answer: { floor: q.floor, x: q.x, y: q.y },
            answerName: q.answerName,
            note: q.note,
            best: this.best(),
          }
        : null,
      draws: pause ? [] : this.publicDraws(),
      standings: this.standings(),
      lastRound: this.lastRound(),
      history: this.history(),
      finalRevealed: this.s.phase === "final" ? this.s.finalRevealed : 0,
      finalScene: this.s.phase === "final" ? this.s.finalScene : "standings",
    };
  }

  screenView(): ScreenView {
    const q = this.question;
    const showImage = q && this.s.phase !== "lobby" && this.s.phase !== "final";
    return {
      ...this.common(),
      imageUrl: showImage ? `/images/${encodeURIComponent(q.image)}` : null,
      groups: this.groupProgress(),
      join: this.join,
      guesses: this.revealed()
        ? Object.entries(this.answersOf()).flatMap(([pid, a]) => {
            const p = this.player(pid);
            return p && !p.kicked ? [{ group: p.group, point: a.point }] : [];
          })
        : [],
    };
  }

  playerView(token: string): PlayerView {
    const p = this.byToken(token);
    const me = p ? { id: p.id, name: p.name, group: p.group } : null;
    const a = me && this.s.phase !== "lobby" ? this.answersOf()[me.id] : undefined;
    const notice = me ? null : this.isKickedToken(token) ? "kicked" : this.s.unbound.includes(token) ? "unbound" : null;
    return {
      ...this.common(),
      notice,
      // 被剔除的手機不給名單
      roster: me || notice === "kicked"
        ? null
        : this.s.players
            .filter((x) => !x.kicked)
            .map((x) => ({ id: x.id, name: x.name, group: x.group, taken: x.token !== null })),
      me,
      myGuess: a?.point ?? null,
      myScore: a && this.revealed() ? a.score : null,
      myDistance: a && this.revealed() ? a.distance : null,
    };
  }

  adminView(): AdminView {
    const answers = this.s.phase === "lobby" ? {} : this.answersOf();
    return {
      ...this.common(),
      step: this.stepKey(),
      question: this.question,
      quizQuestion: this.quizAt(this.s.qIndex),
      quizBank: this.quizBank,
      quizPlan: this.s.quizPlan,
      quizTopics: this.s.quizTopics,
      quizPlanCount: this.quizPlanIds(false).length,
      quizPick: this.s.quizPick,
      quizList: this.s.quizList,
      quizJudge: this.s.quizJudge[this.s.qIndex] ?? {},
      quizAppearances: this.quizAppearances(true),
      bank: this.bank,
      plan: this.s.plan,
      planCount: this.planIds(false).length,
      playlist: this.s.playlist,
      bankSize: this.bank.length,
      groups: this.groupProgress(),
      join: this.join,
      screens: this.screens,
      rosterSkipped: this.rosterSkipped,
      adjustments: this.s.adjustments,
      boardMode: this.s.boardMode,
      boardEntries: this.s.board[this.s.qIndex] ?? {},
      played: Object.keys(this.s.draws)
        .map(Number)
        .filter((qi) => qi <= this.s.qIndex)
        .sort((a, b) => a - b)
        .map((qi) => ({
          key: qi,
          stage: this.stageOf(qi),
          qIndex: this.relIndex(qi),
          answerName:
            (this.stageOf(qi) === "quiz" ? this.quizAt(qi)?.answer : this.questionAt(qi)?.answerName) ??
            "（題目已刪除）",
          voided: this.s.voided.includes(qi),
        })),
      players: this.s.players.map((p) => ({
        id: p.id,
        name: p.name,
        group: p.group,
        online: this.isOnline(p),
        bound: p.token !== null,
        answered: !!answers[p.id],
        kicked: p.kicked,
        walkIn: !!p.walkIn,
        lastSeen: p.token && !this.isOnline(p) ? (this.lastSeen.get(p.token) ?? null) : null,
      })),
    };
  }
}
