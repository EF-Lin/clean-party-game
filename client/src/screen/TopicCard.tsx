import { useEffect } from "react";
import type { QuizTopicInfo } from "../../../shared/types.ts";
import { PixelSprite } from "../components/PixelSprite.tsx";
import { frameFor } from "../styleguide/characterMotion.ts";
import { playSound } from "./sound.ts";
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
    <main className="slot-screen" aria-label={`酒精知識王 第 ${topic.round} 回合：${topic.name}`}>
      <section className="slot-stage topic-stage" data-phase="spin">
        <div className="slot-machine">
          <div className="slot-marquee">
            <h1>酒精知識王</h1>
            <p>
              第 {topic.round} 回合（共 {topic.rounds} 回合）
            </p>
          </div>
          <div className="slot-bulbs" aria-hidden="true">
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
          <div className="topic-name">
            <strong>{topic.name}</strong>
            <span>本回合 {topic.count} 題</span>
          </div>
        </div>
        <div className="slot-host">
          <PixelSprite sprite={frameFor("小岩石", true, 3)} label="小岩石" />
          <span>新的主題來囉！</span>
        </div>
      </section>
    </main>
  );
}
