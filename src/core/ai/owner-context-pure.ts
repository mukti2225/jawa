/**
 * Pure deterministic Owner & Work Context profile helpers.
 * Zero DB/AI/React dependencies so unit tests can import directly.
 */

export const OWNER_WORK_PROFILE_TAG = "__system_owner_work_profile";
export const SYSTEM_MEMORY_TAGS = [
  "__system_planner_preferences",
  OWNER_WORK_PROFILE_TAG,
] as const;

export interface OwnerWorkProfile {
  role: string;
  organization: string;
  currentFocus: string;
  skillsAndTools: string;
  workRoutine: string;
  communicationStyle: string;
  personalNotes: string;
}

export const EMPTY_OWNER_WORK_PROFILE: OwnerWorkProfile = {
  role: "",
  organization: "",
  currentFocus: "",
  skillsAndTools: "",
  workRoutine: "",
  communicationStyle: "",
  personalNotes: "",
};

const SECRET_GUARD_REGEX =
  /(api[_-]?key\s*[:=]|secret\s*[:=]|password\s*[:=]|bearer\s+[a-z0-9._-]{10,}|sk-[a-z0-9]{12,}|AIza[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,})/i;

export function containsSensitiveSecret(text: string): boolean {
  return SECRET_GUARD_REGEX.test(text);
}

export function isSystemMemoryTags(tags: readonly string[]): boolean {
  return tags.some((tag) =>
    (SYSTEM_MEMORY_TAGS as readonly string[]).includes(tag)
  );
}

function clampField(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

export function normalizeOwnerWorkProfile(
  input: Partial<OwnerWorkProfile> | null | undefined
): OwnerWorkProfile {
  return {
    role: clampField(input?.role, 160),
    organization: clampField(input?.organization, 160),
    currentFocus: clampField(input?.currentFocus, 320),
    skillsAndTools: clampField(input?.skillsAndTools, 280),
    workRoutine: clampField(input?.workRoutine, 240),
    communicationStyle: clampField(input?.communicationStyle, 240),
    personalNotes: clampField(input?.personalNotes, 400),
  };
}

export function hasOwnerWorkProfileContent(
  profile: OwnerWorkProfile
): boolean {
  return Boolean(
    profile.role ||
      profile.organization ||
      profile.currentFocus ||
      profile.skillsAndTools ||
      profile.workRoutine ||
      profile.communicationStyle ||
      profile.personalNotes
  );
}

export function serializeOwnerWorkProfile(profile: OwnerWorkProfile): string {
  return JSON.stringify(normalizeOwnerWorkProfile(profile));
}

export function parseOwnerWorkProfile(
  raw: string | null | undefined
): OwnerWorkProfile {
  if (!raw || !raw.trim()) return { ...EMPTY_OWNER_WORK_PROFILE };
  try {
    const parsed = JSON.parse(raw) as Partial<OwnerWorkProfile>;
    if (!parsed || typeof parsed !== "object") {
      return { ...EMPTY_OWNER_WORK_PROFILE };
    }
    return normalizeOwnerWorkProfile(parsed);
  } catch {
    return { ...EMPTY_OWNER_WORK_PROFILE };
  }
}

export function formatOwnerWorkProfileForPrompt(
  profile: OwnerWorkProfile,
  displayName?: string | null
): string {
  const lines: string[] = [];
  const cleanName = clampField(displayName, 80);
  if (cleanName) lines.push(`- Nama pemilik: ${cleanName}`);
  if (profile.role) lines.push(`- Peran / Pekerjaan: ${profile.role}`);
  if (profile.organization) {
    lines.push(`- Tim / Organisasi / Klien: ${profile.organization}`);
  }
  if (profile.currentFocus) {
    lines.push(`- Fokus & prioritas kerja saat ini: ${profile.currentFocus}`);
  }
  if (profile.skillsAndTools) {
    lines.push(`- Keahlian, bidang, & alat kerja: ${profile.skillsAndTools}`);
  }
  if (profile.workRoutine) {
    lines.push(`- Ritme & jam kerja: ${profile.workRoutine}`);
  }
  if (profile.communicationStyle) {
    lines.push(
      `- Gaya jawaban AI yang diinginkan: ${profile.communicationStyle}`
    );
  }
  if (profile.personalNotes) {
    lines.push(`- Catatan konteks tambahan: ${profile.personalNotes}`);
  }
  return lines.join("\n");
}

export type CoreContextMemoryGroup =
  | "profile_work"
  | "preference"
  | "decision"
  | null;

export function classifyCoreContextMemoryType(
  memoryType: string
): CoreContextMemoryGroup {
  switch (memoryType) {
    case "personal_profile":
    case "work_context":
    case "routine":
    case "routines":
      return "profile_work";
    case "preference":
    case "preferences":
      return "preference";
    case "decision":
    case "decisions":
      return "decision";
    default:
      return null;
  }
}
