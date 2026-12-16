import { GROUPS, QUIZ } from "../../../shared/config.ts";
import { QuizResultCards } from "../screen/QuizAnswer.tsx";

export const demoReps = [
  { group: GROUPS[0], name: "李小晴", mascot: "小水晶", sampleCorrect: true, sampleCredit: 1 },
  { group: GROUPS[1], name: "林小安", mascot: "小火山", sampleCorrect: false, sampleCredit: 0 },
  { group: GROUPS[2], name: "黃小石", mascot: "小恐龍", sampleCorrect: false, sampleCredit: 0.5 },
  { group: GROUPS[3], name: "許小璇", mascot: "雞爪骨頭標本", sampleCorrect: true, sampleCredit: 0.25 },
  { group: GROUPS[4], name: "王小山", mascot: "鸚鵡螺", sampleCorrect: true, sampleCredit: 1 },
] as const;

export function DemoResults({ reps, questionIndex, answer }: {
  reps: readonly typeof demoReps[number][]; questionIndex: number; answer: string;
}) {
  return <QuizResultCards answer={answer} reps={reps.map(rep => {
    // 第一題含部分給分的範例；其他題反過來，只有答對 / 答錯
    const credit = questionIndex === 0 ? rep.sampleCredit : rep.sampleCorrect ? 0 : 1;
    return { ...rep, correct: credit > 0, credit, score: Math.round(QUIZ.correctScore * credit) };
  })} />;
}
