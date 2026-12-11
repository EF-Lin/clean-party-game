import { useState } from "react";
import type { GroupId } from "../../../shared/config.ts";
import type { AdminView } from "../../../shared/types.ts";
import { groupColor, groupName } from "../groups.ts";
import type { Act } from "./AdminApp.tsx";
import { Modal } from "./ConfirmDialog.tsx";

/** 各組：加入人數、本題作答、總分、手動加減分 */
export function GroupsPanel({ view, act }: { view: AdminView; act: Act }) {
  const [adjusting, setAdjusting] = useState<GroupId | null>(null);
  const total = (g: GroupId) => view.standings.find((s) => s.group === g)?.total ?? 0;

  return (
    <section className="panel">
      <h3>各組</h3>
      <table>
        <thead>
          <tr>
            <th>組別</th>
            <th>加入</th>
            <th>作答</th>
            <th>總分</th>
            <th>手動</th>
          </tr>
        </thead>
        <tbody>
          {view.groups.map((g) => {
            const adj = view.adjustments[g.group] ?? 0;
            return (
              <tr key={g.group}>
                <td style={{ color: groupColor(g.group) }}>{groupName(g.group)}</td>
                <td>
                  {g.joined}/{g.total}
                </td>
                <td>{g.answered}</td>
                <td>{total(g.group).toLocaleString()}</td>
                <td>
                  <button
                    className="secondary small"
                    aria-label={`${groupName(g.group)} 加減分`}
                    onClick={() => setAdjusting(g.group)}
                  >
                    ±{adj !== 0 && `（${adj > 0 ? "+" : ""}${adj.toLocaleString()}）`}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {adjusting && (
        <ScoreAdjust
          group={adjusting}
          current={total(adjusting)}
          adjusted={view.adjustments[adjusting] ?? 0}
          act={act}
          onClose={() => setAdjusting(null)}
        />
      )}
    </section>
  );
}

const QUICK = [100, 500, 1000];

/** 加減分面板：快速按鈕或自訂數字，送出前看得到「現在幾分 → 變幾分」 */
function ScoreAdjust({
  group,
  current,
  adjusted,
  act,
  onClose,
}: {
  group: GroupId;
  current: number;
  adjusted: number;
  act: Act;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const delta = Number(text.trim());
  const valid = text.trim() !== "" && Number.isInteger(delta) && delta !== 0 && Math.abs(delta) <= 1_000_000;
  const sign = (n: number) => `${n > 0 ? "+" : ""}${n.toLocaleString()}`;

  async function submit() {
    if (!valid || saving) return;
    setSaving(true);
    const ok = await act("adjust", { group, delta });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <Modal onCancel={onClose} labelledBy="adjust-title">
      <h3 id="adjust-title">
        <span style={{ color: groupColor(group) }}>{groupName(group)}</span> 加減分
      </h3>
      <p className="hint">
        目前總分 {current.toLocaleString()}
        {adjusted !== 0 && `（其中手動調整 ${sign(adjusted)}）`}
      </p>

      <div className="adjust-quick">
        {QUICK.map((n) => (
          <button key={n} className="secondary" onClick={() => setText(String(n))}>
            +{n}
          </button>
        ))}
        {QUICK.map((n) => (
          <button key={-n} className="secondary" onClick={() => setText(String(-n))}>
            −{n}
          </button>
        ))}
      </div>

      <form
        className="row start"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="check">
          自訂
          <input
            inputMode="numeric"
            className="adjust-input"
            placeholder="例如 -500"
            value={text}
            onChange={(e) => setText(e.target.value.replace(/[^\d-]/g, ""))}
          />
          分
        </label>
      </form>

      <p className="adjust-preview" aria-live="polite">
        {valid ? (
          <>
            {current.toLocaleString()} → <strong>{(current + delta).toLocaleString()}</strong>（{sign(delta)}）
          </>
        ) : (
          "選一個數字，或輸入要加減的分數（扣分用負數）"
        )}
      </p>

      <div className="modal-actions">
        <button className="secondary" onClick={onClose}>
          取消
        </button>
        <button disabled={!valid || saving} onClick={submit}>
          {saving ? "送出中…" : valid ? `確定 ${sign(delta)}` : "確定"}
        </button>
      </div>
    </Modal>
  );
}
