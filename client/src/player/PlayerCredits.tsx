import { CreditRoll } from "../screen/FinalCredits.tsx";
import { StarNote } from "../screen/StarNote.tsx";
import P from "../content/player.json";

/**
 * 片尾的製作名單、專案 QR code：手機跟著投影切到同一段。
 * 製作名單在手機上不捲動，直接列出來讓大家自己滑；QR code 底下多一個可以直接點開的連結。
 */
export function PlayerRoll() {
  return (
    <main className="player-credits player-roll" aria-label={P.credits.roll}>
      <CreditRoll />
    </main>
  );
}

export function PlayerStar() {
  return (
    <main className="player-credits player-star">
      <StarNote linkText={P.credits.starLink} />
    </main>
  );
}
