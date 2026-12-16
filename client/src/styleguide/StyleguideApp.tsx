import { useEffect, useRef, useState } from "react";
import { GROUPS, type GroupId } from "../../../shared/config.ts";
import type { GroupStanding } from "../../../shared/types.ts";
import { Roulette } from "../animations/Roulette.tsx";
import { Geode } from "../animations/Geode.tsx";
import { ConnectionBar } from "../components/ConnectionBar.tsx";
import { GroupChip } from "../components/GroupChip.tsx";
import { PIXEL_ICON_NAMES, PixelIcon } from "../components/PixelIcon.tsx";
import { Standings } from "../components/Standings.tsx";
import { groupColor } from "../groups.ts";
import { motionMode } from "../theme/motion.ts";
import { Geologist, type GeologistAction } from "../components/Geologist.tsx";
import { CyclingDialog, DialogBox } from "../components/DialogBox.tsx";
import { Stereonet } from "../components/Stereonet.tsx";
import { LINES, STRUCTURES, STRUCTURE_ORDER, type LineKey, type StructureKind } from "../geologist/lines.ts";
import { setBackdropIntensity, setBackdropStructure } from "../theme/backdrop.ts";
import { THEMES, setTheme, useTheme } from "../theme/theme.ts";
import { PlayerPreview } from "./PlayerPreview.tsx";
import { ScreenPreview } from "./ScreenPreview.tsx";
import { CharacterGallery } from "./CharacterGallery.tsx";
import { StudyPreview } from "./StudyPreview.tsx";
import { SlotPreview } from "./SlotPreview.tsx";
import { TopicCardPreview } from "./TopicCardPreview.tsx";
import { CrystalPreview } from "./CrystalPreview.tsx";
import { TvQuestionPreview } from "./TvQuestionPreview.tsx";
import { ArcadeStandingsPreview } from "./ArcadeStandingsPreview.tsx";
import { HandheldPreview } from "./HandheldPreview.tsx";
import { HandoffPreview } from "./HandoffPreview.tsx";
import { MusicPreview } from "./MusicPreview.tsx";
import { FeedbackPreview } from "./FeedbackPreview.tsx";
import { FarewellPreview } from "./FarewellPreview.tsx";
import { FreezePreview } from "./FreezePreview.tsx";

/**
 * 樣式預覽頁 /styleguide：用假資料一次列出所有共用的樣式，改樣式時對照。
 * 不連伺服器，所以不用開遊戲、不用名單就能看。
 * 改了 theme/ 裡的檔案，存檔後這頁會自動更新。
 */

const COLORS = [
  "night",
  "night-dither",
  "panel",
  "panel-hi",
  "panel-lo",
  "ink",
  "paper",
  "paper-dim",
  "signal",
  "signal-hi",
  "signal-lo",
  "ok",
  "warn",
  "bad",
  "bad-hi",
  "bad-lo",
  "strata-1",
  "strata-2",
  "strata-3",
  "strata-4",
  "strata-5",
];

const SIZES = [
  ["--fs-small", "小字：提示、標籤"],
  ["--fs-body", "內文、按鈕"],
  ["--fs-big", "大按鈕、面板標題"],
  ["--fs-heading", "小標題"],
  ["--fs-title", "大標題、倒數"],
  ["--fs-huge", "大分數"],
] as const;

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

const FAKE_STANDINGS: GroupStanding[] = [
  { group: "y3", total: 12840, rank: 1 },
  { group: "y1", total: 11020, rank: 2 },
  { group: "y5", total: 11020, rank: 2 },
  { group: "y2", total: 7300, rank: 4 },
  { group: "y4", total: 2100, rank: 5 },
];

export function StyleguideApp() {
  // /styleguide?preview=screen：投影畫面的假資料預覽
  const preview = new URLSearchParams(window.location.search).get("preview");
  if (preview === "study") return <StudyPreview />;
  if (preview === "slots") return <SlotPreview />;
  if (preview === "topic-card") return <TopicCardPreview />;
  if (preview === "crystal") return <CrystalPreview />;
  if (preview === "tv-question") return <TvQuestionPreview />;
  if (preview === "arcade-standings") return <ArcadeStandingsPreview />;
  if (preview === "handheld") return <HandheldPreview />;
  if (preview === "handoff") return <HandoffPreview />;
  if (preview === "music") return <MusicPreview />;
  if (preview === "feedback") return <FeedbackPreview />;
  if (preview === "farewell") return <FarewellPreview />;
  if (preview === "freeze") return <FreezePreview />;
  if (preview === "characters") return <CharacterGallery />;
  if (preview === "screen") return <ScreenPreview />;
  // /styleguide?preview=player：手機畫面的假資料預覽
  if (preview === "player") return <PlayerPreview />;
  return <StyleguidePage />;
}

function StyleguidePage() {
  return (
    <div className="page styleguide">
      <header className="sg-header">
        <h1 className="title">地質探勘・樣式預覽</h1>
        <p className="hint">
          所有共用樣式的長相。顏色、字級在 client/src/theme/tokens.css；說明在 client/src/theme/README.md。
        </p>
        <ThemeTabs />
        <a className="sg-link" href="/styleguide?preview=study">▶ 酒精知識王・聖誕研究室</a>
        <p><a className="sg-link" href="/styleguide?preview=topic-card">▶ 酒精知識王・主題卡</a></p>
        <p><a className="sg-link" href="/styleguide?preview=slots">▶ 酒精知識王・聖誕拉霸機</a></p>
        <p><a className="sg-link" href="/styleguide?preview=crystal">▶ 酒精知識王・水晶球抽代表</a></p>
        <p><a className="sg-link" href="/styleguide?preview=tv-question">▶ 酒精知識王・復古電視出題</a></p>
        <p><a className="sg-link" href="/styleguide?preview=arcade-standings">▶ 酒精知識王・復古街機排行榜</a></p>
        <p><a className="sg-link" href="/styleguide?preview=handheld">▶ 玩家手機・掌上遊戲機</a></p>
        <p><a className="sg-link" href="/styleguide?preview=handoff">▶ 酒精知識王・地質探勘交接動畫</a></p>
        <p><a className="sg-link" href="/styleguide?preview=music">▶ 老胡的主題旋律</a></p>
        <p><a className="sg-link" href="/styleguide?preview=feedback">▶ 遊戲音效與手機震動</a></p>
        <p><a className="sg-link" href="/styleguide?preview=farewell">▶ 老胡的退休片尾</a></p>
        <p><a className="sg-link" href="/styleguide?preview=freeze">▶ 冰封暫停・投影與手機</a></p>
        <a className="sg-link" href="/styleguide?preview=characters">▶ 角色圖鑑・老胡與吉祥物</a>
        <p>
          <a className="sg-link" href="/styleguide?preview=screen">
            ▶ 用假資料預覽投影畫面的每個階段（地質主題的老胡、地層柱、頭燈電量、野帳本…）
          </a>
          <br />
          <a className="sg-link" href="/styleguide?preview=player">
            ▶ 用假資料預覽手機畫面（狀態框、老胡、傾斜儀、稱號…）
          </a>
        </p>
      </header>
      <main className="sg-main">
        <GeologistSection />
        <DialogSection />
        <BackdropSection />
        <ColorsSection />
        <SizesSection />
        <ButtonsSection />
        <FormsSection />
        <GroupsSection />
        <IconsSection />
        <StatusSection />
        <RouletteSection title="抽人動畫：老胡敲晶洞（Geode）" Anim={Geode} replay="重敲一次" />
        <RouletteSection title="抽人輪盤（Roulette，舊版）" Anim={Roulette} replay="重播輪盤" />
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

const ACTIONS: [GeologistAction, string][] = [
  ["idle", "待機"],
  ["talk", "說話"],
  ["hammer", "敲地質鎚"],
  ["cheer", "歡呼"],
  ["walk", "快走（殘影）"],
];

/** 主題切換：整頁一起換（網址也可以加 ?theme=christmas） */
function ThemeTabs() {
  const theme = useTheme();
  return (
    <div className="tabs" role="group" aria-label="主題">
      {THEMES.map((t) => (
        <button
          key={t.id}
          className={t.id === theme ? "active" : undefined}
          onClick={() => setTheme(t.id, { force: true })}
        >
          {t.name}
        </button>
      ))}
    </div>
  );
}

function GeologistSection() {
  return (
    <Section title="老胡（Geologist）">
      <p className="hint">造型在 client/src/components/Geologist.tsx 的 BASE 格子。</p>
      <ul className="sg-geologists">
        {ACTIONS.map(([a, name]) => (
          <li key={a}>
            <Geologist action={a} scale={5} />
            <code>{a}</code>
            <span>{name}</span>
          </li>
        ))}
        <li>
          <Geologist action="walk" scale={5} flip />
          <code>flip</code>
          <span>面向左邊</span>
        </li>
      </ul>
    </Section>
  );
}

const LINE_KEYS = Object.keys(LINES) as LineKey[];

function DialogSection() {
  const [key, setKey] = useState<LineKey>("lobby");
  const [n, setN] = useState(0);
  const list = LINES[key];
  const nextLine = () => setN((v) => v + 1);
  return (
    <Section title="對話框（DialogBox）與台詞">
      <p className="hint">台詞在 client/src/geologist/lines.ts，每個情境一組，隨機挑一句。</p>
      <div className="tabs">
        {LINE_KEYS.map((k) => (
          <button
            key={k}
            className={k === key ? "active" : undefined}
            onClick={() => {
              setKey(k);
              setN(0);
            }}
          >
            {k}
          </button>
        ))}
      </div>
      <DialogBox text={list[n % list.length]} onNext={nextLine} />
      <div className="row start">
        <button className="secondary" onClick={nextLine}>
          ▶ 下一句
        </button>
      </div>
      <h3>赤平投影載入動畫（Stereonet）</h3>
      <div className="row start">
        <Stereonet label="連線中…" />
        <Stereonet scale={2} />
      </div>
    </Section>
  );
}

function BackdropSection() {
  const [kind, setKind] = useState<StructureKind>("fold");
  const [k, setK] = useState(0.42);
  return (
    <Section title="岩層背景（整頁後面）">
      <p className="hint">
        背景是整頁的岩層剖面。下面切換構造，整頁背景會跟著換；投影每往下挖一層會換一種構造。
      </p>
      <div className="tabs">
        {STRUCTURE_ORDER.map((s) => (
          <button
            key={s}
            className={s === kind ? "active" : undefined}
            onClick={() => {
              setKind(s);
              setBackdropStructure(s);
            }}
          >
            {STRUCTURES[s].name}
          </button>
        ))}
      </div>
      <div className="tabs">
        {[
          [0.42, "投影（明顯）"],
          [0.24, "玩家（淡）"],
          [0.1, "管理（很淡）"],
        ].map(([v, name]) => (
          <button
            key={v}
            className={v === k ? "active" : undefined}
            onClick={() => {
              setK(v as number);
              setBackdropIntensity(v as number);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <CyclingDialog key={kind} lines={STRUCTURES[kind].lines} />
    </Section>
  );
}

function ColorsSection() {
  return (
    <Section title="顏色">
      <ul className="sg-swatches">
        {COLORS.map((c) => (
          <li key={c}>
            <span className="sg-swatch" style={{ background: `var(--color-${c})` }} />
            <code>--color-{c}</code>
          </li>
        ))}
      </ul>
      <p className="hint">組別色在 shared/config.ts（遊戲資料）：</p>
      <div className="row start">
        {GROUPS.map((g) => (
          <GroupChip key={g.id} group={g.id} />
        ))}
      </div>
    </Section>
  );
}

/** 每個字級實際是幾 px、在這個螢幕上銳不銳利 */
function SizesSection() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const on = () => redraw((n) => n + 1);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const dpr = window.devicePixelRatio || 1;
  return (
    <Section title={`字級（目前螢幕密度 ${dpr}）`}>
      <p className="hint">俐方體的格線是 12px：字級 × 螢幕密度是 12 的倍數時最銳利。</p>
      <ul className="sg-sizes">
        {SIZES.map(([v, label]) => (
          <SizeRow key={v} token={v} label={label} dpr={dpr} />
        ))}
      </ul>
    </Section>
  );
}

function SizeRow({ token, label, dpr }: { token: string; label: string; dpr: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [px, setPx] = useState(0);
  useEffect(() => {
    if (ref.current) setPx(parseFloat(getComputedStyle(ref.current).fontSize));
  });
  const device = Math.round(px * dpr * 1000) / 1000;
  const sharp = device > 0 && Math.abs(device / 12 - Math.round(device / 12)) < 0.01;
  return (
    <li>
      <span ref={ref} style={{ fontSize: `var(${token})` }}>
        地質探勘 123
      </span>
      <small>
        <code>{token}</code> {label}：{Math.round(px * 100) / 100}px {sharp ? "✓ 銳利" : "✗ 會糊"}
      </small>
    </li>
  );
}

function ButtonsSection() {
  const [tab, setTab] = useState(0);
  return (
    <Section title="按鈕">
      <p className="hint">滑鼠移上去、按下去也看一下；按 Tab 鍵可以看到鍵盤焦點的虛線框。</p>
      <div className="row start">
        <button>主要按鈕</button>
        <button className="secondary">次要按鈕</button>
        <button className="danger">危險按鈕</button>
        <button disabled>停用</button>
        <button className="secondary" disabled>
          停用（次要）
        </button>
        <button aria-busy="true">送出中…</button>
        <button aria-pressed="true" className="secondary">
          切換：開
        </button>
      </div>
      <div className="row start">
        <button className="small">小按鈕</button>
        <button className="secondary small">小次要</button>
        <button className="danger small">小危險</button>
      </div>
      <button className="big">大按鈕（整排）</button>
      <h3>分頁</h3>
      <div className="tabs">
        {["全部", "大一", "大二", "大三", "停用的分頁"].map((t, i) => (
          <button key={t} className={i === tab ? "active" : undefined} disabled={i === 4} onClick={() => setTab(i)}>
            {t}
          </button>
        ))}
      </div>
    </Section>
  );
}

function FormsSection() {
  return (
    <Section title="輸入框、勾選、標籤">
      <input placeholder="搜尋名字" />
      <select defaultValue="y1">
        {GROUPS.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>
      <label className="check">
        <input type="checkbox" defaultChecked /> 勾選框
      </label>
      <div className="row start">
        <span className="tag">黑板</span>
        <span className="hint">提示文字（.hint）</span>
        <span className="error">錯誤訊息（.error）</span>
      </div>
      <p className="notice">提醒條（.notice）：網路不穩，答案會在連上後送出</p>
    </Section>
  );
}

function GroupsSection() {
  return (
    <Section title="組別色塊（GroupChip）">
      <div className="row start">
        {GROUPS.map((g) => (
          <GroupChip key={g.id} group={g.id}>
            {g.name}・王小明
          </GroupChip>
        ))}
      </div>
      <div className="row start">
        {GROUPS.map((g) => (
          <GroupChip key={g.id} group={g.id} variant="text" />
        ))}
      </div>
      <h3>排行榜（Standings）</h3>
      <Standings standings={FAKE_STANDINGS} highlight="y5" />
    </Section>
  );
}

function IconsSection() {
  return (
    <Section title="像素圖示（PixelIcon）">
      <p className="hint">圖案在 client/src/components/PixelIcon.tsx，一個字元 = 一個像素點。</p>
      <ul className="sg-icons">
        {PIXEL_ICON_NAMES.map((n) => (
          <li key={n}>
            <PixelIcon name={n} scale={3} style={{ color: "var(--color-signal)" }} />
            <PixelIcon name={n} scale={2} style={{ color: groupColor("y4") }} />
            <code>{n}</code>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function StatusSection() {
  return (
    <Section title="連線狀態、倒數、大分數">
      <ConnectionBar status="online" />
      <ConnectionBar status="connecting" />
      <ConnectionBar status="offline" />
      <div className="row">
        <div className="countdown">剩 12 秒</div>
        <div className="countdown urgent">剩 4 秒</div>
      </div>
      <p className="big-score">12,840 分</p>
    </Section>
  );
}

function RouletteSection({
  title,
  Anim,
  replay,
}: {
  title: string;
  Anim: typeof Roulette;
  replay: string;
}) {
  const [count, setCount] = useState(8);
  const [group, setGroup] = useState<GroupId>("y2");
  const [run, setRun] = useState(0);
  const [log, setLog] = useState("");
  const candidates = FAKE_NAMES.slice(0, count);
  const winner = candidates.length ? candidates[(run * 7) % candidates.length] : null;
  const reduce = motionMode() === "reduce";
  return (
    <Section title={title}>
      <div className="row start">
        <span>人數</span>
        <div className="tabs">
          {[0, 1, 8, 21].map((n) => (
            <button key={n} className={n === count ? "active" : undefined} onClick={() => setCount(n)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="tabs">
        {GROUPS.map((g) => (
          <button key={g.id} className={g.id === group ? "active" : undefined} onClick={() => setGroup(g.id)}>
            {g.name}
          </button>
        ))}
      </div>
      <div className="row start">
        <button onClick={() => setRun((r) => r + 1)}>{replay}</button>
        <a className="sg-link" href={reduce ? "?motion=full" : "?motion=reduce"}>
          {reduce ? "改成一般動畫" : "改成減少動態效果"}
        </a>
      </div>
      {/* 模擬投影畫面的字級，輪盤大小跟投影一樣 */}
      <div className="sg-stage">
        <Anim
          key={`${run}-${count}-${group}`}
          candidates={candidates}
          winner={winner}
          color={groupColor(group)}
          onTick={() => setLog((l) => (l.length > 40 ? "喀" : l + "喀"))}
          onBang={() => setLog((l) => l + " 砰！")}
          onDone={() => setLog((l) => l + "（播完）")}
        />
      </div>
      <p className="hint">音效時機（onTick／onBang）：{log}</p>
    </Section>
  );
}
