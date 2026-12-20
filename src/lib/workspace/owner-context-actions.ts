"use server";

import { revalidatePath } from "next/cache";
import { and, arrayContains, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { memories } from "@/db/schema";
import { requireOwnerForAction } from "@/lib/auth/owner";
import { invalidateOwnerContextCache } from "@/core/ai/context-engine";
import {
  containsSensitiveSecret,
  normalizeOwnerWorkProfile,
  OWNER_WORK_PROFILE_TAG,
  serializeOwnerWorkProfile,
  type OwnerWorkProfile,
} from "@/core/ai/owner-context-pure";

const ownerWorkProfileSchema = z.object({
  role: z.string().max(160).optional().default(""),
  organization: z.string().max(160).optional().default(""),
  currentFocus: z.string().max(320).optional().default(""),
  skillsAndTools: z.string().max(280).optional().default(""),
  workRoutine: z.string().max(240).optional().default(""),
  communicationStyle: z.string().max(240).optional().default(""),
  personalNotes: z.string().max(400).optional().default(""),
});

export type SaveOwnerWorkProfileResult =
  | { ok: true; data: OwnerWorkProfile }
  | { ok: false; error: string };

export async function saveOwnerWorkProfileAction(
  input: Partial<OwnerWorkProfile>
): Promise<SaveOwnerWorkProfileResult> {
  const owner = await requireOwnerForAction();
  const parsed = ownerWorkProfileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Input konteks terlalu panjang atau tidak valid.",
    };
  }

  const normalized = normalizeOwnerWorkProfile(parsed.data);
  const combinedText = Object.values(normalized).join("\n");
  if (containsSensitiveSecret(combinedText)) {
    return {
      ok: false,
      error:
        "Jangan simpan password, token, atau API key di konteks kerja karena bagian ini dikirim ke AI.",
    };
  }

  const serialized = serializeOwnerWorkProfile(normalized);
  const now = new Date();

  const existing = await db
    .select({ id: memories.id })
    .from(memories)
    .where(
      and(
        eq(memories.ownerId, owner.userId),
        arrayContains(memories.tags, [OWNER_WORK_PROFILE_TAG]),
        isNull(memories.supersededBy)
      )
    )
    .limit(1);

  if (existing[0]) {
    await db
      .update(memories)
      .set({
        content: serialized,
        memoryType: "work_context",
        verificationStatus: "confirmed",
        isSensitive: false,
        aiProcessingAllowed: true,
        updatedAt: now,
      })
      .where(
        and(eq(memories.id, existing[0].id), eq(memories.ownerId, owner.userId))
      );
  } else {
    await db.insert(memories).values({
      ownerId: owner.userId,
      title: "Profil & Konteks Pekerjaan Pemilik",
      content: serialized,
      tags: [OWNER_WORK_PROFILE_TAG],
      source: "owner_profile",
      isSensitive: false,
      memoryType: "work_context",
      provenance: "owner_explicit",
      verificationStatus: "confirmed",
      accessScope: "agents_allowed",
      aiProcessingAllowed: true,
      retentionPolicy: "permanent",
      updatedAt: now,
    });
  }

  invalidateOwnerContextCache(owner.userId);
  revalidatePath("/memory");
  revalidatePath("/assistant");
  revalidatePath("/settings");
  revalidatePath("/");

  return { ok: true, data: normalized };
}
