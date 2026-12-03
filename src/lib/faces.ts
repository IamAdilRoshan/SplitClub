/**
 * A person's pictures, for others to see: the avatar they made (a short look code, drawn
 * through `avatarSrc`'s own list of choices) and the photo they chose to share. Whatever
 * someone else's document says, only an inline image is ever shown, never a web address.
 */
import { useEffect, useState } from "react";
import { deleteDoc, doc, getDoc, setDoc } from "firebase/firestore";
import { firebase } from "./firebase";

export type Face = { look?: string; photo?: string };

const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function readFace(data: Record<string, unknown> | undefined): Face {
  const look = data?.["look"];
  const photo = data?.["photo"];
  return {
    ...(typeof look === "string" && look && { look }),
    ...(typeof photo === "string" && photo.length <= 100_000 && PHOTO.test(photo) && { photo }),
  };
}

// shortcut: one read per person per app start, so a friend's new picture shows on the next
// load; switch to a live listener if that ever feels stale.
const cache = new Map<string, Promise<Face>>();
/** Pictures on screen, to redraw when I change my own. */
const redraw = new Set<() => void>();

const ref = (uid: string) => doc(firebase().db, "avatars", uid);

function load(uid: string): Promise<Face> {
  let p = cache.get(uid);
  if (!p) {
    p = getDoc(ref(uid)).then(
      (s) => readFace(s.data()),
      () => {
        cache.delete(uid); // offline or signed out: ask again next time
        return {};
      },
    );
    cache.set(uid, p);
  }
  return p;
}

/** Change what I share. A key set to null is taken down; keys left out stay as they are. */
export async function publishFace(
  uid: string,
  change: { look?: string | null; photo?: string | null },
): Promise<void> {
  const now = readFace((await getDoc(ref(uid))).data());
  const merged = { ...now, ...change };
  const next: Face = {
    ...(merged.look && { look: merged.look }),
    ...(merged.photo && { photo: merged.photo }),
  };
  await (next.look || next.photo ? setDoc(ref(uid), next) : deleteDoc(ref(uid)));
  cache.set(uid, Promise.resolve(next));
  redraw.forEach((f) => f());
}

/** Someone's shared pictures; undefined while loading. People added by name have none. */
export function useSharedFace(uid: string | undefined): Face | undefined {
  const [found, setFound] = useState<{ uid: string; face: Face }>();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const again = () => setVersion((v) => v + 1);
    redraw.add(again);
    return () => void redraw.delete(again);
  }, []);
  useEffect(() => {
    if (!uid || /^(n_|offline_)/.test(uid)) return;
    let live = true;
    void load(uid).then((face) => live && setFound({ uid, face }));
    return () => {
      live = false;
    };
  }, [uid, version]);
  return found && found.uid === uid ? found.face : undefined;
}
