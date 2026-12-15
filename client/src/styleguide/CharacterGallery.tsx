import { useEffect, useRef, useState } from "react";
import { Geologist } from "../components/Geologist.tsx";
import { PixelSprite } from "../components/PixelSprite.tsx";
import { names, portraits, type Character } from "../components/characterArt.ts";
import { frameFor, gestures, poseAt } from "./characterMotion.ts";
import { motionMode } from "../theme/motion.ts";
import "./characters.css";

const roles = ["探勘隊長", "特別主持", "大一", "大二", "大三", "大四", "大五以上"];
const accessories = ["聖誕帽", "聖誕帽", "紅蝴蝶結", "條紋圍巾", "麋鹿角", "彩色燈串", "聖誕花圈"];

type Selection = { who: Character; festive: boolean; original?: boolean };
function Drawing({ who, festive, original, tick, replay }: Selection & { tick: number; replay?: number | null }) {
  const pose = replay != null ? poseAt(who, replay, true) : tick < 0 ? "still" : poseAt(who, tick);
  return original ? <Geologist frame={0} hat="hard" scale={8} /> :
    <PixelSprite sprite={frameFor(who, festive, pose)}
      label={who + (festive ? "聖誕版" : "探勘版")} scale={6} />;
}

export function CharacterGallery() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState<Selection>({who:"老胡", festive:false});
  const [grid, setGrid] = useState(false);
  const [zoom, setZoom] = useState(12);
  const [playing, setPlaying] = useState(() => motionMode() !== "reduce");
  const [tick, setTick] = useState(-1);
  const [replay, setReplay] = useState<number | null>(null);
  const replaying = replay !== null;
  useEffect(() => {
    if (!playing && !replaying) return;
    const id = window.setInterval(() => {
      if (playing) setTick(t => t + 1);
      if (replaying) setReplay(t => t === null || t >= 9 ? null : t + 1);
    }, 125);
    return () => window.clearInterval(id);
  }, [playing, replaying]);
  const playback = <button onClick={() => {
    setPlaying(!playing);
    setReplay(null);
  }}>{playing ? "暫停動畫" : "播放動畫"}</button>;
  function tile(item: Selection, label: string) {
    return <button className="portrait" onClick={() => {
      select(item); setZoom(12); dialog.current?.showModal();
    }} aria-label={`放大${item.who}・${label}`}>
      <span className="plinth"><Drawing {...item} tick={tick} /></span>
      <span>{label}</span>
    </button>;
  }
  const {who,festive,original} = selected;
  const {w:width, h:height} = original ? {w:22, h:24} : portraits[who][festive?"christmas":"explore"];
  return <main className="cast">
    <div className="cast-wrap">
      <header>
        <a href="/styleguide">‹ 樣式預覽</a>
        <span>酒精知識王　×　地質探勘</span>
      </header>
      <h1>角色圖鑑</h1>
      <p>點選角色放大，重播招牌動作</p>
      <div className="cast-play">{playback}</div>
      <div className="cast-list">
        {names.map((name,i) => <article key={name}>
          <h2><small>{roles[i]}</small>{name}</h2>
          <div className="lineup">
            {!i && tile({who:name,festive:false,original:true},"動作版・安全帽")}
            {tile({who:name,festive:false},"探勘版")}
            {tile({who:name,festive:true},"聖誕版")}
          </div>
          <footer>{i===0 ? "16 × 28（不含鎚子）" : `20 × ${portraits[name].explore.h}`}<span>✦ {accessories[i]}</span></footer>
        </article>)}
      </div>
    </div>
    <dialog ref={dialog} aria-label="角色細節" onClose={() => setReplay(null)} onClick={e=>{
      if(e.target===dialog.current) dialog.current.close();
    }}>
      <div className="cast-detail">
        <h2>{who}・{original?"動作版":festive?"聖誕版":"探勘版"}
          <button onClick={()=>dialog.current?.close()}>關閉</button></h2>
        <div className="cast-scroll">
          <div className={grid?"grid-on":""} style={{width:width*zoom,height:height*zoom,backgroundSize:zoom+"px "+zoom+"px"}}>
            <Drawing {...selected} tick={tick} replay={replay} />
          </div>
        </div>
        {!original && <div className="cast-controls">
          {playback}
          <button onClick={() => setReplay(0)}>重播・{gestures[who]}</button>
        </div>}
        <div className="cast-controls">
          <button aria-label="縮小" disabled={zoom<=2} onClick={()=>setZoom(zoom-2)}>－</button>
          <span>{zoom} 倍</span>
          <button aria-label="放大" disabled={zoom>=28} onClick={()=>setZoom(zoom+2)}>＋</button>
          <button aria-pressed={grid} onClick={()=>setGrid(!grid)}>{grid?"隱藏":"顯示"}格線</button>
        </div>
      </div>
    </dialog>
  </main>;
}
