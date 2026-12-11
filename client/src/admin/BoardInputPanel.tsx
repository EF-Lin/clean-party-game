import { useState } from "react";
import { FLOORS, GROUPS, type Floor, type GroupId } from "../../../shared/config.ts";
import type { AdminView } from "../../../shared/types.ts";
import { FloorMap, type Marker } from "../components/FloorMap.tsx";
import { groupColor, groupName } from "../groups.ts";
import type { Act } from "./AdminApp.tsx";

/**
 * 黑板模式：主持人把各組代表在黑板上標的位置點進地圖。
 * 點一下地圖就直接存（揭曉前都能改），存完自動跳到下一個還沒輸入的組別。
 */
export function BoardInputPanel({ view, act }: { view: AdminView; act: Act }) {
  const entries = view.boardEntries;
  // 有代表的組別才需要輸入
  const groups = GROUPS.filter((g) => view.draws.some((d) => d.group === g.id && d.winnerId));
  const firstMissing = groups.find((g) => !(g.id in entries))?.id ?? groups[0]?.id;
  const [selected, setSelected] = useState<GroupId | undefined>(firstMissing);
  const [floor, setFloor] = useState<Floor>("1F");
  const current = selected ?? firstMissing;

  if (!current) return null;

  async function save(point: { floor: Floor; x: number; y: number } | null) {
    if (!current) return;
    if (await act("boardAnswer", { group: current, point })) {
      // 跳到下一個還沒輸入的組別
      const next = groups.find((g) => g.id !== current && !(g.id in entries));
      if (next) setSelected(next.id);
    }
  }

  const markers: Marker[] = groups.flatMap((g) => {
    const p = entries[g.id];
    return p && p.floor === floor
      ? [{ x: p.x, y: p.y, color: g.color, kind: g.id === current ? ("pin" as const) : ("dot" as const) }]
      : [];
  });

  const rep = view.draws.find((d) => d.group === current)?.winnerName;
  const done = groups.filter((g) => g.id in entries).length;

  return (
    <section className="panel board-input">
      <h3>
        輸入黑板答案（{done}/{groups.length}）
      </h3>
      <div className="tabs">
        {groups.map((g) => {
          const e = entries[g.id];
          const mark = e === undefined ? "" : e === null ? " 放棄" : ` ${e.floor}`;
          return (
            <button
              key={g.id}
              className={current === g.id ? "active" : ""}
              style={{ "--g": g.color } as React.CSSProperties}
              onClick={() => setSelected(g.id)}
            >
              {g.name}
              {mark}
            </button>
          );
        })}
      </div>
      <p>
        <strong style={{ color: groupColor(current) }}>{groupName(current)}</strong> 代表：{rep}
        {" — "}選樓層，再點黑板上標的位置
      </p>
      <div className="tabs floors">
        {FLOORS.map((f) => (
          <button key={f} className={floor === f ? "active" : ""} onClick={() => setFloor(f)}>
            {f}
          </button>
        ))}
      </div>
      <FloorMap floor={floor} zoomable markers={markers} onPick={(x, y) => save({ floor, x, y })} />
      <button className="secondary" onClick={() => save(null)}>
        {groupName(current)} 放棄（0 分）
      </button>
    </section>
  );
}
