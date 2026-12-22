const BASE = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

export function asset(path: string): string {
  if (/^(https?:|data:|blob:)/.test(path)) return path;
  if (path.startsWith(BASE)) return path;
  return `${BASE}${path.replace(/^\/+/, '')}`;
}

export function cssAsset(path: string): string {
  return `url("${asset(path)}")`;
}
