import { isSelfHosted } from "./self-host";

/** djb2: tiny and deterministic, not cryptographic. */
export function hashSeed(seed: string): number {
  let hash = 5381;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 33) ^ seed.charCodeAt(i);
  }
  return hash >>> 0;
}

function localAvatar(seed: string): string {
  const hue = hashSeed(seed) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><linearGradient id="g" x2="1" y2="1"><stop stop-color="hsl(${hue} 70% 65%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360} 70% 45%)"/></linearGradient><rect width="1" height="1" fill="url(#g)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** A stable avatar for a seed; a self-hosted instance draws its own instead of asking dicebear. */
export function avatarUrl(seed: string | number): string {
  return isSelfHosted
    ? localAvatar(String(seed))
    : `https://api.dicebear.com/9.x/glass/svg?seed=${seed}`;
}
