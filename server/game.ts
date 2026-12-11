import { FLOORS, GROUPS, TIMING, type GroupId } from "../shared/config.ts";
import { distance, isValidPoint, score, type MapPoint } from "../shared/scoring.ts";
import type {
  AdminView,
  CommonView,
  DrawResult,
  GroupProgress,
  GroupStanding,
  JoinInfo,
  Phase,
  PlayerView,
  PublicPlayer,
  Question,
  ScreenView,
  SubmitAck,
} from "../shared/types.ts";
import { loadState, saveState } from "./store.ts";

interface PlayerRec extends PublicPlayer {
  /** 綁定的裝置 token；null = 尚未被選走 */
  token: string | null;
  /** 被管理員剔除 */
  kicked: boolean;
}

interface Answer {
  point: MapPoint;
  score: number;
  distance: number;
}

/** 存檔內容：伺服器重開後可以接續 */
interface Persisted {
  version: 1;
  players: PlayerRec[];
  playlist: string[];
  phase: Phase;
  qIndex: number;
  deadline: number | null;
  /** answers[qIndex][playerId] */
  answers: Record<number, Record<string, Answer>>;
  /** draws[qIndex] */
  draws: Record<number, DrawResult[]>;
  adjustments: Partial<Record<GroupId, number>>;
}

export type ActionResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): ActionResult => ({ ok: false, error });
const OK: ActionResult = { ok: true };

/**
 * 遊戲狀態機。伺服器是唯一權威：計分、抽籤都在這裡。
 * 任何改變狀態的方法最後都要呼叫 this.changed()。
 */
export class Game {
  private s: Persisted;
  private bank: Question[];
  /** playerId → 目前連線中的 socket 數 */
  private online = new Map<string, number>();
  private lockTimer: NodeJS.Timeout | null = null;
  public join: JoinInfo = { publicUrl: null, lanIp: null };

  constructor(
    roster: PublicPlayer[],
    bank: Question[],
    private onChange: () => void,
  ) {
    this.bank = bank;
    const saved = loadState<Persisted>();
    if (saved?.version === 1) {
      this.s = saved;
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
      };
    }
  }

  // ───────── 內部工具 ─────────

  private changed() {
    saveState(this.s);
    this.onChange();
  }

  private get question(): Question | null {
    const id = this.s.playlist[this.s.qIndex];
    return id ? (this.bank.find((q) => q.id === id) ?? null) : null;
  }

  private get timeLimit(): number {
    return this.question?.timeLimit ?? TIMING.defaultTimeLimit;
  }

  private answersOf(qIndex = this.s.qIndex): Record<string, Answer> {
    return (this.s.answers[qIndex] ??= {});
  }

  private drawsOf(qIndex = this.s.qIndex): DrawResult[] {
    return (this.s.draws[qIndex] ??= []);
  }

  private player(id: string | undefined): PlayerRec | undefined {
    return id ? this.s.players.find((p) => p.id === id) : undefined;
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

  private startQuestion(qIndex: number) {
    this.s.qIndex = qIndex;
    this.s.phase = "question";
    this.s.answers[qIndex] = {};
    this.s.draws[qIndex] = [];
    this.s.deadline = Date.now() + this.timeLimit * 1000;
    this.scheduleLock();
  }

  // ───────── 連線 ─────────

  /** 用裝置 token 找回玩家身分 */
  playerByToken(token: string | undefined): PublicPlayer | null {
    if (!token) return null;
    const p = this.s.players.find((x) => x.token === token && !x.kicked);
    return p ? { id: p.id, name: p.name, group: p.group } : null;
  }

  setOnline(playerId: string, delta: 1 | -1) {
    const n = (this.online.get(playerId) ?? 0) + delta;
    if (n <= 0) this.online.delete(playerId);
    else this.online.set(playerId, n);
    this.onChange();
  }

  // ───────── 玩家動作 ─────────

  /** 玩家選自己的名字，綁定這台裝置 */
  claim(playerId: string, token: string): ActionResult & { player?: PublicPlayer } {
    if (!token) return fail("裝置識別碼遺失，請重新整理");
    const p = this.player(playerId);
    if (!p) return fail("找不到這個名字");
    if (p.kicked) return fail("這個名字目前無法使用，請找主持人");
    if (p.token && p.token !== token) return fail("這個名字已經被別的手機選走了，請找主持人");
    // 一台裝置只能綁一個名字
    if (this.s.players.some((x) => x.token === token && x.id !== playerId)) {
      return fail("這支手機已經選過其他名字了");
    }
    p.token = token;
    this.changed();
    return { ok: true, player: { id: p.id, name: p.name, group: p.group } };
  }

  submit(playerId: string, qIndex: unknown, point: unknown): SubmitAck {
    const p = this.player(playerId);
    if (!p || p.kicked) return fail("你目前無法作答");
    if (qIndex !== this.s.qIndex) return fail("這一題已經結束了");
    const answers = this.answersOf();
    // 重送的答案：已經收過就直接回 ok（同一題只記錄一次）
    if (answers[playerId]) return OK;
    if (this.s.phase !== "question" || this.s.deadline === null) return fail("時間到了");
    if (Date.now() > this.s.deadline + TIMING.graceMs) return fail("時間到了");
    if (!isValidPoint(point, FLOORS)) return fail("座標格式錯誤");
    const q = this.question!;
    const answer: MapPoint = { floor: q.floor, x: q.x, y: q.y };
    answers[playerId] = {
      point: { floor: point.floor, x: point.x, y: point.y },
      score: score(point, answer),
      distance: point.floor === q.floor ? distance(point, answer) : -1,
    };
    this.changed();
    return OK;
  }

  // ───────── 主持人動作 ─────────

  private stepKey() {
    return `${this.s.phase}:${this.s.qIndex}:${this.s.phase === "lobby" ? 0 : this.drawsOf().length}`;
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
      case "lobby":
        return this.startGame();
      case "question":
        return this.lock();
      case "locked":
        this.s.phase = "reveal";
        this.changed();
        return OK;
      case "reveal":
        return this.drawNext();
      case "draw":
        if (this.drawsOf().length < GROUPS.length) return this.drawNext();
        this.s.phase = "leaderboard";
        this.changed();
        return OK;
      case "leaderboard":
        if (this.s.qIndex + 1 < this.s.playlist.length) {
          this.startQuestion(this.s.qIndex + 1);
        } else {
          this.s.phase = "final";
          this.s.deadline = null;
        }
        this.changed();
        return OK;
      case "final":
        return fail("遊戲已經結束");
    }
  }

  private startGame(): ActionResult {
    if (this.bank.length === 0) return fail("題庫是空的");
    // 第 4 步會改成由管理員選題；目前先用整個題庫
    this.s.playlist = this.bank.map((q) => q.id);
    this.startQuestion(0);
    this.changed();
    return OK;
  }

  lock(): ActionResult {
    if (this.s.phase !== "question") return fail("現在不是作答時間");
    this.s.phase = "locked";
    // 提早鎖定：截止時間改成現在，之後不再收答案
    this.s.deadline = Math.min(this.s.deadline ?? Date.now(), Date.now() - TIMING.graceMs);
    this.scheduleLock();
    this.changed();
    return OK;
  }

  /** 依組別順序，抽下一組還沒抽的 */
  private drawNext(): ActionResult {
    const draws = this.drawsOf();
    const next = GROUPS.find((g) => !draws.some((d) => d.group === g.id));
    if (!next) return fail("每一組都抽過了");
    const answers = this.answersOf();
    const pool = this.s.players.filter((p) => p.group === next.id && !p.kicked && answers[p.id]);
    const winner = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
    draws.push({
      group: next.id,
      candidates: pool.map((p) => p.name),
      winnerId: winner?.id ?? null,
      winnerName: winner?.name ?? null,
      score: winner ? answers[winner.id].score : 0,
    });
    this.s.phase = "draw";
    this.changed();
    return OK;
  }

  /** 新遊戲：分數與進度歸零，名單綁定與題庫保留 */
  resetGame(): ActionResult {
    if (this.lockTimer) clearTimeout(this.lockTimer);
    Object.assign(this.s, {
      playlist: [],
      phase: "lobby",
      qIndex: -1,
      deadline: null,
      answers: {},
      draws: {},
      adjustments: {},
    } satisfies Partial<Persisted>);
    this.changed();
    return OK;
  }

  // ───────── 各畫面的狀態快照 ─────────

  private standings(): GroupStanding[] {
    const totals = GROUPS.map((g) => {
      let total = this.s.adjustments[g.id] ?? 0;
      for (const list of Object.values(this.s.draws)) {
        for (const d of list) if (d.group === g.id) total += d.score;
      }
      return { group: g.id as GroupId, total };
    });
    return totals.map((t) => ({
      ...t,
      rank: 1 + totals.filter((o) => o.total > t.total).length,
    }));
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

  private revealed(): boolean {
    return ["reveal", "draw", "leaderboard"].includes(this.s.phase);
  }

  private common(): CommonView {
    const q = this.question;
    const showAnswer = this.revealed() && q;
    return {
      serverNow: Date.now(),
      phase: this.s.phase,
      qIndex: this.s.qIndex,
      qTotal: this.s.playlist.length,
      deadline: this.s.deadline,
      timeLimit: this.timeLimit,
      // 正解只在揭曉後送出
      reveal: showAnswer
        ? {
            answer: { floor: q.floor, x: q.x, y: q.y },
            answerName: q.answerName,
            note: q.note,
          }
        : null,
      draws: this.s.phase === "lobby" ? [] : [...this.drawsOf()],
      standings: this.standings(),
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
            return p ? [{ group: p.group, point: a.point }] : [];
          })
        : [],
    };
  }

  playerView(playerId: string | undefined): PlayerView {
    const p = this.player(playerId);
    const me = p && !p.kicked ? { id: p.id, name: p.name, group: p.group } : null;
    const a = me && this.s.phase !== "lobby" ? this.answersOf()[me.id] : undefined;
    return {
      ...this.common(),
      roster: me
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
      question: this.question,
      bankSize: this.bank.length,
      groups: this.groupProgress(),
      join: this.join,
      players: this.s.players.map((p) => ({
        id: p.id,
        name: p.name,
        group: p.group,
        online: this.online.has(p.id),
        bound: p.token !== null,
        answered: !!answers[p.id],
      })),
    };
  }
}
