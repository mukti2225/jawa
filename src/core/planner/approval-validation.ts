import { ID_TERMS } from "../../lib/i18n/id.ts";
import { getJakartaDateKey } from "../tasks/daily-tasks-pure.ts";

export interface ApprovalInterval {
  taskId: string;
  title: string;
  startAtUtc: string;
  endAtUtc: string;
  targetDateKey: string;
}

export interface BusyApprovalInterval {
  taskId?: string;
  title: string;
  startAtUtc: string;
  endAtUtc: string;
}

/** Preflight the entire selection before any write. Adjacent intervals may touch. */
export function validateApprovalIntervals(
  blocks: ApprovalInterval[],
  busy: BusyApprovalInterval[],
): string | null {
  const seen = new Set<string>();
  const overlaps = (a: BusyApprovalInterval, b: BusyApprovalInterval) =>
    Date.parse(a.startAtUtc) < Date.parse(b.endAtUtc) &&
    Date.parse(b.startAtUtc) < Date.parse(a.endAtUtc);

  for (const [index, block] of blocks.entries()) {
    const start = new Date(block.startAtUtc);
    const end = new Date(block.endAtUtc);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) ||
        end <= start || getJakartaDateKey(start) !== block.targetDateKey ||
        getJakartaDateKey(new Date(end.getTime() - 1)) !== block.targetDateKey) {
      return ID_TERMS.plannerApproval.invalid(block.title);
    }
    if (seen.has(block.taskId)) return ID_TERMS.plannerApproval.duplicate(block.title);
    seen.add(block.taskId);
    const conflict = blocks.slice(0, index).find((other) => overlaps(block, other)) ??
      busy.find((other) => other.taskId !== block.taskId && overlaps(block, other));
    if (conflict) return ID_TERMS.plannerApproval.conflict(block.title, conflict.title);
  }
  return null;
}
