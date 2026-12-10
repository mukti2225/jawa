export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export const PROJECT_STATUSES = ["Active", "Monitoring", "Paused"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const MEMORY_SOURCES = [
  "Quick Capture",
  "Meeting Note",
  "Project Context",
  "Manual",
] as const;
export type MemorySource = (typeof MEMORY_SOURCES)[number];

export const THEME_PREFERENCES = ["dark", "light"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export function normalizeRequiredText(
  value: unknown,
  field: string,
  maxLength = 200
): string {
  if (typeof value !== "string") {
    throw new Error(`${field} must be text.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${field} is required.`);
  }
  if (trimmed.length > maxLength) {
    throw new Error(`${field} must be ${maxLength} characters or fewer.`);
  }
  return trimmed;
}

export function normalizeOptionalText(
  value: unknown,
  field: string,
  maxLength = 2000
): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") {
    throw new Error(`${field} must be text.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new Error(`${field} must be ${maxLength} characters or fewer.`);
  }
  return trimmed;
}

export function parseTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(
        raw
          .filter((item): item is string => typeof item === "string")
          .map((tag) => tag.trim().toLowerCase().replace(/^#/, ""))
          .filter((tag) => tag.length > 0 && tag.length <= 32)
      )
    ).slice(0, 10);
  }
  if (typeof raw === "string") {
    return Array.from(
      new Set(
        raw
          .split(",")
          .map((tag) => tag.trim().toLowerCase().replace(/^#/, ""))
          .filter((tag) => tag.length > 0 && tag.length <= 32)
      )
    ).slice(0, 10);
  }
  return [];
}

export function parseOptionalDate(raw: unknown): Date | null {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string") {
    throw new Error("Invalid due date format.");
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Invalid due date.");
  }
  return parsed;
}

export function isValidUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value
    )
  );
}
