import { FLOORS, GROUPS, QUIZ, TIMING, type GroupId } from "../shared/config.ts";
import { distance, isValidPoint, score, type MapPoint } from "../shared/scoring.ts";
import type {
  AdminView,
  CommonView,
  DrawResult,
  FinaleRow,
  FinalKind,
  GroupProgress,
  GroupStanding,
  Interlude,
  JoinInfo,
  PlayerView,
  PublicPlayer,
  Question,
  QuestionMode,
  QuestionPlan,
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
  TimelineItem,
  TimelineView,
} from "../shared/types.ts";
import { FINAL_SCENES, INTERLUDES } from "../shared/types.ts";
import { deleteImage, normalizeQuestion, saveQuestions } from "./questions.ts";
import { normalizeQuiz, saveQuiz } from "./quiz.ts";
import { topicOrder, UNTITLED_TOPIC } from "../shared/quizTopics.ts";
import { saveState } from "./store.ts";
import {
  loadPersisted,
  UNDO_FIELDS,
  UNDO_LIMIT,
  type Answer,
  type Persisted,
  type PlayerRec,
  type StoredDraw,
} from "./state.ts";
/** 玩家會看到的錯誤訊息（文字在 shared/content/playerMessages.json） */
import MSG from "../shared/content/playerMessages.json" with { type: "json" };

export type ActionResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): ActionResult => ({ ok: false, error });
const OK: ActionResult = { ok: true };

const isGroup = (g: unknown): g is GroupId => GROUPS.some((x) => x.id === g);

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
  /** 片尾 Star 停滿秒數後回到排行榜的計時（伺服器重開後從頭計） */
  private starTimer: NodeJS.Timeout | null = null;
  /** 退回上一步用的快照（只放記憶體：伺服器重開後就不能退回重開前的步驟） */
  private undoStack: string[] = [];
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
    const { state, resumed } = loadPersisted(roster);
    this.s = state;
    if (resumed) this.scheduleLock();
    this.scheduleStarReturn();
  }

  // ───────── 內部工具 ─────────

  private changed() {
    saveState(this.s);
    this.onChange();
  }

  /** 流程推進（主持人按鈕的防重送依據） */
  private stepped() {
    this.s.rev++;
    this.scheduleStarReturn();
    this.changed();
  }

  /** 投影現在是否停在片尾 Star（片尾播到這段，或插播 Star） */
  private get showingStar() {
    const it = this.s.interlude;
    if (it) return it.kind === "star";
    return this.s.phase === "final" && this.s.finalScene === "star";
  }

  /**
   * Star 出現時開始計時，停滿主持人設定的秒數後回到排行榜：
   * 片尾的 Star 退回名次表（再按下一步會重播製作名單），插播的 Star 結束插播。
   * 已經在計時就不重新起算；離開 Star 就取消。
   */
  private scheduleStarReturn(restart = false) {
    if (!this.showingStar || this.s.starSeconds <= 0) {
      if (this.starTimer) clearTimeout(this.starTimer);
      this.starTimer = null;
      return;
    }
    if (this.starTimer && !restart) return;
    if (this.starTimer) clearTimeout(this.starTimer);
    this.starTimer = setTimeout(() => {
      this.starTimer = null;
      // 冰封中不自動換頁，解除冰封後留給主持人操作
      if (!this.showingStar || this.frozen) return;
      if (this.s.interlude) this.leaveInterlude();
      else this.s.finalScene = "standings";
      this.stepped();
    }, this.s.starSeconds * 1000);
  }

  /** 主持人：片尾 Star 停幾秒後回到排行榜（0 = 一直停著） */
  setStarSeconds(sec: unknown): ActionResult {
    if (typeof sec !== "number" || !Number.isInteger(sec) || sec < 0 || sec > 600) {
      return fail("秒數要是 0 到 600 的整數");
    }
    this.s.starSeconds = sec;
    // 正在播 Star：從現在起重新計
    this.scheduleStarReturn(true);
    this.changed();
    return OK;
  }

  /** 兩個階段合起來的總題數 */
  private get totalCount() {
    return this.s.quizList.length + this.s.playlist.length;
  }

  /** 某個階段的題目編號從幾號開始（先玩的階段從 0，後玩的接在後面） */
  private stageStart(stage: Stage): number {
    if (this.s.quizFirst) return stage === "quiz" ? 0 : this.s.quizList.length;
    return stage === "explore" ? 0 : this.s.playlist.length;
  }

  /** 某個階段本場的題目 id */
  private stageList(stage: Stage): string[] {
    return stage === "quiz" ? this.s.quizList : this.s.playlist;
  }

  /** 某個題目編號屬於哪個階段 */
  private stageOf(key: number): Stage {
    const [first, second]: Stage[] = this.s.quizFirst ? ["quiz", "explore"] : ["explore", "quiz"];
    return key < this.stageStart(second) ? first : second;
  }

  /** 題目編號 → 該階段的第幾題 */
  private relIndex(key: number) {
    return key - this.stageStart(this.stageOf(key));
  }

  /** 地質探勘的題目（知識王的題目編號回傳 null） */
  private questionAt(key: number): Question | null {
    if (this.stageOf(key) !== "explore") return null;
    const id = this.s.playlist[this.relIndex(key)];
    return id ? (this.bank.find((q) => q.id === id) ?? null) : null;
  }

  private get question(): Question | null {
    return this.questionAt(this.s.qIndex);
  }

  /** 知識王的題目 */
  private quizAt(key: number): QuizQuestion | null {
    if (key < 0 || this.stageOf(key) !== "quiz") return null;
    const id = this.s.quizList[this.relIndex(key)];
    return id ? (this.quizBank.find((q) => q.id === id) ?? null) : null;
  }

  /** 某個題目編號是不是測試題（題庫隨時可改，所以每次都從題庫查） */
  private isPractice(key: number): boolean {
    return !!(this.quizAt(key) ?? this.questionAt(key))?.practice;
  }

  /** 這題不計分：作廢或測試題 */
  private noScore(key: number): boolean {
    return this.s.voided.includes(key) || this.isPractice(key);
  }

  private get timeLimit(): number {
    return (this.quizAt(this.s.qIndex) ?? this.question)?.timeLimit ?? TIMING.defaultTimeLimit;
  }

  /** 目前的階段；大廳時是接下來要開始的階段 */
  private get stage(): Stage {
    if (this.s.phase === "lobby") return this.planIds(false).length || !this.quizPlanIds(false).length ? "explore" : "quiz";
    if (this.s.phase === "break") {
      // 中場營地是地質風格；停在下一個階段的大廳時，換成那個階段
      const next = this.s.stageLobby ? this.nextKey() : null;
      return next === null ? "explore" : this.stageOf(next);
    }
    // 總結算與片尾固定用地質風格
    if (this.s.phase === "final" || this.s.qIndex < 0) return "explore";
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
    this.s.bestShown = false;
    this.s.explanationShown = false;
    if (this.stageOf(qIndex) === "quiz") {
      // 知識王：先抽組、抽代表，再出題
      this.s.modes[qIndex] = "quiz";
      this.s.quizGroups[qIndex] = [];
      this.s.quizJudge[qIndex] = {};
      this.s.quizNominees[qIndex] = {};
      this.s.phase = "draw";
      this.s.deadline = null;
      this.scheduleLock();
      return;
    }
    this.s.modes[qIndex] = this.s.boardMode ? "board" : "phone";
    if (this.s.boardMode) {
      this.s.phase = "draw";
    } else {
      // 一般模式：先停在待機畫面（出題階段但還沒開始倒數），主持人按下一步才顯示照片並倒數
      this.s.phase = "question";
    }
    this.s.deadline = null;
    this.scheduleLock();
  }

  /** 地質探勘一般模式的待機畫面：題目開始了，但照片還沒顯示、還沒倒數 */
  private get standby() {
    return (
      this.s.phase === "question" && this.s.deadline === null && !this.s.interlude && !this.s.frozen && this.mode === "phone"
    );
  }

  /** 出題並開始倒數 */
  private startCountdown() {
    this.s.phase = "question";
    this.s.attempt = Date.now();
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
      // 出過的題目（題目順序可以跳，所以不看編號大小）；目前這題看參數
      if (Number(k) === this.s.qIndex && !includeCurrent) continue;
      // 測試題不算上台次數
      if (this.isPractice(Number(k))) continue;
      for (const g of groups) out[g] = (out[g] ?? 0) + 1;
    }
    return out;
  }

  /**
   * 知識王：依抽組設定抽出這題上台的組（上台次數少的優先，同次數隨機）。
   * 這題有排除的組時，從抽組設定的組別扣掉再抽；扣完沒有組可抽時，改從所有沒被排除的組抽。
   */
  private pickQuizGroups(): GroupId[] {
    const exclude = this.quizAt(this.s.qIndex)?.exclude ?? [];
    let eligible = this.s.quizPick.groups.filter(isGroup).filter((g) => !exclude.includes(g));
    if (eligible.length === 0) eligible = GROUPS.map((g) => g.id as GroupId).filter((g) => !exclude.includes(g));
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

  /** 這題開始過了沒（開始一題時會建立它的抽籤紀錄） */
  private begun(key: number) {
    return key in this.s.draws;
  }

  /** 某個題目編號上的題目 id */
  private idAt(key: number): string | undefined {
    return this.stageList(this.stageOf(key))[this.relIndex(key)];
  }

  private isOmitted(key: number) {
    const id = this.idAt(key);
    return id !== undefined && this.s.omitted.includes(id);
  }

  /** 照順序接下來要出的題目：目前這題之後、還沒開始過、沒被設成不出的第一題 */
  private nextKey(): number | null {
    for (let k = this.s.qIndex + 1; k < this.totalCount; k++) {
      if (!this.begun(k) && !this.isOmitted(k)) return k;
    }
    return null;
  }

  /** 中場休息之後是哪一關：跟中場之前不同階段才有（中場排在同一個階段中間時為 null） */
  private get breakNext(): Stage | null {
    const next = this.nextKey();
    if (next === null) return null;
    const stage = this.stageOf(next);
    return this.s.qIndex >= 0 && this.stageOf(this.s.qIndex) === stage ? null : stage;
  }

  /** 中場休息的下一步要先進哪個階段的大廳：接下來的題目屬於還沒開始過的階段才有，否則為 null */
  private get stageLobbyNext(): Stage | null {
    if (this.s.phase !== "break" || this.s.stageLobby) return null;
    const next = this.nextKey();
    if (next === null) return null;
    const stage = this.stageOf(next);
    return Object.keys(this.s.draws).some((k) => this.stageOf(Number(k)) === stage) ? null : stage;
  }

  /**
   * 前往下一題；中間排了中場就先進中場；沒有下一題就到總結算。
   * 下一題是「目前這題之後第一個還沒出過的」：重玩前面的題目後，會回到原本進行到的地方。
   */
  private gotoNext() {
    const next = this.nextKey();
    // 地質探勘的題目出完、後面還有別的階段：先播探勘結算（只播一次）
    if (
      !this.s.stageFinalDone &&
      this.s.phase !== "final" &&
      this.s.qIndex >= 0 &&
      this.stageOf(this.s.qIndex) === "explore" &&
      next !== null &&
      this.stageOf(next) !== "explore"
    ) {
      this.s.stageFinalDone = true;
      this.enterFinal("explore");
      return;
    }
    const target = next ?? this.totalCount;
    const { breakAt } = this.s;
    if (breakAt !== null && !this.s.breakDone && this.s.qIndex < breakAt && target >= breakAt) {
      this.s.phase = "break";
      this.s.stageLobby = false;
      this.s.breakDone = true;
      this.s.deadline = null;
      this.scheduleLock();
      return;
    }
    if (next !== null) {
      this.beginQuestion(next);
    } else {
      this.enterFinal("overall");
    }
  }

  /** 進入總結算（探勘結算或整場總結算），名次從最後一名開始揭曉 */
  private enterFinal(kind: FinalKind) {
    this.s.phase = "final";
    this.s.finalKind = kind;
    this.s.deadline = null;
    this.s.finalRevealed = 0;
    this.s.finalScene = "standings";
    this.scheduleLock();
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
        if (Number(k) !== this.s.qIndex && this.s.modes[Number(k)] === "quiz" && !this.isPractice(Number(k))) {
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

  /** 知識王：推派的代表（不抽籤、不播動畫，直接進代表集合） */
  private makeNominatedDraw(group: GroupId, playerId: string): StoredDraw {
    const p = this.player(playerId);
    return {
      seq: ++this.s.drawSeq,
      group,
      candidates: p ? [p.name] : [],
      winnerId: p?.id ?? null,
      winnerName: p?.name ?? null,
      score: 0,
      at: Date.now(),
      correct: null,
      credit: null,
      nominated: true,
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
    if (!token) return fail(MSG.claim.noToken);
    if (this.byToken(token)) return fail(MSG.claim.alreadyClaimed);
    if (this.isKickedToken(token)) return fail(MSG.claim.kickedDevice);
    const p = this.player(playerId);
    if (!p) return fail(MSG.claim.notFound);
    if (p.kicked) return fail(MSG.claim.nameLocked);
    if (p.token && p.token !== token) return fail(MSG.claim.taken);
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
    if (!p) return fail(MSG.submit.notPlayer);
    // 前端送的是「該階段的第幾題」
    if (this.stageOf(this.s.qIndex) !== "explore" || qIndex !== this.relIndex(this.s.qIndex)) {
      return fail(MSG.submit.questionOver);
    }
    if (this.mode !== "phone") return fail(MSG.submit.notPhoneMode);
    if (this.s.interlude || this.s.frozen) return fail(MSG.submit.paused);
    const answers = this.answersOf();
    // 重送的答案：已經收過就直接回 ok（同一題只記錄一次）
    if (answers[p.id]) return OK;
    if (this.standby) return fail(MSG.submit.standby);
    if (this.s.phase !== "question" || this.s.deadline === null) return fail(MSG.submit.timeUp);
    if (Date.now() > this.s.deadline + TIMING.graceMs) return fail(MSG.submit.timeUp);
    if (!isValidPoint(point, FLOORS)) return fail(MSG.submit.badPoint);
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

  /** 揭曉中，下一步要先顯示解說圖片（已經公布本題最佳就不再回頭播） */
  private get explanationNext(): boolean {
    return (
      this.s.phase === "reveal" && !this.s.explanationShown && !this.s.bestShown && !!this.question?.explanationImage
    );
  }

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
    // 插播中：下一步 = 返回遊戲
    if (this.s.interlude) return this.endInterlude();
    const snapshot = this.snapshot();
    switch (this.s.phase) {
      case "lobby": {
        const quiz = this.quizPlanIds(true);
        const ids = this.planIds(true);
        if (quiz.length + ids.length === 0) return fail("沒有可以出的題目，請先在題庫新增題目");
        this.s.quizFirst = false;
        this.s.quizList = quiz;
        this.s.playlist = ids;
        // 中場預設排在兩個階段之間；主持人之後可以在時間軸上移動
        this.s.breakAt = quiz.length > 0 && ids.length > 0 ? ids.length : null;
        this.s.breakDone = false;
        this.s.omitted = [];
        this.undoStack = [];
        this.beginQuestion(0);
        break;
      }
      case "question":
        if (this.standby) {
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
            // 最後一題知識王不再先播一次每題排行榜（避免結算兩次），直接進總結算
            if (this.nextKey() === null) {
              this.gotoNext();
              break;
            }
            this.s.phase = "leaderboard";
            break;
          }
          // 抽人階段：先抽組 → 一組一組抽代表 → 代表到齊（投影停著等主持人）→ 顯示題目並開始倒數
          const groups = this.s.quizGroups[this.s.qIndex] ?? [];
          if (groups.length === 0) {
            this.s.quizGroups[this.s.qIndex] = this.pickQuizGroups();
            break;
          }
          // 抽人只抽還沒推派的組；推派的組不播抽籤動畫，等最後一個沒推派的組抽完
          // （或剩下的組都已推派）時一併補進名單，直接進入「本題代表到齊」。
          const nominees = this.s.quizNominees[this.s.qIndex] ?? {};
          const remaining = groups.filter((g) => !draws.some((d) => d.group === g));
          const pending = remaining.filter((g) => !nominees[g]);
          if (pending.length > 0) {
            const next = pending[0];
            if (pending.length === 1) {
              // 放在本次抽籤前面，讓最後一筆維持新抽出的組，投影播完這一組動畫後直接進到齊頁
              const at = Date.now();
              for (const g of remaining) {
                if (g !== next) draws.push({ ...this.makeNominatedDraw(g, nominees[g]!), at });
              }
            }
            draws.push(this.makeDraw(next));
          } else if (remaining.length > 0) {
            const at = Date.now();
            for (const g of remaining) draws.push({ ...this.makeNominatedDraw(g, nominees[g]!), at });
          } else {
            this.startCountdown();
          }
          break;
        }
        // 揭曉之後先顯示解說圖片（有附圖才有）、本題最佳（黑板模式、沒有人得分時沒有這一步），再看排行榜
        if (this.s.phase === "reveal") {
          if (this.explanationNext) this.s.explanationShown = true;
          else if (!this.s.bestShown && this.best().length > 0) this.s.bestShown = true;
          else this.s.phase = "leaderboard";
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
        // 時間軸上排在下一題之前的中場會在 gotoNext 裡先播
        this.gotoNext();
        break;
      case "break":
        // 新階段的第一題之前先停在那個階段的大廳，再按一次才開始
        if (this.stageLobbyNext) this.s.stageLobby = true;
        else this.gotoNext();
        break;
      case "final": {
        // 由最後一名往第一名，一次揭曉一個名次（並列的同時揭曉）
        const order = [...this.finalStandings()].sort((a, b) => b.rank - a.rank);
        if (this.s.finalRevealed < order.length) {
          const rank = order[this.s.finalRevealed].rank;
          this.s.finalRevealed += order.filter((x) => x.rank === rank).length;
          break;
        }
        // 探勘結算揭完名次：繼續出題（中場排在這裡就先進中場）
        if (this.s.finalKind === "explore") {
          this.gotoNext();
          break;
        }
        // 名次都揭曉了：接著一段一段播片尾（製作名單 → 退休動畫 → 專案 QR code）
        const next = FINAL_SCENES[FINAL_SCENES.indexOf(this.s.finalScene) + 1];
        if (!next) return fail("遊戲已經結束");
        this.s.finalScene = next;
        break;
      }
    }
    if (this.s.phase !== "lobby") this.pushUndo(snapshot);
    this.stepped();
    return OK;
  }

  // ───────── 主持人：時間軸（題目順序、跳轉、重玩、中場位置） ─────────

  /** 某個階段的題目編號範圍 */
  private stageKeys(stage: Stage): number[] {
    const start = this.stageStart(stage);
    return this.stageList(stage).map((_, i) => start + i);
  }

  /** 把某個階段還沒出過的題目排成 ids 的順序（出過的、正在出的題目位置不動） */
  private placeUnplayed(stage: Stage, ids: string[]) {
    const keys = this.stageKeys(stage).filter((k) => !this.begun(k));
    keys.forEach((k, i) => {
      this.stageList(stage)[this.relIndex(k)] = ids[i];
    });
  }

  /** 某個階段還沒出過的題目 id（依目前順序） */
  private unplayedIds(stage: Stage): string[] {
    return this.stageKeys(stage)
      .filter((k) => !this.begun(k))
      .map((k) => this.idAt(k)!);
  }

  /**
   * 調整還沒出過的題目順序（遊戲中也可以）。ids：該階段所有還沒出過的題目，排成新的順序。
   * 題目只能在同一個階段裡移動。
   */
  reorderUpcoming(stage: unknown, ids: unknown): ActionResult {
    if (this.s.phase === "lobby") return fail("遊戲開始後才能在時間軸上排題目");
    if (stage !== "quiz" && stage !== "explore") return fail("階段錯誤");
    const current = this.unplayedIds(stage);
    if (
      !Array.isArray(ids) ||
      ids.length !== current.length ||
      [...ids].sort().join("\n") !== [...current].sort().join("\n")
    ) {
      return fail("題目清單已經變了，請重新整理後再排");
    }
    this.placeUnplayed(stage, ids as string[]);
    // 不出的題目維持排在最後面
    this.placeUnplayed(stage, [
      ...(ids as string[]).filter((id) => !this.s.omitted.includes(id)),
      ...(ids as string[]).filter((id) => this.s.omitted.includes(id)),
    ]);
    this.changed();
    return OK;
  }

  /**
   * 時間軸：把還沒出過的題目從本場移除，出題設定也改成不出這題（題庫裡還在）。
   * 和「隱藏」不同：隱藏只是這場先跳過，之後還能恢復。
   */
  removeFromGame(key: unknown): ActionResult {
    if (this.s.phase === "lobby") return fail("遊戲開始後才能在時間軸上移除題目");
    if (typeof key !== "number" || !Number.isInteger(key) || key < 0 || key >= this.totalCount) {
      return fail("找不到這一題");
    }
    const id = this.idAt(key)!;
    const blocked = this.dropFromGame(id);
    if (blocked) return fail(blocked);
    this.stepped();
    return OK;
  }

  /**
   * 把某題從本場的題目清單拿掉，並在出題設定裡改成不出；不在本場的題目只改出題設定。
   * 出過的題目（有分數紀錄）不能拿掉，回傳原因；成功回傳 null（呼叫的人負責通知畫面）。
   */
  private dropFromGame(id: string): string | null {
    const quiz = this.quizBank.some((q) => q.id === id);
    const plan = quiz ? this.s.quizPlan : this.s.plan;
    const bank: { id: string }[] = quiz ? this.quizBank : this.bank;
    if (this.s.phase !== "lobby") {
      const list = quiz ? this.s.quizList : this.s.playlist;
      const i = list.indexOf(id);
      if (i >= 0) {
        const key = this.stageStart(quiz ? "quiz" : "explore") + i;
        if (this.begun(key)) return "這題已經出過了（有分數紀錄），不能移除；不想算分可以改成測試題或作廢";
        list.splice(i, 1);
        this.shiftKeys(key);
      }
    }
    this.s.omitted = this.s.omitted.filter((x) => x !== id);
    // 出題設定：空陣列 = 整個題庫都出，要改成「除了這題以外全部」
    const custom = plan.ids.some((x) => bank.some((q) => q.id === x));
    plan.ids = (custom ? plan.ids : bank.map((q) => q.id)).filter((x) => x !== id);
    return null;
  }

  /** 拿掉題目編號 key 之後，後面的題目編號全部往前移一號（各種用編號當 key 的紀錄都要跟著改） */
  private shiftKeys(key: number) {
    const shift = (k: number) => (k > key ? k - 1 : k);
    const remap = <T>(rec: Record<number, T>): Record<number, T> =>
      Object.fromEntries(Object.entries(rec).map(([k, v]) => [shift(Number(k)), v]));
    this.s.answers = remap(this.s.answers);
    this.s.draws = remap(this.s.draws);
    this.s.board = remap(this.s.board);
    this.s.modes = remap(this.s.modes);
    this.s.quizGroups = remap(this.s.quizGroups);
    this.s.quizJudge = remap(this.s.quizJudge);
    this.s.quizNominees = remap(this.s.quizNominees);
    this.s.voided = this.s.voided.map(shift);
    this.s.qIndex = shift(this.s.qIndex);
    if (this.s.breakAt !== null) this.s.breakAt = shift(this.s.breakAt);
    // 退回上一步的快照是舊編號，不能再用
    this.undoStack = [];
    // 自動鎖定的計時記著舊的題目編號
    this.scheduleLock();
  }

  /** 這場不出某一題（還沒出過的題目）；再呼叫一次 on=false 恢復 */
  setOmitted(key: unknown, on: unknown): ActionResult {
    if (this.s.phase === "lobby") return fail("遊戲開始後才能在時間軸上排題目");
    if (typeof key !== "number" || key < 0 || key >= this.totalCount) return fail("找不到這一題");
    if (this.begun(key)) return fail("這題已經出過了");
    const id = this.idAt(key)!;
    const stage = this.stageOf(key);
    this.s.omitted = this.s.omitted.filter((x) => x !== id);
    if (on === true) this.s.omitted.push(id);
    // 不出的題目移到該階段最後面，題號才會連續
    const ids = this.unplayedIds(stage);
    this.placeUnplayed(stage, [
      ...ids.filter((x) => !this.s.omitted.includes(x)),
      ...ids.filter((x) => this.s.omitted.includes(x)),
    ]);
    this.changed();
    return OK;
  }

  /**
   * 跳到某一題，立刻開始：
   * - 還沒出過的題目：直接開始（中間的題目留著，之後可以再跳回來出）。
   * - 出過的題目：重玩，這題原本的分數清掉。
   * 目前這題還沒揭曉就離開的話，這題作廢（不計分；可以在「已出過的題目」恢復）。
   */
  jumpTo(key: unknown, expect?: unknown): ActionResult {
    if (expect !== undefined && expect !== this.stepKey()) {
      return fail("畫面已經更新過了，請確認後再按一次");
    }
    if (this.s.phase === "lobby") return fail("遊戲還沒開始");
    if (typeof key !== "number" || !Number.isInteger(key) || key < 0 || key >= this.totalCount) {
      return fail("找不到這一題");
    }
    const snapshot = this.snapshot();
    this.leaveInterlude();
    const unfinished = this.s.qIndex >= 0 && !["reveal", "leaderboard", "break", "final"].includes(this.s.phase);
    if (unfinished && key !== this.s.qIndex && !this.s.voided.includes(this.s.qIndex)) {
      this.s.voided.push(this.s.qIndex);
    }
    const id = this.idAt(key)!;
    this.s.omitted = this.s.omitted.filter((x) => x !== id);
    if (this.begun(key)) {
      // 重玩：清掉這題的所有紀錄
      for (const records of [
        this.s.answers,
        this.s.draws,
        this.s.board,
        this.s.modes,
        this.s.quizGroups,
        this.s.quizJudge,
        this.s.quizNominees,
      ]) {
        delete (records as Record<number, unknown>)[key];
      }
      this.s.voided = this.s.voided.filter((x) => x !== key);
    }
    this.beginQuestion(key);
    this.pushUndo(snapshot);
    this.stepped();
    return OK;
  }

  /**
   * 中場休息排在哪一題之前（key = 總題數表示最後一題之後；null = 不排）。
   * 只能排在還沒出的位置；改了之後會重新排上（播過的也會再播一次）。
   */
  setBreakAt(key: unknown): ActionResult {
    if (this.s.phase === "lobby") return fail("遊戲開始後才能在時間軸上排中場");
    if (this.s.phase === "break") return fail("正在中場休息");
    if (key === null) {
      this.s.breakAt = null;
    } else {
      if (typeof key !== "number" || !Number.isInteger(key) || key <= this.s.qIndex || key > this.totalCount) {
        return fail("中場只能排在還沒出的題目前面");
      }
      this.s.breakAt = key;
      this.s.breakDone = false;
    }
    this.changed();
    return OK;
  }

  // ───────── 主持人：插播 ─────────

  /** 插播：投影切到某個畫面，底下的遊戲停住（倒數也停）；再插播別的畫面會直接換過去 */
  startInterlude(kind: unknown): ActionResult {
    if (!(INTERLUDES as readonly unknown[]).includes(kind)) return fail("沒有這個畫面");
    if (this.s.phase === "lobby") return fail("遊戲還沒開始，投影已經是大廳");
    const left =
      this.s.interlude?.left ??
      (this.s.phase === "question" && this.s.deadline !== null ? Math.max(0, this.s.deadline - Date.now()) : null);
    this.s.interlude = { kind: kind as Interlude, left };
    if (left !== null) {
      this.s.deadline = null;
      this.scheduleLock();
    }
    this.stepped();
    return OK;
  }

  /** 結束插播，回到原本那一步；倒數從剩下的秒數繼續 */
  endInterlude(): ActionResult {
    if (!this.s.interlude) return fail("現在沒有插播");
    this.leaveInterlude();
    this.stepped();
    return OK;
  }

  private leaveInterlude() {
    const it = this.s.interlude;
    if (!it) return;
    this.s.interlude = null;
    if (it.left !== null && this.s.phase === "question") {
      this.s.deadline = Date.now() + it.left;
      this.scheduleLock();
    }
  }

  // ───────── 主持人：冰封暫停 ─────────

  get frozen() {
    return this.s.frozen !== null;
  }

  /** 冰封：投影和手機蓋上冰封畫面，倒數停住、不能作答；主持人只能解除冰封、排時間軸、管理玩家和題庫 */
  freeze(): ActionResult {
    if (this.s.frozen) return OK;
    // 插播中的倒數已經停住（剩餘秒數存在插播裡），這裡不用再存
    const left =
      this.s.phase === "question" && this.s.deadline !== null ? Math.max(0, this.s.deadline - Date.now()) : null;
    this.s.frozen = { left };
    if (left !== null) {
      this.s.deadline = null;
      this.scheduleLock();
    }
    this.stepped();
    return OK;
  }

  /** 解除冰封：倒數從剩下的秒數繼續 */
  unfreeze(): ActionResult {
    const f = this.s.frozen;
    if (!f) return OK;
    this.s.frozen = null;
    if (f.left !== null && this.s.phase === "question" && !this.s.interlude) {
      this.s.deadline = Date.now() + f.left;
      this.scheduleLock();
    }
    this.stepped();
    return OK;
  }

  // ───────── 主持人：退回上一步 ─────────

  /** 目前狀態的快照（倒數存成剩下的毫秒數，還原時重新起算） */
  private snapshot(): string {
    const data: Record<string, unknown> = {};
    for (const f of UNDO_FIELDS) data[f] = this.s[f];
    data.left = this.s.deadline === null ? null : Math.max(0, this.s.deadline - Date.now());
    return JSON.stringify(data);
  }

  private pushUndo(snapshot: string) {
    this.undoStack.push(snapshot);
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
  }

  /**
   * 退回上一步（主持人按錯時用）：回到上一次按「下一步」、跳轉、重抽之前的狀態。
   * 那之後手機送來的答案也會一起退掉；倒數從當時剩下的秒數重新開始（至少 5 秒）。
   */
  undo(expect?: unknown): ActionResult {
    if (expect !== undefined && expect !== this.stepKey()) {
      return fail("畫面已經更新過了，請確認後再按一次");
    }
    const last = this.undoStack.pop();
    if (!last) return fail("沒有可以退回的步驟");
    const { left, ...data } = JSON.parse(last) as Record<string, unknown> & { left: number | null };
    Object.assign(this.s, data);
    this.s.deadline = left === null ? null : Date.now() + Math.max(left, 5000);
    this.scheduleLock();
    this.stepped();
    return OK;
  }

  lock(): ActionResult {
    if (this.s.phase !== "question") return fail("現在不是作答時間");
    if (this.standby) return fail("還沒開始倒數");
    this.pushUndo(this.snapshot());
    this.s.phase = "locked";
    this.scheduleLock();
    this.stepped();
    return OK;
  }

  /** 跳過本題：本題作廢（不計分），直接進下一題 */
  skip(): ActionResult {
    if (["lobby", "break", "final"].includes(this.s.phase)) return fail("現在沒有進行中的題目");
    const snapshot = this.snapshot();
    this.leaveInterlude();
    if (!this.s.voided.includes(this.s.qIndex)) this.s.voided.push(this.s.qIndex);
    this.gotoNext();
    this.pushUndo(snapshot);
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
    if (point !== null && !isValidPoint(point, FLOORS)) return fail(MSG.submit.badPoint);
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
    this.pushUndo(this.snapshot());
    this.s.quizGroups[this.s.qIndex] = this.pickQuizGroups();
    this.s.draws[this.s.qIndex] = [];
    this.s.quizNominees[this.s.qIndex] = {};
    this.stepped();
    return OK;
  }

  /**
   * 知識王：某組推派的代表（現場人員通報主持人後由後台指定）；null = 取消推派。
   * 只能在抽完組、這組還沒公布代表之前。被推派的人只要在該組、沒被剔除就可以，不需要用手機加入。
   */
  quizNominate(group: unknown, playerId: unknown): ActionResult {
    if (this.mode !== "quiz" || this.s.phase !== "draw") return fail("只能在出題前推派代表");
    if (!isGroup(group)) return fail("組別錯誤");
    if (!(this.s.quizGroups[this.s.qIndex] ?? []).includes(group)) return fail("這組這題沒有上台");
    if (this.drawsOf().some((d) => d.group === group)) return fail("這組已經公布代表了，要換人請用重抽");
    const nominees = (this.s.quizNominees[this.s.qIndex] ??= {});
    if (playerId === null) {
      delete nominees[group];
    } else {
      const p = typeof playerId === "string" ? this.player(playerId) : undefined;
      if (!p || p.group !== group || p.kicked) return fail("推派的人不在這組");
      nominees[group] = p.id;
    }
    this.changed();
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

  /** 重抽某一組（本題）。投影會重播抽籤動畫 */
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
    this.pushUndo(this.snapshot());
    const [old] = draws.splice(i, 1);
    // 放到最後面，投影上就會變成「正在抽的這一組」
    draws.push(this.makeDraw(group, old.winnerId));
    this.s.phase = "draw";
    this.s.bestShown = false;
    this.s.explanationShown = false;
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
      finalKind: "overall",
      stageFinalDone: false,
      quizFirst: false,
      quizList: [],
      quizGroups: {},
      quizJudge: {},
      quizNominees: {},
      breakAt: null,
      breakDone: false,
      omitted: [],
      interlude: null,
      frozen: null,
      attempt: 0,
      bestShown: false,
      explanationShown: false,
      stageLobby: false,
    } satisfies Partial<Persisted>);
    this.undoStack = [];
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
    // 勾選的題目全都不在題庫裡（例如題庫檔換過、id 全變了）時，當成沒設定過、整個題庫都出，
    // 不然會變成 0 題，整個階段被跳過
    const picked = plan.ids.filter((id) => exists.has(id));
    let ids = picked.length ? picked : bank.map((q) => q.id);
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
    return (
      this.bank.some((x) => x.image === image || x.explanationImage === image) ||
      this.quizBank.some((x) => x.image === image || x.explanationImage === image)
    );
  }

  /** 新增或修改一題 */
  saveQuestion(raw: unknown): ActionResult {
    const q = normalizeQuestion(raw);
    if (typeof q === "string") return fail(q);
    // 遊戲中也可以改（包括正在出的題目）：畫面會馬上換成新內容
    const i = this.bank.findIndex((x) => x.id === q.id);
    if (i >= 0) {
      const old = this.bank[i];
      this.bank[i] = q;
      for (const img of [old.image, old.explanationImage]) {
        if (img && !this.imageInUse(img)) deleteImage(img);
      }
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
    const blocked = this.dropFromGame(this.bank[i].id);
    if (blocked) return fail(blocked);
    const [removed] = this.bank.splice(i, 1);
    for (const img of [removed.image, removed.explanationImage]) {
      if (img && !this.imageInUse(img)) deleteImage(img);
    }
    this.s.plan.ids = this.s.plan.ids.filter((x) => x !== removed.id);
    saveQuestions(this.bank);
    this.changed();
    return OK;
  }

  /** 新增或修改一題知識王題目 */
  saveQuiz(raw: unknown): ActionResult {
    const q = normalizeQuiz(raw);
    if (typeof q === "string") return fail(q);
    // 遊戲中也可以改（包括正在出的題目）：畫面會馬上換成新內容
    const i = this.quizBank.findIndex((x) => x.id === q.id);
    if (i >= 0) {
      const old = this.quizBank[i];
      this.quizBank[i] = q;
      for (const img of [old.image, old.explanationImage]) {
        if (img && !this.imageInUse(img)) deleteImage(img);
      }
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
    const blocked = this.dropFromGame(this.quizBank[i].id);
    if (blocked) return fail(blocked);
    const [removed] = this.quizBank.splice(i, 1);
    for (const img of [removed.image, removed.explanationImage]) {
      if (img && !this.imageInUse(img)) deleteImage(img);
    }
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
  /** 各組總分與名次。stage：只算某個階段的題目（不含手動加減分） */
  private standings(exclude?: number, stage?: Stage): GroupStanding[] {
    const totals = GROUPS.map((g) => {
      let total = stage ? 0 : (this.s.adjustments[g.id] ?? 0);
      for (const [qi, list] of Object.entries(this.s.draws)) {
        if (this.noScore(Number(qi)) || Number(qi) === exclude) continue;
        if (stage && this.stageOf(Number(qi)) !== stage) continue;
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

  /** 總結算要揭曉的名次：探勘結算只算探勘的分數 */
  private finalStandings(): GroupStanding[] {
    return this.s.phase === "final" && this.s.finalKind === "explore" ? this.standings(undefined, "explore") : this.standings();
  }

  /** 整場總結算：各組兩關的分數與加減分（名次跟 finalStandings() 同一套），第 1 名在前；不是整場總結算時為 null */
  private finale(): FinaleRow[] | null {
    if (this.s.phase !== "final" || this.s.finalKind !== "overall") return null;
    const explore = this.standings(undefined, "explore");
    const quiz = this.standings(undefined, "quiz");
    return this.finalStandings()
      .map((s) => ({
        ...s,
        explore: explore.find((x) => x.group === s.group)!.total,
        quiz: quiz.find((x) => x.group === s.group)!.total,
        adjust: this.s.adjustments[s.group] ?? 0,
      }))
      .sort((a, b) => a.rank - b.rank);
  }

  /** 某一題各組的得分（作廢 = 0；揭曉前一律 0） */
  private roundScores(qIndex: number): Partial<Record<GroupId, number>> {
    const out: Partial<Record<GroupId, number>> = {};
    const hidden = qIndex === this.s.qIndex && !this.scoresOpen();
    for (const d of this.s.draws[qIndex] ?? []) {
      out[d.group] = this.noScore(qIndex) || hidden ? 0 : d.score;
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
    // 開始過的題目都算（時間軸可以跳，出過的題目不一定在目前這題之前）
    return Object.keys(this.s.draws)
      .map(Number)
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
      explanationImageUrl: rev && q?.explanationImage ? `/images/${encodeURIComponent(q.explanationImage)}` : null,
      topic: this.quizTopicInfo(),
    };
  }

  /** 本題所屬的主題：第幾個主題、主題內第幾題；該主題第一題還沒抽組時，投影顯示主題卡 */
  private quizTopicInfo(): QuizTopicInfo | null {
    const topics = this.s.quizList.map((id) => this.quizBank.find((q) => q.id === id)?.topic ?? UNTITLED_TOPIC);
    // k = 知識王的第幾題（不是題目編號）
    const k = this.relIndex(this.s.qIndex);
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
      intro: this.s.phase === "draw" && (this.s.quizGroups[this.s.qIndex] ?? []).length === 0 && topics[k - 1] !== name,
    };
  }

  /** 管理畫面的時間軸：兩個階段的每一題與狀態、中場排在哪裡 */
  private timelineView(): TimelineView {
    const items: TimelineItem[] = [];
    if (this.s.phase !== "lobby") {
      for (let k = 0; k < this.totalCount; k++) {
        const quiz = this.quizAt(k);
        const explore = this.questionAt(k);
        let status: TimelineItem["status"];
        if (k === this.s.qIndex && !["break", "final"].includes(this.s.phase)) status = "current";
        else if (this.begun(k)) status = this.s.voided.includes(k) ? "voided" : "played";
        else if (this.isOmitted(k)) status = "omitted";
        else if (k < this.s.qIndex) status = "skipped";
        else status = "upcoming";
        const title = quiz ? quiz.text : (explore?.answerName ?? "（題目已刪除）");
        items.push({
          pos: k,
          stage: this.stageOf(k),
          number: this.relIndex(k) + 1,
          title: title.length > 40 ? `${title.slice(0, 40)}…` : title,
          ...(quiz?.topic ? { topic: quiz.topic } : {}),
          ...(this.isPractice(k) ? { practice: true } : {}),
          ...(quiz?.exclude?.length ? { exclude: quiz.exclude } : {}),
          status,
        });
      }
    }
    return {
      items,
      current: this.s.qIndex,
      next: this.s.phase === "lobby" ? null : this.nextKey(),
      breakAt: this.s.breakAt,
      breakDone: this.s.breakDone,
      canUndo: this.undoStack.length > 0,
    };
  }

  /** 本題最接近正解的人（一般模式；最多 3 位，同分都列） */
  private best(): RevealInfo["best"] {
    if (this.mode !== "phone") return [];
    const list = Object.entries(this.answersOf())
      .flatMap(([pid, a]) => {
        const p = this.player(pid);
        return p && !p.kicked && a.score > 0 ? [{ name: p.name, group: p.group, score: a.score, point: a.point }] : [];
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
    // 中場休息：畫面像大廳一樣等主持人繼續
    const pause = this.s.phase === "break";
    const stageTotals = lobby
      ? {
          quiz: this.quizPlanIds(false).length,
          explore: this.planIds(false).length,
        }
      : {
          // 這場不出的題目不算在題數裡（它們排在該階段最後面，題號才會連續）
          quiz: this.s.quizList.filter((id) => !this.s.omitted.includes(id)).length,
          explore: this.s.playlist.filter((id) => !this.s.omitted.includes(id)).length,
        };
    return {
      serverNow: Date.now(),
      phase: this.s.phase,
      interlude: this.s.interlude?.kind ?? null,
      stageLobby: pause && this.s.stageLobby,
      frozen: this.s.frozen !== null,
      attempt: this.s.attempt,
      stage,
      mode: lobby || pause ? (stage === "quiz" ? "quiz" : this.s.boardMode ? "board" : "phone") : this.mode,
      // 總結算的 stage 固定是地質探勘，題號配合它算（當作探勘全部挖完）
      qIndex:
        lobby || pause || this.s.qIndex < 0
          ? -1
          : this.s.phase === "final"
            ? stageTotals[stage] - 1
            : this.relIndex(this.s.qIndex),
      qTotal: stageTotals[stage],
      stageTotals,
      quiz: this.quizView(),
      deadline: this.s.deadline,
      timeLimit: this.timeLimit,
      practice: !lobby && !pause && this.s.phase !== "final" && this.s.qIndex >= 0 && this.isPractice(this.s.qIndex),
      // 正解只在揭曉後送出
      reveal: showAnswer
        ? {
            answer: { floor: q.floor, x: q.x, y: q.y },
            answerName: q.answerName,
            note: q.note,
            explanationImageUrl: q.explanationImage ? `/images/${encodeURIComponent(q.explanationImage)}` : null,
            explanationShown: this.s.explanationShown,
            best: this.s.bestShown ? this.best() : [],
          }
        : null,
      draws: pause ? [] : this.publicDraws(),
      standings: this.finalStandings(),
      lastRound: this.lastRound(),
      history: this.history(),
      finalRevealed: this.s.phase === "final" ? this.s.finalRevealed : 0,
      finalScene: this.s.phase === "final" ? this.s.finalScene : "standings",
      finalKind: this.s.phase === "final" ? this.s.finalKind : "overall",
      breakNext: pause ? this.breakNext : null,
      finale: this.finale(),
    };
  }

  screenView(): ScreenView {
    const q = this.question;
    // 待機畫面還不給照片
    const showImage = q && this.s.phase !== "lobby" && this.s.phase !== "final" && !this.standby;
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
      best: this.revealed() ? this.best() : [],
      explanationNext: this.explanationNext,
      bestShown: this.s.bestShown,
      stageLobbyNext: this.stageLobbyNext,
      quizQuestion: this.quizAt(this.s.qIndex),
      quizBank: this.quizBank,
      quizPlan: this.s.quizPlan,
      quizTopics: this.s.quizTopics,
      quizPlanCount: this.quizPlanIds(false).length,
      quizPick: this.s.quizPick,
      quizList: this.s.quizList,
      quizJudge: this.s.quizJudge[this.s.qIndex] ?? {},
      quizNominees: this.mode === "quiz" ? (this.s.quizNominees[this.s.qIndex] ?? {}) : {},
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
      starSeconds: this.s.starSeconds,
      boardEntries: this.s.board[this.s.qIndex] ?? {},
      played: Object.keys(this.s.draws)
        .map(Number)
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
      timeline: this.timelineView(),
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
