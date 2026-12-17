import { useEffect, useRef, useState } from "react";
import { FieldMascot } from "../components/FieldMascot.tsx";
import { GROUPS, TIMING, type GroupId } from "../../../shared/config.ts";
import type { DrawResult, ScreenView } from "../../../shared/types.ts";
import { Geode } from "../animations/Geode.tsx";
import { groupColor, groupName } from "../groups.ts";
import { SlotMachine } from "./SlotMachine.tsx";
import { TopicCard } from "./TopicCard.tsx";
import { CrystalDraw } from "./CrystalDraw.tsx";
import { playSound } from "./sound.ts";
import S from "../content/screen.json";
import { fill } from "../content/text.tsx";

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
  // 初次載入或重連時直接顯示已抽出的組別；現場抽組或清掉代表重抽時才播拉霸。
  const pickKey = quizGroups?.join(",") ?? "";
  const hasRepresentative = !!current;
  const previousPick = useRef({ key: pickKey, hasRepresentative });
  const animatePick = previousPick.current.key !== pickKey || previousPick.current.hasRepresentative;
  useEffect(() => {
    previousPick.current = { key: pickKey, hasRepresentative };
  }, [pickKey, hasRepresentative]);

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

  if (quizGroups && current) {
    const drawn = quizGroups.map(latest);
    const lineup = drawn.every((draw): draw is DrawResult => !!draw) ? drawn : [];
    return <CrystalDraw key={current.seq} draw={current} lineup={lineup} clockOffset={clockOffset} />;
  }

  let stage: React.ReactNode;
  if (allDrawn) {
    stage = (
      <section className="draw-current draw-all">
        <h1 className="title big">{S.draw.allIn}</h1>
        <p>{board ? S.draw.allInBoard : S.draw.allInPhone}</p>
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
    // 新主題的第一題：先顯示主題卡，主持人按「抽組」才換成拉霸機
    if (view.quiz?.topic?.intro) return <TopicCard topic={view.quiz.topic} />;
    return <main className="slot-screen" aria-label={fill(S.slot.label, { n: view.qIndex + 1 })}>
      <SlotMachine key={pickKey} groups={quizGroups} animate={animatePick} questionNumber={view.qIndex + 1}
        callToAction={S.slot.nominate} />
    </main>;
  } else {
    stage = (
      <section className="draw-current">
        <h1 className="title big">{fill(S.draw.number, { n: view.qIndex + 1 })}</h1>
        <span className="tag">{S.draw.board}</span>
        <p>{S.draw.boardBody}</p>
      </section>
    );
  }

  return (
    <main className={`draw-show${allDrawn ? " all" : ""}`}>
      {stage}
      {/* 知識王還沒開始抽代表時不放名牌（不然抽組閃動時就先洩漏結果） */}
      {slots.length > 0 && (current || !quizGroups) && (
        <ul className="draw-plates" aria-label={S.draw.platesLabel}>
          {slots.map((g) => {
            const d = latest(g);
            const drawing = !!d && d === current && !currentDone;
            let who = "？";
            if (d && !drawing) who = d.winnerName ?? (board ? S.draw.noMember : S.draw.noAnswer);
            return (
              <li
                key={d ? `${g}-${d.seq}` : g}
                className={d && !drawing ? "in" : drawing ? "drawing" : "empty"}
                style={{ "--c": groupColor(g) } as React.CSSProperties}
              >
                <span className="grp">{view.stage !== "quiz" && <FieldMascot group={g} />}{groupName(g)}</span>
                <span className="who">{drawing ? S.draw.drawing : who}</span>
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
          {draw.winnerName ?? (board ? S.draw.noMember : S.draw.noAnswer)}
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
          onTick={() => playSound("fieldHammer")}
          onBang={() => playSound("bang")}
        />
      )}
      <p className={`big-score ${finished ? "" : "invisible"}`}>
        {/* 抽人一律在揭曉前，這時還沒有分數；一般模式的分數在揭曉時公布 */}
        {board ? S.draw.goUp : draw.winnerName ? S.draw.scoreLater : S.draw.groupNoAnswer}
      </p>
    </section>
  );
}
