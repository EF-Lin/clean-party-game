import { useId } from "react";

export const studySurprises = [
  {name: "sleigh", label: "麋鹿雪橇飛過"},
  {name: "star", label: "樹頂星星亮起"},
  {name: "bone", label: "雞爪標本動一下"},
  {name: "sip", label: "老胡喝紅酒"},
  {name: "hat", label: "小岩石替標本戴帽子"},
] as const;
export type StudySurprise = typeof studySurprises[number]["name"];

// 雪在窗框後面，兩側布簾與十字窗櫺留空。
const flakes = Array.from({length: 34}, (_, i) => ({
  x: 17 + ((i * 19) % 57),
  y: 29 + ((i * 13) % 67),
  delay: -(i % 13) * .67,
  speed: 3.2 + (i % 7) * .65,
}));

export function StudyAmbience({surprise}: {surprise: {name: StudySurprise; id: number} | null}) {
  // 反向銜接動畫會疊在 StudyRoom 上方，用 useId 避免同頁的 clipPath id 相撞
  const id = useId();
  const windowClip = `${id}-window`;
  const hearthClip = `${id}-hearth`;
  return <g aria-hidden="true" pointerEvents="none">
    <defs>
      <clipPath id={windowClip}>
        <path d="M26 27h18v32H20z M49 27h14l10 32H49z M18 62h26v32H22z M49 62h25l-5 32H49z" />
      </clipPath>
      <clipPath id={hearthClip}><path d="M24 159h46v35H24z" /></clipPath>
    </defs>
    <g clipPath={`url(#${windowClip})`} fill="#edfaff">
      {flakes.map(({x,y,delay,speed},i) => (
        <rect key={i} className="study-snow" x={x} y={y} width={i % 5 === 0 ? 2 : 1} height="1"
          style={{animationDelay: `${delay}s`, animationDuration: `${speed}s`}} />
      ))}
      {surprise?.name === "sleigh" && <g key={surprise.id} className="study-sleigh">
        <path fill="#251b36" d="M3 49h6v3h6v-2h5v2h-3v5H3v-2h3v-2H3z M24 49h8v-3h4v-3h2v6h-2v3h-3v4h-2v-4h-4v4h-2v-5h-7v-1h6z" />
        <path fill="#e66250" d="M5 53h10v2H5z M35 48h2v2h-2z" />
        <path fill="#ffd36f" d="M7 58h11v1H7z M1 51h2v1H1z" />
      </g>}
    </g>
    <g clipPath={`url(#${hearthClip})`}>
      <g className="study-fire">
        <path fill="#ff8029" d="M27 194v-6h5v-9h3v4h3v-10h3v-6h2v-8h2v6h3v5h3v13h4v-6h3v-6h2v9h4v7h3v7z" />
        <path fill="#ffd058" d="M31 194v-4h5v-7h4v-6h3v-7h2v6h3v10h4v-5h3v3h4v7h4v3z" />
        <path fill="#fff0a3" d="M38 194v-5h4v-5h3v4h4v3h6v3z" />
      </g>
    </g>
    {surprise?.name === "star" && <g key={surprise.id} className="study-star" fill="#fff3a3">
      <path d="M111 53h4v9h9v4h-9v9h-4v-9h-9v-4h9z M101 54h2v2h-2z M123 71h2v2h-2z" />
    </g>}
    {surprise?.name === "hat" && <g key={surprise.id} className="study-hat">
      <path fill="#281629" d="M416 15h7v1h3v5h-13v-2h1v-3h2z" />
      <path fill="#e5504d" d="M416 16h6v1h2v2h-9v-2h1z" />
      <path fill="#fff4d3" d="M414 19h10v2h-10z M424 16h2v2h-2z" />
    </g>}
  </g>;
}
