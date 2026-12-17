/**
 * 管理畫面：酒精知識王本題的面板（抽組、推派代表、判對錯）與抽組設定。
 */
import { GROUPS, QUIZ, type GroupId } from "../../../shared/config.ts";
import type { AdminView } from "../../../shared/types.ts";
import { useConfirm } from "./ConfirmDialog.tsx";
import { MathText } from "../components/MathText.tsx";
import type { Act } from "./AdminApp.tsx";

/** 知識王的判定按鈕：答對、各種部分給分（比例）、答錯 */
const JUDGE_OPTIONS: [number, string][] = [
  [1, "答對"],
  ...QUIZ.partialCredits.map((c): [number, string] => [c, `${Math.round(c * 100)}%`]),
  [0, "答錯"],
];

// ───────── 酒精知識王：本題（抽人、判對錯） ─────────

/**
 * 推派代表：現場人員通報後，主持人從該組名單（未剔除的人，不需要用手機加入）選一位。
 * 沒選的組，輪到時照舊抽籤。名單沒有的人先用「新增玩家」加進來。
 */
function NomineeSelect({ view, act, group }: { view: AdminView; act: Act; group: GroupId }) {
  const members = view.players
    .filter((p) => p.group === group && !p.kicked)
    .sort((a, b) => Number(b.bound) - Number(a.bound) || a.name.localeCompare(b.name, "zh-Hant"));
  const name = GROUPS.find((g) => g.id === group)?.name ?? group;
  return (
    <select
      aria-label={`${name} 推派的代表`}
      value={view.quizNominees[group] ?? ""}
      onChange={(e) => act("quizNominate", { group, player: e.target.value || null })}
    >
      <option value="">抽籤（沒有推派）</option>
      {members.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
          {p.bound ? "" : "（沒用手機）"}
        </option>
      ))}
    </select>
  );
}

export function QuizPanel({ view, act }: { view: AdminView; act: Act }) {
  const confirm = useConfirm();
  const q = view.quizQuestion;
  const groups = view.quiz?.groups ?? [];
  const canJudge = ["locked", "reveal", "leaderboard"].includes(view.phase);
  return (
    <section className="panel">
      <h3>本題（只有你看得到答案）</h3>
      {q && (
        <div className="row start">
          {q.image && <img className="thumb" src={`/images/${encodeURIComponent(q.image)}`} alt="" />}
          <div>
            <p>
              <MathText text={q.text} />
            </p>
            <p>
              答案：<strong><MathText text={q.answer} /></strong>
            </p>
            {q.explanation && (
              <p className="hint">
                <MathText text={q.explanation} />
              </p>
            )}
          </div>
        </div>
      )}

      {groups.length > 0 && (
        <table>
          <tbody>
            {groups.map((gid) => {
              const g = GROUPS.find((x) => x.id === gid)!;
              const d = view.draws.find((x) => x.group === gid);
              const j = view.quizJudge[gid];
              return (
                <tr key={gid}>
                  <td style={{ color: g.color }}>{g.name}</td>
                  <td>
                    {d ? (
                      <>
                        {d.winnerName ?? "（沒有組員）"}
                        {d.nominated && <span className="tag">推派</span>}
                      </>
                    ) : view.phase === "draw" ? (
                      <NomineeSelect view={view} act={act} group={gid} />
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {canJudge && d?.winnerId && (
                      <div className="row start" role="group" aria-label={`${g.name} 的判定`}>
                        {JUDGE_OPTIONS.map(([credit, label]) => (
                          <button
                            key={credit}
                            className={j === credit ? "small" : "secondary small"}
                            aria-pressed={j === credit}
                            title={`+${Math.round(QUIZ.correctScore * credit).toLocaleString()} 分`}
                            onClick={() => act("quizJudge", { group: gid, credit: j === credit ? null : credit })}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                    {view.phase === "draw" && d && d.candidates.length > 0 && (
                      <button
                        className="secondary small"
                        onClick={async () => {
                          const ok = await confirm({
                            title: `重抽 ${g.name}？`,
                            body: <p>{d.winnerName} 不在現場時使用。投影重新播放抽籤動畫，盡量不抽到同一人。</p>,
                            ok: "重抽",
                          });
                          if (ok) act("redraw", { group: gid });
                        }}
                      >
                        重抽
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {canJudge && (
        <p className="hint">
          答對 +{QUIZ.correctScore.toLocaleString()} 分；部分給分依比例
          （{QUIZ.partialCredits.map((c) => `${Math.round(c * 100)}% = ${Math.round(QUIZ.correctScore * c).toLocaleString()}`).join("、")}）；再按一次可以取消判定。
        </p>
      )}

      <div className="row start">
        {view.phase === "draw" && groups.length > 0 && (
          <button
            className="secondary"
            onClick={async () => {
              const ok = await confirm({
                title: "重新抽組？",
                body: <p>已抽出的組和代表都會清掉，依目前的抽組設定重新抽。</p>,
                ok: "重新抽組",
              });
              if (ok) act("quizRepick");
            }}
          >
            重新抽組
          </button>
        )}
        <button
          className="secondary"
          onClick={async () => {
            const ok = await confirm({
              title: `跳過知識王第 ${view.qIndex + 1} 題？`,
              body: <p>這題作廢、不計分，直接進入下一題。之後可以在「已出過的題目」恢復分數。</p>,
              ok: "跳過本題",
              danger: true,
            });
            if (ok) act("skip");
          }}
        >
          跳過本題（不計分）
        </button>
      </div>
    </section>
  );
}

/** 知識王抽組設定：從哪些組抽、每題抽幾組（下一次抽組時生效） */
export function QuizPickPanel({ view, act }: { view: AdminView; act: Act }) {
  const { groups, count } = view.quizPick;
  const set = (patch: Partial<typeof view.quizPick>) => act("setQuizPick", { pick: { groups, count, ...patch } });
  return (
    <section className="panel">
      <h3>知識王抽組設定</h3>
      <p className="hint">勾選可以被抽的組；只勾兩組 = 指定這兩組上台。上台次數少的組優先被抽。</p>
      <div className="row start">
        {GROUPS.map((g) => (
          <label key={g.id} className="check">
            <input
              type="checkbox"
              checked={groups.includes(g.id)}
              onChange={(e) =>
                set({ groups: e.target.checked ? [...groups, g.id] : groups.filter((x) => x !== g.id) })
              }
            />
            <span style={{ color: g.color }}>{g.name}</span>
            <span className="hint">（上台 {view.quizAppearances[g.id] ?? 0} 次）</span>
          </label>
        ))}
      </div>
      <label className="check">
        每題抽
        <input
          type="number"
          min={1}
          max={GROUPS.length}
          className="narrow"
          value={count}
          onChange={(e) => e.target.value !== "" && set({ count: Number(e.target.value) })}
        />
        組
      </label>
    </section>
  );
}
