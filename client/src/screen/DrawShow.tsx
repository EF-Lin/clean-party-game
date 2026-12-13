import { useEffect, useRef, useState } from "react";
import { GROUPS, TIMING, type GroupId } from "../../../shared/config.ts";
import type { DrawResult, ScreenView } from "../../../shared/types.ts";
import { Geode } from "../animations/Geode.tsx";
import { groupColor, groupName } from "../groups.ts";
import { motionReduced } from "./ScreenOverlays.tsx";
import { playSound } from "./sound.ts";

/**
 * 抽人：上面是正在抽的這一組（老胡敲晶洞），下面一排名牌是各組代表（沒抽的是「？」）。
 * 全部抽完、動畫播完後，名牌放大到中間：「本題代表到齊！」，等主持人按揭曉。
 *
 * 抽籤結果一律由伺服器決定，這裡只負責播動畫。
 * 晶洞動畫已經播完的抽籤（重新整理、斷線重連）直接顯示結果，不重播。
 */
export function DrawShow({ view, clockOffset }: { view: ScreenView; clockOffset: number }) {
  const current = view.draws[view.draws.length - 1];
  // 黑板模式、知識王：這時候是在抽「上台的代表」
  const board = view.mode === "board" || view.mode === "quiz";
  const quizGroups = view.mode === "quiz" ? (view.quiz?.groups ?? []) : null;
  const slots: GroupId[] = quizGroups ?? GROUPS.map((g) => g.id);
  // 知識王抽組：打開畫面之後才抽出來的才播閃動（重新整理時直接顯示）
  const firstPick = useRef(quizGroups?.join(","));

  // 目前這一組的動畫播完了沒（記抽籤流水號，重抽時自然失效）
  const [finishedSeq, setFinishedSeq] = useState<number | null>(null);
  const currentDone = !!current && finishedSeq === current.seq;
  /** 這一組最新的一次抽籤（重抽後以新的為準） */
  const latest = (g: GroupId) => [...view.draws].reverse().find((d) => d.group === g);
  const allDrawn = slots.length > 0 && slots.every((g) => latest(g)) && currentDone;

  // 代表到齊的那一刻響一下
  const wasAll = useRef(allDrawn);
  useEffect(() => {
    if (allDrawn && !wasAll.current) playSound("fanfare");
    wasAll.current = allDrawn;
  }, [allDrawn]);

  let stage: React.ReactNode;
  if (allDrawn) {
    stage = (
      <section className="draw-current draw-all">
        <h1 className="title big">本題代表到齊！</h1>
        <p>{board ? "請代表上台！" : "揭曉時看代表猜得準不準！"}</p>
      </section>
    );
  } else if (current) {
    stage = (
      <DrawCurrent
        key={current.seq}
        draw={current}
        board={board}
        clockOffset={clockOffset}
        onDone={() => setFinishedSeq(current.seq)}
      />
    );
  } else if (quizGroups) {
    stage = (
      <section className="draw-current">
        <h1 className="title big">地質知識王 第 {view.qIndex + 1} 題</h1>
        {quizGroups.length === 0 ? (
          <p>即將抽出上台的組…</p>
        ) : (
          <QuizVersus
            key={quizGroups.join(",")}
            groups={quizGroups}
            animate={quizGroups.join(",") !== firstPick.current}
          />
        )}
      </section>
    );
  } else {
    stage = (
      <section className="draw-current">
        <h1 className="title big">第 {view.qIndex + 1} 題</h1>
        <span className="tag">黑板模式</span>
        <p>每組抽出一位代表，上台在黑板上作答！</p>
      </section>
    );
  }

  return (
    <main className={`draw-show${allDrawn ? " all" : ""}`}>
      {stage}
      {/* 知識王還沒開始抽代表時不放名牌（不然抽組閃動時就先洩漏結果） */}
      {slots.length > 0 && (current || !quizGroups) && (
        <ul className="draw-plates" aria-label="各組代表">
          {slots.map((g) => {
            const d = latest(g);
            const drawing = !!d && d === current && !currentDone;
            let who = "？";
            if (d && !drawing) who = d.winnerName ?? (board ? "（沒有成員）" : "（無人作答）");
            return (
              <li
                key={d ? `${g}-${d.seq}` : g}
                className={d && !drawing ? "in" : drawing ? "drawing" : "empty"}
                style={{ "--c": groupColor(g) } as React.CSSProperties}
              >
                <span className="grp">{groupName(g)}</span>
                <span className="who">{drawing ? "抽籤中…" : who}</span>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}

/** 正在抽的這一組。每抽一組會用新的 key 重新掛載，動畫與「播完了沒」都從頭開始 */
function DrawCurrent({
  draw,
  board,
  clockOffset,
  onDone,
}: {
  draw: DrawResult;
  board: boolean;
  clockOffset: number;
  onDone: () => void;
}) {
  // 打開畫面時動畫早就該播完了（重新整理、重連）：直接顯示結果
  const [skip] = useState(() => Date.now() + clockOffset - draw.at >= TIMING.rouletteMs);
  const [finished, setFinished] = useState(skip);
  useEffect(() => {
    if (skip) onDone();
    // 只在掛載時判斷一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <section className="draw-current">
      <h1 className="title big" style={{ color: groupColor(draw.group) }}>
        {groupName(draw.group)}
      </h1>
      {skip ? (
        <p className="draw-static" style={{ "--c": groupColor(draw.group) } as React.CSSProperties}>
          {draw.winnerName ?? (board ? "（沒有成員）" : "（無人作答）")}
        </p>
      ) : (
        <Geode
          candidates={draw.candidates}
          winner={draw.winnerName}
          color={groupColor(draw.group)}
          onDone={() => {
            setFinished(true);
            onDone();
          }}
          onTick={() => playSound("rouletteTick")}
          onBang={() => playSound("bang")}
        />
      )}
      <p className={`big-score ${finished ? "" : "invisible"}`}>
        {/* 抽人一律在揭曉前，這時還沒有分數；一般模式的分數在揭曉時公布 */}
        {board ? "請上台！" : draw.winnerName ? "分數揭曉時公布！" : "這組無人作答"}
      </p>
    </section>
  );
}

/** 抽組時名字輪流閃一下再停在結果上（結果早就由伺服器決定，這裡只是呈現） */
const VERSUS_SHUFFLE_MS = 1500;
const VERSUS_STEP_MS = 90;

function QuizVersus({ groups, animate }: { groups: GroupId[]; animate: boolean }) {
  const [shuffling, setShuffling] = useState(() => animate && !motionReduced());
  const [faces, setFaces] = useState<GroupId[]>(groups);
  useEffect(() => {
    if (!shuffling) return;
    const ids = GROUPS.map((g) => g.id);
    const tick = setInterval(() => {
      setFaces(groups.map(() => ids[Math.floor(Math.random() * ids.length)]));
      playSound("rouletteTick");
    }, VERSUS_STEP_MS);
    const stop = setTimeout(() => {
      clearInterval(tick);
      setFaces(groups);
      setShuffling(false);
      playSound("bang");
    }, VERSUS_SHUFFLE_MS);
    return () => {
      clearInterval(tick);
      clearTimeout(stop);
    };
    // 每次抽組只跑一次（外層用 key 重新掛載）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      <p className={`quiz-versus${shuffling ? " shuffling" : " landed"}`}>
        {faces.map((g, i) => (
          <span key={i}>
            {i > 0 && <span className="quiz-vs"> VS </span>}
            <span className="quiz-team" style={{ color: groupColor(g) }}>
              {groupName(g)}
            </span>
          </span>
        ))}
      </p>
      <p className={shuffling ? "invisible" : ""}>每組抽出一位代表上台回答！</p>
    </>
  );
}
