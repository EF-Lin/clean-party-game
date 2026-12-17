import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { GROUPS } from "../../../shared/config.ts";
import { PixelSprite, toSprite } from "../components/PixelSprite.tsx";
import { characterRows, portraits } from "../components/characterArt.ts";
import { drawStudy } from "../styleguide/studyArt.ts";
import { StudyAmbience, studySurprises, type StudySurprise } from "../styleguide/StudyAmbience.tsx";
import S from "../content/screen.json";
import "../styleguide/study.css";

function buildCode(playerUrl: string) {
  try {
    const qr = QRCode.create(playerUrl, { errorCorrectionLevel: "H" }).modules;
    const dots: string[] = [];
    const borders: string[] = [];
    const middle = Math.floor(qr.size / 2);
    let logoFits = true;
    for (let y = 0; y < qr.size; y++) {
      for (let x = 0; x < qr.size; x++) {
        if (Math.abs(x - middle) <= 3 && Math.abs(y - middle) <= 3 && qr.isReserved(x, y)) logoFits = false;
        if (!qr.get(y, x)) continue;
        const dx = Math.min(x, qr.size - 1 - x);
        const dy = Math.min(y, qr.size - 1 - y);
        const finder = (x < 7 || y < 7) && dx < 7 && dy < 7;
        const edge = finder && (dx === 0 || dx === 6 || dy === 0 || dy === 6);
        (edge ? borders : dots).push(`M${x} ${y}h1v1h-1z`);
      }
    }
    return { size: qr.size, dots: dots.join(""), borders: borders.join(""), logoFits, middle };
  } catch {
    return null;
  }
}

// 保留圖鑑裡的帽子、捲髮與臉，另外畫坐姿、手和高腳杯。
const seatedRows = [
  ...characterRows("老胡",true).slice(0,16),
  ".....oDDDDDDDDDDo..*..",
  "....oDDFDDZDDDFDDo.*..",
  "...oDDDFDDZDDDFDDosso.",
  "...osDDFDDZDDDFDDDsso.",
  "...osSDFDDZDDDFooo***o",
  ".....ooDDDZDDDDo......",
  "......okkkkkkkkko.....",
  ".....okkkkookkkko.....",
  "....okkkko.okkkko.....",
  "...oookko..okkkko.....",
  "...ooooo...oooooo.....",
];
export const seated = toSprite(seatedRows.map((row, i) => {
  const cup = ["*****","*...*","*mmm*","*mrm*",".***.","..*.."];
  return i >= 10 && i < 16 ? row.slice(0,17) + cup[i-10] : row;
}));
const sipping = toSprite(seatedRows.map((row, i) => {
  const glass = ["*****", "*mmm*", ".***.", "..*..", "..*.."];
  if (i >= 12 && i <= 16) return row.slice(0, 13) + glass[i-12] + row.slice(18).replaceAll("*", ".");
  return row.replaceAll("*", i >= 16 ? "." : "*");
}));

export function StudyRoom({ playerUrl, joined, totals, playing, manualSurprise, preview = false }: {
  playerUrl: string;
  joined: readonly number[];
  totals?: readonly number[];
  playing: boolean;
  manualSurprise?: { name: StudySurprise; id: number } | null;
  preview?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [surprise, setSurprise] = useState<{name: StudySurprise; id: number} | null>(null);
  const nextId = useRef(0);
  const remaining = useRef<StudySurprise[]>([]);
  useEffect(() => {
    if (manualSurprise) setSurprise({ name: manualSurprise.name, id: ++nextId.current });
  }, [manualSurprise]);
  useEffect(() => {
    if (!playing) {
      setSurprise(null);
      return;
    }
    const timer = window.setTimeout(() => {
      if (!remaining.current.length) remaining.current = studySurprises.map(({name}) => name);
      const index = Math.floor(Math.random() * remaining.current.length);
      setSurprise({ name: remaining.current.splice(index, 1)[0], id: ++nextId.current });
    }, surprise ? 9000 + Math.random() * 6000 : 5500);
    return () => window.clearTimeout(timer);
  }, [playing, surprise]);
  const qr = useMemo(() => buildCode(playerUrl), [playerUrl]);
  const previousJoined = useRef(joined);
  const [flashes, setFlashes] = useState(() => joined.map(() => 0));
  useEffect(() => {
    const previous = previousJoined.current;
    previousJoined.current = joined;
    if (playing && joined.some((count, i) => count > previous[i])) {
      setFlashes(values => values.map((value, i) => joined[i] > previous[i] ? value + 1 : value));
    }
  }, [joined, playing]);

  const counts = joined.map((count, i) => totals ? `${count}/${totals[i]}` : count);
  const activeSurprise = playing ? surprise : null;
  const JoinGraphic = preview ? "a" : "g";
  useLayoutEffect(() => {
    if (canvas.current) drawStudy(canvas.current);
  }, []);

  return <div className="study-room" data-playing={playing}>
    <canvas width={480} height={270} ref={canvas} aria-hidden="true" />
    <svg viewBox="0 0 480 270" shapeRendering="crispEdges" aria-label="聖誕研究室">
      <StudyAmbience surprise={activeSurprise} />
      <g textAnchor="middle" fontSize="28">
        <text x="240" y="55" fill="#55192a">{S.stage.quiz}</text>
        <text x="240" y="53" fill="#ffdf78">{S.stage.quiz}</text>
      </g>
      <JoinGraphic href={preview ? playerUrl : undefined} aria-label={preview ? "開啟本機玩家頁" : undefined}>
        {qr && <svg role="img" aria-label={S.lobby.qrAlt} x="175" y="96" width="102" height="102" viewBox={`-4 -4 ${qr.size+8} ${qr.size+8}`}>
          <path d={qr.dots} fill="#07362e" />
          <path d={qr.borders} fill="#811f35" />
          {preview && qr.logoFits && <g transform={`translate(${qr.middle-3} ${qr.middle-3})`}>
            <rect width="7" height="7" fill="#fff4d3" />
            <g transform="translate(.5 .65) scale(.3)"><PixelSprite sprite={portraits.小岩石.christmas} scale={1} /></g>
          </g>}
        </svg>}
        <text x="240" y="240" fill="#fff1bf" textAnchor="middle" fontSize="12">{qr ? S.lobby.scan : S.lobby.useUrl}</text>
      </JoinGraphic>
      <text x="405" y="96" textAnchor="middle" fill="#ffe39a" fontSize="15">{S.lobby.joinedTitle}</text>
      {GROUPS.map(({id,name},i) => (
        <g key={id} transform={`translate(358 ${116+i*17})`} fontSize="13">
          {playing && flashes[i] !== 0 &&
            <rect key={flashes[i]} className="study-chalk-flash" x="-5" y="-12" width="107" height="16" fill="#ffe99a" />}
          <text fill="#f1f3dd">{name}</text>
          <text x="94" textAnchor="end" fill="#ffde87" fontSize={totals ? 11 : undefined}>
            {counts[i]}{totals ? "" : S.lobby.people}
          </text>
        </g>
      ))}
      <g transform="translate(71 164) scale(1.14)" role="img" aria-label="坐在壁爐旁喝紅酒的老胡">
        {activeSurprise?.name === "sip" ? <g key={activeSurprise.id}>
          <PixelSprite sprite={seated} className="study-sip-rest" />
          <PixelSprite sprite={sipping} className="study-sip" />
        </g> : <PixelSprite sprite={seated} />}
      </g>
      <g transform="translate(120 201)"><g key={activeSurprise?.name === "hat" ? activeSurprise.id : "rock"} className={activeSurprise?.name === "hat" ? "study-rock" : undefined}><PixelSprite sprite={portraits.小岩石.christmas} scale={1.5} label="小岩石" /></g></g>
      <g transform="translate(98 96)"><PixelSprite sprite={portraits.小水晶.christmas} scale={1.5} label="樹上的小水晶" /></g>
      <g transform="translate(32 193)"><PixelSprite sprite={portraits.小火山.christmas} label="小火山" /></g>
      <g transform="translate(429 196) scale(-1 1)"><PixelSprite sprite={portraits.小恐龍.christmas} label="小恐龍" /></g>
      <g transform="translate(400 20)"><g key={activeSurprise?.name === "bone" ? activeSurprise.id : "bone"} className={activeSurprise?.name === "bone" ? "study-bone" : undefined}><PixelSprite sprite={portraits.雞爪骨頭標本.christmas} scale={1.3} label="雞爪骨頭標本" /></g></g>
      <g transform="translate(309 223)"><PixelSprite sprite={portraits.鸚鵡螺.christmas} label="鸚鵡螺" /></g>
    </svg>
  </div>;
}
