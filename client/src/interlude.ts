import type { CommonView } from "../../shared/types.ts";

/**
 * 插播時畫面要顯示的樣子：把狀態改成插播的那一段（大廳、中場、片尾某一段），
 * 投影和手機就照原本畫那一段的方式畫，音樂、老胡、轉場也跟著換。
 * 底下真正的進度不變，主持人按「返回遊戲」後回到原本那一步。
 * 中場之後的地質探勘大廳也在這裡換成大廳畫面（伺服器上仍是 break 階段）。
 */
export function withInterlude<V extends CommonView>(view: V): V {
  switch (view.interlude) {
    case null:
      return view.exploreLobby ? { ...view, phase: "lobby" } : view;
    case "lobby":
    case "break":
      return { ...view, phase: view.interlude, qIndex: -1, draws: [], reveal: null, quiz: null, deadline: null };
    default:
      // 片尾的某一段：名次全部揭曉
      return {
        ...view,
        phase: "final",
        finalScene: view.interlude,
        finalRevealed: view.standings.length,
        draws: [],
        reveal: null,
        quiz: null,
        deadline: null,
      };
  }
}
