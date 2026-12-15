import { GROUPS, QUIZ } from "../../../shared/config.ts";
import { QuizResultCards } from "../screen/QuizAnswer.tsx";

export const demoReps = [
  { group: GROUPS[0], name: "李小晴", mascot: "小水晶", sampleCorrect: true },
  { group: GROUPS[1], name: "林小安", mascot: "小火山", sampleCorrect: false },
  { group: GROUPS[2], name: "黃小石", mascot: "小恐龍", sampleCorrect: false },
  { group: GROUPS[3], name: "許小璇", mascot: "雞爪骨頭標本", sampleCorrect: true },
  { group: GROUPS[4], name: "王小山", mascot: "鸚鵡螺", sampleCorrect: true },
] as const;

export function DemoResults({ reps, questionIndex, answer }: {
  reps: readonly typeof demoReps[number][]; questionIndex: number; answer: string;
}) {
  return <QuizResultCards answer={answer} reps={reps.map(rep => {
    const correct = questionIndex === 0 ? rep.sampleCorrect : !rep.sampleCorrect;
    return { ...rep, correct, score: correct ? QUIZ.correctScore : 0 };
  })} />;
}
