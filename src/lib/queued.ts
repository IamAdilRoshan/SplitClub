/**
 * A plain Firestore write is stored on the phone at once, but its promise only settles when the
 * server answers, which offline is never. Wait a moment for a quick yes or no, then carry on:
 * the write is sent when the connection returns, even after a restart. Not for transactions.
 */
export function queued(
  write: Promise<unknown>,
  onLateError: (e: unknown) => void,
  wait = 2000,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let moved = false;
    const timer = setTimeout(() => {
      moved = true;
      resolve();
    }, wait);
    write.then(
      () => {
        clearTimeout(timer);
        resolve();
      },
      (e: unknown) => {
        clearTimeout(timer);
        if (moved) onLateError(e);
        else reject(e);
      },
    );
  });
}
