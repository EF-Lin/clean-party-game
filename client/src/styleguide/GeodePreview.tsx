import { useEffect, useState } from "react";
import { GROUPS, type GroupId } from "../../../shared/config.ts";
import { Geode } from "../animations/Geode.tsx";
import { groupColor } from "../groups.ts";
import { setBackdropIntensity } from "../theme/backdrop.ts";
import { motionMode } from "../theme/motion.ts";

const FAKE_NAMES = [
  "王小明",
  "陳怡君",
  "林志豪",
  "張雅婷",
  "李承恩",
  "黃柏翰",
  "吳佳穎",
  "劉冠廷",
  "蔡宜蓁",
  "楊子賢",
  "許書豪",
  "鄭家瑜",
  "謝明哲",
  "郭品妤",
  "洪宇翔",
  "邱詩涵",
  "曾柏宇",
  "廖心怡",
  "賴俊傑",
  "周芷晴",
  "很長很長很長的測試名字",
];

/** 抽人動畫「老胡敲晶洞」的獨立預覽：/styleguide?preview=geode */
export function GeodePreview() {
  const [count, setCount] = useState(8);
  const [group, setGroup] = useState<GroupId>("y2");
  const [run, setRun] = useState(0);
  const [log, setLog] = useState("");
  const candidates = FAKE_NAMES.slice(0, count);
  const winner = candidates.length ? candidates[(run * 7) % candidates.length] : null;
  const reduce = motionMode() === "reduce";
  const motionHref = `/styleguide?preview=geode&motion=${reduce ? "full" : "reduce"}`;

  // 岩層背景濃淡對齊正式投影畫面
  useEffect(() => setBackdropIntensity(0.32), []);

  function replay(nextCount = count, nextGroup = group) {
    setCount(nextCount);
    setGroup(nextGroup);
    setLog("");
    setRun((r) => r + 1);
  }

  return (
    <main className="sg-shell" aria-label="老胡敲晶洞預覽">
      <div className="sg-shell-stage sg-shell-center">
        <div className="sg-geode-stage">
          <Geode
            key={`${run}-${count}-${group}`}
            candidates={candidates}
            winner={winner}
            color={groupColor(group)}
            onTick={() => setLog((l) => (l.length > 40 ? "喀" : `${l}喀`))}
            onBang={() => setLog((l) => `${l} 砰！`)}
            onDone={() => setLog((l) => `${l}（播完）`)}
          />
          <p className="sg-geode-log" aria-live="polite">
            音效時機（onTick／onBang）：{log || "—"}
          </p>
        </div>
      </div>

      <nav className="sg-dock" aria-label="預覽控制">
        <a href="/styleguide">‹ 樣式預覽</a>
        <span className="sg-dock-sep" aria-hidden="true" />
        <label>
          人數{" "}
          <select value={count} onChange={(e) => replay(Number(e.target.value), group)}>
            {[0, 1, 8, 21].map((n) => (
              <option key={n} value={n}>
                {n} 人
              </option>
            ))}
          </select>
        </label>
        {GROUPS.map((g) => (
          <button
            key={g.id}
            type="button"
            className={g.id === group ? "active" : undefined}
            onClick={() => replay(count, g.id)}
          >
            {g.name}
          </button>
        ))}
        <span className="sg-dock-sep" aria-hidden="true" />
        <button type="button" onClick={() => replay()}>
          重敲一次
        </button>
        <a href={motionHref}>{reduce ? "動態：已減少" : "動態：一般"}</a>
      </nav>
    </main>
  );
}
