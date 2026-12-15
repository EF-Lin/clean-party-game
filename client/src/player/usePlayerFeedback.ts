import { useEffect, useRef } from "react";
import type { PlayerView } from "../../../shared/types.ts";
import { auditionSound, playSound, type SoundName } from "../screen/sound.ts";
import { feedback } from "./feedback.ts";
import { buzz } from "./useWakeLock.ts";

const sounds: Record<keyof typeof feedback, SoundName> = {
  switchFloor: "fieldSwitch",
  pin: "fieldPin",
  submit: "coin",
  groupPicked: "slotStop",
  picked: "crystalChime",
  warning: "tick",
  timeUp: "timeUp",
  correct: "quizCorrect",
  wrong: "quizWrong",
  overtake: "overtake",
  champion: "fanfare",
};

/** 手機的提示音比投影音效輕，震動沿用試聽頁的節奏。 */
export function playerFeedback(cue: keyof typeof feedback, gesture = false) {
  if (document.visibilityState !== "visible") return;
  buzz(feedback[cue]);
  const volume = cue === "warning" || cue === "timeUp" ? .2 : .32;
  if (gesture) void auditionSound(sounds[cue], volume);
  else playSound(sounds[cue], volume);
}

/** 比對相鄰的完整狀態。第一次登入或重連時只同步畫面，不補播已發生的提示。 */
export function usePlayerFeedback(
  view: PlayerView,
  online: boolean,
  snapshotConnection: number,
  groupShown: boolean,
  pickedSeq: number | null,
) {
  const previous = useRef<{ view: PlayerView; connection: number; groupShown: boolean; pickedSeq: number | null } | null>(null);
  useEffect(() => {
    const before = previous.current;
    previous.current = online ? { view, connection: snapshotConnection, groupShown, pickedSeq } : null;
    if (!online || !before || before.connection !== snapshotConnection || !view.me || before.view.me?.id !== view.me.id) return;

    const { group } = view.me;
    const old = before.view;
    const sameRound = view.stage === old.stage && view.qIndex === old.qIndex;
    if (view.phase === "reveal") {
      if (sameRound && old.phase === "reveal") return;
      const result = view.mode === "quiz"
        ? view.draws.find(draw => draw.group === group)?.correct
        : view.mode === "phone" && view.myGuess && view.reveal
          ? view.myGuess.floor === view.reveal.answer.floor
          : null;
      if (result != null) playerFeedback(result ? "correct" : "wrong");
    } else if (view.mode === "phone" && sameRound && view.myGuess && !old.myGuess) {
      playerFeedback("submit");
    } else if (view.phase === "locked" && old.phase === "question" && sameRound) {
      if (view.mode !== "quiz" || groupShown) playerFeedback("timeUp");
    } else if (view.phase === "final" && view.finalRevealed >= view.standings.length) {
      const justRevealed = old.phase !== "final" || old.finalRevealed < old.standings.length;
      if (justRevealed && view.standings.find(standing => standing.group === group)?.rank === 1) playerFeedback("champion");
    } else if (view.phase === "leaderboard" && (old.phase !== "leaderboard" || !sameRound)) {
      const rank = view.standings.find(standing => standing.group === group)?.rank;
      const previousRank = view.lastRound?.find(round => round.group === group)?.prevRank;
      if (rank != null && previousRank != null && rank < previousRank) playerFeedback("overtake");
    } else if (pickedSeq !== null && pickedSeq !== before.pickedSeq) {
      playerFeedback("picked");
    } else if (view.phase === "draw" && groupShown && (!sameRound || !before.groupShown)) {
      playerFeedback("groupPicked");
    }
  }, [view, online, snapshotConnection, groupShown, pickedSeq]);
}
