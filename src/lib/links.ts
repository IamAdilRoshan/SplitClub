/** The bill code in a SplitClub bill link; null for anything else. */
export function billCodeFrom(url: string, site: string): string | null {
  try {
    const u = new URL(url);
    if (u.origin !== site) return null;
    return /^\/bill\/([a-z0-9]{6})\/?$/i.exec(u.pathname)?.[1]?.toUpperCase() ?? null;
  } catch {
    return null;
  }
}
