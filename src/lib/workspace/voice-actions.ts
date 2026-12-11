"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { briefings, profiles, tasks } from "@/db/schema";
import { requireOwnerForAction } from "@/lib/auth/owner";
import {
  getConversationMessages,
  getOrCreateActiveConversation,
} from "@/core/ai/conversation-engine";
import { routeAssistantCommand } from "@/core/ai/router";
import { normalizeVoiceSettings } from "@/core/voice/pure";
import type { VoiceSettingsConfig } from "@/core/voice/types";
import { retrieveHybridKnowledge } from "@/core/knowledge/retrieval";

export async function updateVoiceSettingsAction(
  input: Partial<VoiceSettingsConfig>
): Promise<
  | { ok: true; settings: VoiceSettingsConfig }
  | { ok: false; error: string }
> {
  try {
    const owner = await requireOwnerForAction();
    const normalized = normalizeVoiceSettings(input);

    await db
      .update(profiles)
      .set({
        voiceSettings: normalized,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, owner.userId));

    revalidatePath("/settings");
    revalidatePath("/assistant");
    return { ok: true, settings: normalized };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal menyimpan pengaturan suara.",
    };
  }
}

/**
 * Deterministic server handler for Voice Briefing & Voice Memory Search
 * without consuming Gemini API quota when existing data is already available.
 */
export async function fetchVoiceBriefingSummaryAction(
  briefingType: "morning" | "agenda" | "daily_recap" | "weekly_review"
): Promise<
  | { ok: true; speechText: string; displayText: string; source: string }
  | { ok: false; error: string }
> {
  try {
    const owner = await requireOwnerForAction();

    if (briefingType === "agenda") {
      const openTasks = await db
        .select({
          title: tasks.title,
          isPriority: tasks.isPriority,
          dueAt: tasks.dueAt,
        })
        .from(tasks)
        .where(and(eq(tasks.ownerId, owner.userId), eq(tasks.completed, false)))
        .orderBy(desc(tasks.isPriority))
        .limit(5);

      if (openTasks.length === 0) {
        const msg = "Saat ini kamu belum memiliki tugas aktif yang menunggu.";
        return { ok: true, speechText: msg, displayText: msg, source: "Tugas aktif" };
      }

      const listText = openTasks
        .map((t, idx) => `${idx + 1}. ${t.title}${t.isPriority ? " (prioritas)" : ""}`)
        .join("\n");
      const speechText = `Kamu memiliki ${openTasks.length} tugas aktif. Prioritas terdekat: ${openTasks.map((t) => t.title).join(", ")}.`;
      return {
        ok: true,
        speechText,
        displayText: `Agenda tugas aktif saat ini:\n${listText}`,
        source: "Database tugas (0 panggilan AI)",
      };
    }

    const mappedType =
      briefingType === "morning"
        ? "morning_briefing"
        : briefingType === "daily_recap"
          ? "daily_recap"
          : "weekly_review";

    const [latest] = await db
      .select({
        headline: briefings.headline,
        deterministicSummary: briefings.deterministicSummary,
        aiSummary: briefings.aiSummary,
      })
      .from(briefings)
      .where(
        and(
          eq(briefings.ownerId, owner.userId),
          eq(briefings.briefingType, mappedType)
        )
      )
      .orderBy(desc(briefings.generatedAt))
      .limit(1);

    if (!latest) {
      const msg =
        "Belum ada ringkasan tersimpan untuk jenis ini. Kamu dapat membuatnya di halaman Ringkasan tanpa memicu suara otomatis.";
      return { ok: true, speechText: msg, displayText: msg, source: "Ringkasan" };
    }

    const body = latest.aiSummary || latest.deterministicSummary;
    return {
      ok: true,
      speechText: `${latest.headline}. ${body}`,
      displayText: `**${latest.headline}**\n\n${body}`,
      source: "Ringkasan tersimpan (0 panggilan AI)",
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal mengambil ringkasan suara.",
    };
  }
}

export async function searchVoiceKnowledgeAction(query: string): Promise<
  | {
      ok: true;
      speechText: string;
      displayText: string;
      sourcesCount: number;
    }
  | { ok: false; error: string }
> {
  try {
    const owner = await requireOwnerForAction();
    const res = await retrieveHybridKnowledge(owner.userId, query, {
      forExternalAi: false,
      limit: 4,
    });

    if (res.results.length === 0) {
      const msg = `Aku tidak menemukan ingatan atau entitas yang cocok untuk "${query}".`;
      return { ok: true, speechText: msg, displayText: msg, sourcesCount: 0 };
    }

    const lines = res.results.map(
      (r, idx) =>
        `${idx + 1}. **${r.candidate.title}** (${r.candidate.sourceLabel}): ${r.candidate.content.slice(0, 140)}`
    );
    const speechText = `Aku menemukan ${res.results.length} catatan terkait. Yang paling relevan adalah ${res.results[0].candidate.title}: ${res.results[0].candidate.content.slice(0, 140)}.`;

    return {
      ok: true,
      speechText,
      displayText: lines.join("\n"),
      sourcesCount: res.results.length,
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Gagal mencari ingatan suara.",
    };
  }
}

export async function sendVoiceCommandAction(prompt: string): Promise<
  | { ok: true; content: string; provenance: string }
  | { ok: false; error: string }
> {
  try {
    const owner = await requireOwnerForAction();
    await routeAssistantCommand({
      profile: owner.profile,
      prompt: prompt.trim().slice(0, 1000),
    });

    const conv = await getOrCreateActiveConversation(owner.userId);
    const msgs = await getConversationMessages(owner.userId, conv.id, 6);
    const latestAssistant = [...msgs]
      .reverse()
      .find((m) => m.role === "assistant");

    revalidatePath("/assistant");
    revalidatePath("/activity");
    revalidatePath("/settings");
    revalidatePath("/");

    return {
      ok: true,
      content:
        latestAssistant?.content ??
        "Perintah suara telah diproses oleh JAWIR.",
      provenance: latestAssistant?.provenance ?? "JAWIR Assistant",
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal memproses perintah suara.",
    };
  }
}
