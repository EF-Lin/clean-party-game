import { useEffect, useRef, useState } from "react";
import { GROUPS } from "../../../shared/config.ts";
import type { GroupStanding } from "../../../shared/types.ts";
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
import { GrandFinalePreview } from "./GrandFinalePreview.tsx";
import { MorningCampPreview } from "./MorningCampPreview.tsx";
import { HandheldPreview } from "./HandheldPreview.tsx";
import { HandoffPreview } from "./HandoffPreview.tsx";
import { ReturnHandoffPreview } from "./ReturnHandoffPreview.tsx";
import { MusicPreview } from "./MusicPreview.tsx";
import { FeedbackPreview } from "./FeedbackPreview.tsx";
import { FarewellPreview } from "./FarewellPreview.tsx";
import { FreezePreview } from "./FreezePreview.tsx";
import { GeodePreview } from "./GeodePreview.tsx";

/**
 * 樣式預覽頁 /styleguide：用假資料一次列出所有共用的樣式，改樣式時對照。
 * 不連伺服器，所以不用開遊戲、不用名單就能看。
 * 改了 theme/ 裡的檔案，存檔後這頁會自動更新。
 */

interface PreviewItem {
  title: string;
  desc: string;
  href: string;
  /** 顯示在卡片底部的簡短參數 */
  route: string;
  badge?: { text: string; tone: "wip" | "old" };
  muted?: boolean;
}

interface PreviewGroup {
  id: string;
  title: string;
  hint: string;
  items: PreviewItem[];
}

/** 畫面預覽目錄：依目前正式流程（探勘先、知識王後）分組排列 */
const PREVIEW_GROUPS: PreviewGroup[] = [
  {
    id: "sg-explore",
    title: "第一階段：地質探勘",
    hint: "開場大廳、猜地點投影流程、抽人晶洞與探勘結算。",
    items: [
      {
        title: "清晨探勘營地",
        desc: "開場大廳：日出配色、QR 告示牌、各組加入人數、老胡台詞輪播。",
        href: "/styleguide?preview=morning-camp",
        route: "?preview=morning-camp",
      },
      {
        title: "探勘全階段投影",
        desc: "待機筆記本、出題、時間到、抽人、揭曉、本題最佳、排行榜。",
        href: "/styleguide?preview=screen&phase=standby",
        route: "?preview=screen&phase=standby",
      },
      {
        title: "地質探勘結算",
        desc: "只算探勘分數的名次揭曉（不含手動加減分、不宣布冠軍）。",
        href: "/styleguide?preview=screen&phase=final&kind=explore",
        route: "?preview=screen&phase=final&kind=explore",
      },
      {
        title: "老胡敲晶洞",
        desc: "探勘抽人動畫：切換組別、人數與動態效果，檢視敲裂節奏與音效時機。",
        href: "/styleguide?preview=geode",
        route: "?preview=geode",
      },
    ],
  },
  {
    id: "sg-break",
    title: "中場與過場",
    hint: "兩階段之間的中場營地與階段交接動畫。",
    items: [
      {
        title: "夜晚探勘營地",
        desc: "中場休息：營火、QR 告示牌、下一關預告、野外筆記本排名與正字記號。",
        href: "/styleguide?preview=screen&phase=break",
        route: "?preview=screen&phase=break",
      },
      {
        title: "反向銜接動畫",
        desc: "中場營地 → 知識王大廳（約 10 秒）：營地 CLEAR、背背包走回小屋、進屋換聖誕裝並壁爐舉杯。",
        href: "/styleguide?preview=return-handoff",
        route: "?preview=return-handoff",
      },
      {
        title: "階段銜接動畫（舊版）",
        desc: "舊順序（知識王 → 探勘）的交接動畫，已由反向銜接動畫取代。",
        href: "/styleguide?preview=handoff",
        route: "?preview=handoff",
        badge: { text: "舊版・停用中", tone: "old" },
        muted: true,
      },
    ],
  },
  {
    id: "sg-quiz",
    title: "第二階段：酒精知識王",
    hint: "聖誕主題投影：大廳 → 主題卡 → 抽組 → 抽代表 → 出題揭曉 → 排行榜。",
    items: [
      {
        title: "聖誕研究室",
        desc: "知識王大廳：QR code、各組人數與環境彩蛋。",
        href: "/styleguide?preview=study",
        route: "?preview=study",
      },
      {
        title: "主題卡",
        desc: "新主題第一題前的回合開場卡（短／中／長標題測試）。",
        href: "/styleguide?preview=topic-card",
        route: "?preview=topic-card",
      },
      {
        title: "聖誕拉霸機",
        desc: "抽出本題上台作答的組別（可切換 1～5 組）。",
        href: "/styleguide?preview=slots",
        route: "?preview=slots",
      },
      {
        title: "雪克杯抽代表",
        desc: "聖誕小酒館吧台：老胡搖雪克杯、倒酒入高腳杯抽出代表，與代表到齊頁。",
        href: "/styleguide?preview=crystal",
        route: "?preview=crystal",
      },
      {
        title: "復古電視出題與揭曉",
        desc: "題目、倒數、圖片／解說圖、答案翻牌與對錯／部分給分印章。",
        href: "/styleguide?preview=tv-question",
        route: "?preview=tv-question",
      },
      {
        title: "復古街機排行榜",
        desc: "知識王每題後的累計分數榜（名次超車與並列第一）。",
        href: "/styleguide?preview=arcade-standings",
        route: "?preview=arcade-standings",
      },
    ],
  },
  {
    id: "sg-finale",
    title: "總結算與片尾",
    hint: "整場兩關合計結算與由主持人逐段推進的片尾。",
    items: [
      {
        title: "新版總結算",
        desc: "沿用知識王復古街機機台：兩關＋加減分多段分數條、震源球獎牌、老胡對話框與手機掌機版對照。",
        href: "/styleguide?preview=grand-finale",
        route: "?preview=grand-finale",
      },
      {
        title: "片尾：製作名單",
        desc: "投影捲動名單（內容讀取 credits.local.json 或預設值）。",
        href: "/styleguide?preview=screen&phase=final&credits=roll",
        route: "?preview=screen&phase=final&credits=roll",
      },
      {
        title: "片尾：老胡退休動畫",
        desc: "獨立播放退休過場動畫、台詞與專屬配樂。",
        href: "/styleguide?preview=farewell",
        route: "?preview=farewell",
      },
      {
        title: "片尾：專案 QR code",
        desc: "野外筆記本風格的謝幕卡與專案連結。",
        href: "/styleguide?preview=screen&phase=final&credits=star",
        route: "?preview=screen&phase=final&credits=star",
      },
    ],
  },
  {
    id: "sg-shared",
    title: "整頁總覽、手機與素材",
    hint: "快速切換所有階段的總覽頁、共用疊層、角色與音訊試聽。",
    items: [
      {
        title: "投影總覽（假資料）",
        desc: "完整投影各階段、GeoLayer 與片尾，依階段顯示題號、本題最佳、抽組與揭曉控制。",
        href: "/styleguide?preview=screen",
        route: "?preview=screen",
      },
      {
        title: "手機總覽（假資料）",
        desc: "玩家手機各階段：大廳、已送出、揭曉評級、總結算、片尾名單／Star。",
        href: "/styleguide?preview=player",
        route: "?preview=player",
      },
      {
        title: "玩家手機・掌上遊戲機",
        desc: "知識王與中場使用的掌機外框與吉祥物點擊互動。",
        href: "/styleguide?preview=handheld",
        route: "?preview=handheld",
      },
      {
        title: "冰封暫停",
        desc: "投影與手機的冰封遮罩、冰河地形卡與風聲。",
        href: "/styleguide?preview=freeze",
        route: "?preview=freeze",
      },
      {
        title: "角色圖鑑",
        desc: "老胡與五組吉祥物的探勘／聖誕裝扮與動作。",
        href: "/styleguide?preview=characters",
        route: "?preview=characters",
      },
      {
        title: "主題旋律",
        desc: "各階段背景配樂的合成旋律試聽。",
        href: "/styleguide?preview=music",
        route: "?preview=music",
      },
      {
        title: "遊戲音效",
        desc: "投影事件音效與手機提示音試聽。",
        href: "/styleguide?preview=feedback",
        route: "?preview=feedback",
      },
    ],
  },
];

const COMPONENT_LINKS: [id: string, label: string][] = [
  ["geologist", "老胡"],
  ["dialog", "對話框"],
  ["backdrop", "岩層背景"],
  ["colors", "顏色"],
  ["sizes", "字級"],
  ["buttons", "按鈕"],
  ["forms", "表單"],
  ["groups", "組別與排行"],
  ["icons", "像素圖示"],
  ["status", "狀態與倒數"],
];

const COLOR_GROUPS: { label: string; tokens: string[] }[] = [
  { label: "基礎介面", tokens: ["night", "night-dither", "panel", "panel-hi", "panel-lo", "ink", "paper", "paper-dim"] },
  { label: "強調與狀態", tokens: ["signal", "signal-hi", "signal-lo", "ok", "warn", "bad", "bad-hi", "bad-lo"] },
  { label: "岩層背景", tokens: ["strata-1", "strata-2", "strata-3", "strata-4", "strata-5"] },
  { label: "冰封暫停", tokens: ["ice-hi", "ice", "ice-mid", "ice-lo", "ice-deep"] },
  {
    label: "野外筆記本",
    tokens: ["notebook-paper", "notebook-fold", "notebook-rule", "notebook-margin", "notebook-edge", "notebook-pencil", "notebook-red"],
  },
];

const SIZES = [
  ["--fs-small", "小字：提示、標籤"],
  ["--fs-body", "內文、按鈕"],
  ["--fs-big", "大按鈕、面板標題"],
  ["--fs-heading", "小標題"],
  ["--fs-title", "大標題、倒數"],
  ["--fs-huge", "大分數"],
] as const;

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
  if (preview === "grand-finale") return <GrandFinalePreview />;
  if (preview === "morning-camp") return <MorningCampPreview />;
  if (preview === "handheld") return <HandheldPreview />;
  if (preview === "handoff") return <HandoffPreview />;
  if (preview === "return-handoff") return <ReturnHandoffPreview />;
  if (preview === "music") return <MusicPreview />;
  if (preview === "feedback") return <FeedbackPreview />;
  if (preview === "farewell") return <FarewellPreview />;
  if (preview === "freeze") return <FreezePreview />;
  if (preview === "geode") return <GeodePreview />;
  if (preview === "characters") return <CharacterGallery />;
  if (preview === "screen") return <ScreenPreview />;
  // /styleguide?preview=player：手機畫面的假資料預覽
  if (preview === "player") return <PlayerPreview />;
  return <StyleguidePage />;
}

function StyleguidePage() {
  const reduce = motionMode() === "reduce";
  const motionParams = new URLSearchParams(window.location.search);
  motionParams.set("motion", reduce ? "full" : "reduce");
  const motionHref = `/styleguide?${motionParams.toString()}`;
  return (
    <div className="page styleguide" id="top">
      <header className="sg-header">
        <div className="sg-title-row">
          <h1 className="title">系館猜猜樂・樣式預覽</h1>
          <a className="button-link secondary small sg-motion-link" href={motionHref}>
            {reduce ? "動態：已減少（點此開啟）" : "動態：一般（點此減少）"}
          </a>
        </div>
        <p className="hint">
          以假資料檢視各畫面與共用樣式，不連伺服器。顏色與字級定義在 <code>client/src/theme/tokens.css</code>；說明見{" "}
          <code>client/src/theme/README.md</code>。
        </p>
        <div className="sg-toolbar">
          <ThemeTabs />
        </div>
        <nav className="sg-toc" aria-label="頁面目錄">
          <div className="sg-toc-row">
            <span className="sg-toc-label">畫面預覽</span>
            {PREVIEW_GROUPS.map((g) => (
              <a key={g.id} href={`#${g.id}`}>{g.title}</a>
            ))}
          </div>
          <div className="sg-toc-row">
            <span className="sg-toc-label">共用元件</span>
            {COMPONENT_LINKS.map(([id, label]) => (
              <a key={id} href={`#${id}`}>{label}</a>
            ))}
          </div>
        </nav>
      </header>
      <main className="sg-main">
        <div className="sg-heading-row">
          <h2 className="sg-heading">畫面預覽</h2>
          <p className="hint sg-flow">大廳 → 地質探勘 → 探勘結算 → 中場休息 → 知識王大廳 → 酒精知識王 → 總結算 → 片尾</p>
        </div>
        {PREVIEW_GROUPS.map((group) => (
          <section key={group.id} id={group.id} className="panel sg-group" aria-labelledby={`${group.id}-title`}>
            <div className="sg-group-head">
              <h3 id={`${group.id}-title`}>{group.title}</h3>
              <p className="hint">{group.hint}</p>
            </div>
            <ul className="sg-grid">
              {group.items.map((item) => (
                <li key={item.href}>
                  <a className={`sg-card${item.muted ? " muted" : ""}`} href={item.href}>
                    <span className="sg-card-head">
                      <strong>{item.title}</strong>
                      {item.badge && <span className={`tag sg-badge-${item.badge.tone}`}>{item.badge.text}</span>}
                    </span>
                    <span className="sg-card-desc">{item.desc}</span>
                    <code className="sg-card-route">{item.route}</code>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <div className="sg-heading-row sg-heading-spacer" id="sg-components">
          <h2 className="sg-heading">共用樣式與元件</h2>
          <a className="sg-link sg-top-link" href="#top">↑ 回到頂端</a>
        </div>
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
      </main>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="panel">
      <div className="sg-section-head">
        <h3>{title}</h3>
        <a className="sg-top-link" href="#top">↑ 頂端</a>
      </div>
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
    <Section id="geologist" title="老胡（Geologist）">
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
    <Section id="dialog" title="對話框（DialogBox）與台詞">
      <p className="hint">台詞在 <code>client/src/content/geologist.json</code>，每個情境一組，由 <code>geologist/lines.ts</code> 讀取。</p>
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
    <Section id="backdrop" title="岩層背景（整頁後面）">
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
    <Section id="colors" title="顏色">
      <div className="sg-swatch-groups">
        {COLOR_GROUPS.map((group) => (
          <div key={group.label} className="sg-swatch-group">
            <h4 className="sg-subhead">{group.label}</h4>
            <ul className="sg-swatches">
              {group.tokens.map((c) => (
                <li key={c}>
                  <span className="sg-swatch" style={{ background: `var(--color-${c})` }} />
                  <code>--color-{c}</code>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="sg-swatch-group">
        <h4 className="sg-subhead">組別色（<code>shared/config.ts</code>，屬於遊戲資料）</h4>
        <div className="row start">
          {GROUPS.map((g) => (
            <GroupChip key={g.id} group={g.id} />
          ))}
        </div>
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
    <Section id="sizes" title={`字級（目前螢幕密度 ${dpr}）`}>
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
  }, [token, dpr]);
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
    <Section id="buttons" title="按鈕">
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
    <Section id="forms" title="輸入框、勾選、標籤">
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
    <Section id="groups" title="組別色塊（GroupChip）">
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
    <Section id="icons" title="像素圖示（PixelIcon）">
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
    <Section id="status" title="連線狀態、倒數、大分數">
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
