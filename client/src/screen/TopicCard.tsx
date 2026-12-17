import { useEffect } from "react";
import type { QuizTopicInfo } from "../../../shared/types.ts";
import { PixelSprite } from "../components/PixelSprite.tsx";
import { frameFor } from "../styleguide/characterMotion.ts";
import { playSound } from "./sound.ts";
import S from "../content/screen.json";
import { fill } from "../content/text.tsx";
import "../styleguide/slots.css";
import "../styleguide/topicCard.css";

/**
 * 知識王的主題卡：進入新主題的第一題、還沒抽組時顯示（例如「第 2 回合　葡萄酒」）。
 * 主持人按「抽組」後換成拉霸機。外框沿用拉霸機的看板，兩個畫面接起來是同一台機器。
 */
export function TopicCard({ topic, sound = true }: { topic: QuizTopicInfo; sound?: boolean }) {
  useEffect(() => {
    if (sound) playSound("fanfare");
  }, [sound]);
  return (
    <main className="slot-screen" aria-label={fill(S.topic.label, { round: topic.round, name: topic.name })}>
      <section className="slot-stage topic-stage" data-phase="spin">
        <div className="slot-machine">
          <div className="slot-marquee">
            <h1>{S.stage.quiz}</h1>
            <p>
              {fill(S.topic.round, { round: topic.round, rounds: topic.rounds })}
            </p>
          </div>
          <div className="slot-bulbs" aria-hidden="true">
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
          <div className="topic-name">
            <strong>{topic.name}</strong>
            <span>{fill(S.topic.count, { count: topic.count })}</span>
          </div>
        </div>
        <div className="slot-host">
          <PixelSprite sprite={frameFor("小岩石", true, 3)} label="小岩石" />
          <span>{S.topic.host}</span>
        </div>
      </section>
    </main>
  );
}
