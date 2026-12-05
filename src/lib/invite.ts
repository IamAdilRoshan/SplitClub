import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { PUBLIC_URL } from "./firebase";

/** Hand a friend the link to SplitClub: the phone's share sheet, or WhatsApp where there is none. */
export async function inviteFriends(
  say = "Split bills with me on SplitClub:",
  path = "",
): Promise<void> {
  const text = `${say} ${PUBLIC_URL}${path}`;
  try {
    if (Capacitor.isNativePlatform()) await Share.share({ text });
    else if (navigator.share) await navigator.share({ text });
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noreferrer");
  } catch {
    /* they closed the share sheet */
  }
}
