import { useEffect, useRef, useState, type CSSProperties } from "react";
import { MAP_ASPECT, MAP_URL, type Floor } from "../../../shared/config.ts";

export interface Marker {
  x: number;
  y: number;
  color: string;
  /** pin：圖釘（玩家自己的）；dot：小圓點（其他人的）；star：正解 */
  kind?: "pin" | "dot" | "star";
  /** 選用：額外的 class（投影揭曉用來做依組出現的動畫、放大標記）。不給就跟原本一樣 */
  className?: string;
  /** 選用：標記旁的文字（投影揭曉用來標分數）。不給就跟原本一樣 */
  label?: string;
}

/** 從某點連到另一點的線（座標 0–1） */
export interface MapLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** 選用：線的顏色與額外 class（投影揭曉每組一條） */
  color?: string;
  className?: string;
}

interface Props {
  floor: Floor;
  markers?: Marker[];
  /** 從猜測連到正解的線 */
  line?: MapLine | null;
  /** 選用：多條線（投影揭曉用）。不給就跟原本一樣 */
  lines?: MapLine[];
  /** 點一下地圖（不是拖曳）時觸發，座標 0–1 */
  onPick?: (x: number, y: number) => void;
  /** 允許縮放拖曳（手機作答用） */
  zoomable?: boolean;
}

const MAX_ZOOM = 5;
/** 手指移動超過這個距離（px）就算拖曳，不算點擊 */
const TAP_SLOP = 8;

/**
 * 樓層平面圖。座標一律用 0–1 的相對座標。
 * 手機上：單指拖曳、雙指縮放、點一下放圖釘；電腦上：滾輪縮放。
 */
export function FloorMap({ floor, markers = [], line, lines, onPick, zoomable = false }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ z: 1, tx: 0, ty: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ moved: false, multi: false, startX: 0, startY: 0 });

  // 換樓層時回到原始大小
  useEffect(() => setView({ z: 1, tx: 0, ty: 0 }), [floor]);

  /** 限制縮放與平移範圍，地圖不能被拖出畫面 */
  function clamp(z: number, tx: number, ty: number) {
    const el = viewportRef.current;
    if (!el) return { z, tx, ty };
    const w = el.clientWidth;
    const h = el.clientHeight;
    z = Math.min(MAX_ZOOM, Math.max(1, z));
    tx = Math.min(0, Math.max(w - w * z, tx));
    ty = Math.min(0, Math.max(h - h * z, ty));
    return { z, tx, ty };
  }

  /** 以畫面上的某一點為中心縮放 */
  function zoomAt(clientX: number, clientY: number, factor: number) {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const { z, tx, ty } = viewRef.current;
    const nz = Math.min(MAX_ZOOM, Math.max(1, z * factor));
    const k = nz / z;
    setView(clamp(nz, px - (px - tx) * k, py - (py - ty) * k));
  }

  function onPointerDown(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) {
      gesture.current = { moved: false, multi: false, startX: e.clientX, startY: e.clientY };
    } else {
      gesture.current.multi = true;
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const g = gesture.current;
    if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > TAP_SLOP) g.moved = true;

    if (zoomable && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.entries()].map(([id, p]) =>
        id === e.pointerId ? { x: e.clientX, y: e.clientY } : p,
      );
      const [pa, pb] = [...pointers.current.values()];
      const before = Math.hypot(pa.x - pb.x, pa.y - pb.y);
      const after = Math.hypot(a.x - b.x, a.y - b.y);
      if (before > 0) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, after / before);
    } else if (zoomable && pointers.current.size === 1 && g.moved) {
      const { z, tx, ty } = viewRef.current;
      setView(clamp(z, tx + e.clientX - prev.x, ty + e.clientY - prev.y));
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  function onPointerUp(e: React.PointerEvent) {
    const wasSingle = pointers.current.size === 1;
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (!onPick || !wasSingle || g.moved || g.multi) return;
    const rect = contentRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) onPick(x, y);
  }

  function onWheel(e: React.WheelEvent) {
    if (!zoomable) return;
    zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.2 : 1 / 1.2);
  }

  const contentStyle = {
    transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.z})`,
    "--z": view.z,
  } as CSSProperties;

  return (
    <div
      ref={viewportRef}
      className="floor-map"
      style={{ aspectRatio: `${1} / ${MAP_ASPECT}` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
      onWheel={onWheel}
    >
      <div ref={contentRef} className="floor-map-content" style={contentStyle}>
        <img src={MAP_URL[floor]} alt={`${floor} 平面圖`} draggable={false} />
        {(line || lines?.length) && (
          <svg aria-hidden="true" className="floor-map-line" viewBox="0 0 100 100" preserveAspectRatio="none">
            {[...(line ? [line] : []), ...(lines ?? [])].map((l, i) => (
              <line
                key={i}
                x1={l.x1 * 100}
                y1={l.y1 * 100}
                x2={l.x2 * 100}
                y2={l.y2 * 100}
                className={l.className}
                style={l.color ? { stroke: l.color } : undefined}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
        )}
        {markers.map((m, i) => (
          <span
            key={i}
            className={`marker marker-${m.kind ?? "dot"}${m.className ? ` ${m.className}` : ""}`}
            style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, "--c": m.color } as CSSProperties}
            data-label={m.label}
          />
        ))}
      </div>
    </div>
  );
}
