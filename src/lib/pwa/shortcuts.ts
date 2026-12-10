export type CaptureShortcutKind = "note" | "task" | "idea";

/**
 * Parses ?capture=task|note|idea safely for PWA shortcuts.
 * Never triggers a mutation; only returns the initial dialog kind.
 */
export function parseCaptureShortcut(
  rawParam: string | null | undefined
): CaptureShortcutKind | null {
  if (!rawParam) return null;
  const normalized = rawParam.trim().toLowerCase();
  if (normalized === "task" || normalized === "note" || normalized === "idea") {
    return normalized;
  }
  return null;
}

export const STATIC_CACHE_ALLOWLIST_PREFIXES = [
  "/_next/static/",
  "/icons/",
] as const;

export function isApprovedStaticCachePath(pathname: string): boolean {
  if (pathname.startsWith("/api/") || pathname.startsWith("/auth/")) {
    return false;
  }
  if (pathname === "/offline.html") return true;
  return STATIC_CACHE_ALLOWLIST_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );
}
