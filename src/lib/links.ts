/** The bill code in a SplitClub bill link; null for anything else. */
export function billCodeFrom(url: string, ...sites: string[]): string | null {
  try {
    const u = new URL(url);
    if (!sites.includes(u.origin)) return null;
    return /^\/bill\/([a-z0-9]{6})\/?$/i.exec(u.pathname)?.[1]?.toUpperCase() ?? null;
  } catch {
    return null;
  }
}

/** The trip code in a SplitClub trip link; null for anything else. */
export function tripCodeFrom(url: string, ...sites: string[]): string | null {
  try {
    const u = new URL(url);
    if (!sites.includes(u.origin)) return null;
    return /^[/]trips[/]([a-z0-9]{6})[/]?$/i.exec(u.pathname)?.[1]?.toUpperCase() ?? null;
  } catch {
    return null;
  }
}
