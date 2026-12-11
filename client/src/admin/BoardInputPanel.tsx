import { useEffect, useState, type CSSProperties } from "react";
import { FLOORS, type Floor, type GroupId } from "../../../shared/config.ts";
import type { AdminView } from "../../../shared/types.ts";
import { FloorMap, type Marker } from "../components/FloorMap.tsx";
import { groupColor, groupName } from "../groups.ts";
import type { Act } from "./AdminApp.tsx";
import { boardProgress } from "./ControlBar.tsx";

/**
 * 黑板模式：主持人把各組代表在黑板上標的位置點進地圖。
 * 點一下地圖就直接存（揭曉前都能改），存完顯示「已存」並自動跳到下一個還沒輸入的組別。
 */
export function BoardInputPanel({ view, act }: { view: AdminView; act: Act }) {
  const entries = view.boardEntries;
  const { groups, missing } = boardProgress(view);
  const firstMissing = missing[0]?.id ?? groups[0]?.id;
  const [selected, setSelected] = useState<GroupId | undefined>(firstMissing);
  const [floor, setFloor] = useState<Floor>("1F");
  const [saved, setSaved] = useState<{ group: GroupId; text: string } | null>(null);
  const current = selected ?? firstMissing;

  // 「已存」提示幾秒後消失
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(null), 3000);
    return () => clearTimeout(t);
  }, [saved]);

  if (!current) return null;

  async function save(point: { floor: Floor; x: number; y: number } | null) {
    if (!current) return;
    if (await act("boardAnswer", { group: current, point })) {
      setSaved({ group: current, text: point ? `標在 ${point.floor}` : "放棄（0 分）" });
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
  const done = groups.length - missing.length;
  const entry = entries[current];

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
              style={{ "--g": g.color } as CSSProperties}
              onClick={() => setSelected(g.id)}
            >
              {g.name}
              {mark}
            </button>
          );
        })}
      </div>

      <p className={`board-saved ${saved ? "" : "invisible"}`} role="status">
        {saved && (
          <>
            ✓ 已存：<span style={{ color: groupColor(saved.group) }}>{groupName(saved.group)}</span> {saved.text}
          </>
        )}
      </p>
      {missing.length === 0 ? (
        <p className="board-done">{groups.length} 組都輸入了，可以按上面的「揭曉答案」（揭曉前還能修改）</p>
      ) : (
        <p className="hint">還沒輸入：{missing.map((g) => g.name).join("、")}</p>
      )}

      <div className="row spread">
        <p>
          <strong style={{ color: groupColor(current) }}>{groupName(current)}</strong> 代表：{rep}
          {entry !== undefined && <span className="hint">（目前：{entry === null ? "放棄" : entry.floor}，點地圖可修改）</span>}
        </p>
        <button className="secondary small" onClick={() => save(null)}>
          {groupName(current)} 放棄（0 分）
        </button>
      </div>
      <p className="hint">選樓層，再點黑板上標的位置；點一下就存好。</p>
      <div className="tabs floors">
        {FLOORS.map((f) => (
          <button key={f} className={floor === f ? "active" : ""} onClick={() => setFloor(f)}>
            {f}
          </button>
        ))}
      </div>
      <FloorMap floor={floor} zoomable markers={markers} onPick={(x, y) => save({ floor, x, y })} />
    </section>
  );
}
