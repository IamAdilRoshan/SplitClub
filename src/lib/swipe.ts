/** Where a finger has been in the last tenth of a second, to tell a flick from a slow drag. */
export function tracker() {
  let seen: { at: number; time: number }[] = [];
  const recent = (now: number) => seen.filter((s) => now - s.time <= 100);
  return {
    add(at: number, time: number) {
      seen = [...recent(time), { at, time }];
    },
    /** px per ms. 0 if the finger stopped before letting go. */
    velocity(now: number) {
      const s = recent(now);
      const first = s[0];
      const last = s.at(-1);
      return first && last && last.time > first.time
        ? (last.at - first.at) / (last.time - first.time)
        : 0;
    },
  };
}

/** Does letting go here finish the swipe? A flick does; so does going far, unless turning back. */
export const finishes = (distance: number, velocity: number, commit: number) =>
  (velocity > 0.4 && distance > 16) || (distance > commit && velocity > -0.2);
