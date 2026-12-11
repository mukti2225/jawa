export type CalculatorOperation =
  | "add"
  | "subtract"
  | "multiply"
  | "divide"
  | "percentage"
  | "average"
  | "sum"
  | "difference"
  | "ratio"
  | "growth_comparison";

export function executeCalculator(input: {
  operation: CalculatorOperation;
  values: number[];
}): {
  ok: true;
  operation: CalculatorOperation;
  result: number;
  formatted: string;
} | {
  ok: false;
  error: string;
} {
  const nums = input.values.filter((n) => typeof n === "number" && Number.isFinite(n));
  if (nums.length === 0) {
    return { ok: false, error: "Minimal satu angka valid diperlukan." };
  }
  if (nums.length > 200) {
    return { ok: false, error: "Maksimal 200 angka per operasi kalkulator." };
  }

  let result = 0;
  switch (input.operation) {
    case "add":
    case "sum":
      result = nums.reduce((acc, n) => acc + n, 0);
      break;
    case "subtract":
    case "difference":
      if (nums.length < 2) return { ok: false, error: "Operasi selisih memerlukan 2 angka." };
      result = nums[0] - nums[1];
      break;
    case "multiply":
      result = nums.reduce((acc, n) => acc * n, 1);
      break;
    case "divide":
      if (nums.length < 2) return { ok: false, error: "Operasi pembagian memerlukan 2 angka." };
      if (nums[1] === 0) return { ok: false, error: "Pembagian dengan nol tidak diizinkan." };
      result = nums[0] / nums[1];
      break;
    case "percentage":
      if (nums.length < 2) return { ok: false, error: "Persentase memerlukan nilai dan total." };
      if (nums[1] === 0) return { ok: false, error: "Total tidak boleh nol." };
      result = (nums[0] / nums[1]) * 100;
      break;
    case "average":
      result = nums.reduce((acc, n) => acc + n, 0) / nums.length;
      break;
    case "ratio":
      if (nums.length < 2) return { ok: false, error: "Rasio memerlukan 2 angka." };
      if (nums[1] === 0) return { ok: false, error: "Penyebut rasio tidak boleh nol." };
      result = nums[0] / nums[1];
      break;
    case "growth_comparison":
      if (nums.length < 2) return { ok: false, error: "Perbandingan pertumbuhan memerlukan nilai awal dan akhir." };
      if (nums[0] === 0) return { ok: false, error: "Nilai awal tidak boleh nol." };
      result = ((nums[1] - nums[0]) / Math.abs(nums[0])) * 100;
      break;
  }

  const rounded = Math.round(result * 10000) / 10000;
  const suffix =
    input.operation === "percentage" || input.operation === "growth_comparison" ? "%" : "";

  return {
    ok: true,
    operation: input.operation,
    result: rounded,
    formatted: `${rounded}${suffix}`,
  };
}

export type DateTimeOperation =
  | "date_diff"
  | "deadline_countdown"
  | "timezone_convert"
  | "working_time"
  | "date_range";

export function executeDateTimeUtility(input: {
  operation: DateTimeOperation;
  startIso: string;
  endIso?: string;
  targetTimeZone?: string;
}): {
  ok: true;
  operation: DateTimeOperation;
  data: Record<string, unknown>;
} | {
  ok: false;
  error: string;
} {
  const start = new Date(input.startIso);
  if (Number.isNaN(start.getTime())) {
    return { ok: false, error: "Format tanggal awal tidak valid (gunakan ISO-8601)." };
  }

  if (input.operation === "timezone_convert") {
    const tz = input.targetTimeZone?.trim() || "Asia/Jakarta";
    try {
      const formatted = new Intl.DateTimeFormat("id-ID", {
        timeZone: tz,
        dateStyle: "full",
        timeStyle: "short",
      }).format(start);
      return {
        ok: true,
        operation: input.operation,
        data: {
          utcIso: start.toISOString(),
          timeZone: tz,
          formatted,
        },
      };
    } catch {
      return { ok: false, error: `Zona waktu tidak valid: ${tz}` };
    }
  }

  const end = input.endIso ? new Date(input.endIso) : new Date();
  if (Number.isNaN(end.getTime())) {
    return { ok: false, error: "Format tanggal akhir tidak valid (gunakan ISO-8601)." };
  }

  const diffMs = end.getTime() - start.getTime();
  const absHours = Math.round((Math.abs(diffMs) / 3_600_000) * 100) / 100;
  const absDays = Math.round((Math.abs(diffMs) / 86_400_000) * 100) / 100;

  if (input.operation === "date_diff" || input.operation === "deadline_countdown") {
    return {
      ok: true,
      operation: input.operation,
      data: {
        startUtc: start.toISOString(),
        endUtc: end.toISOString(),
        diffDays: Math.round((diffMs / 86_400_000) * 100) / 100,
        absDays,
        absHours,
        isPast: diffMs < 0,
      },
    };
  }

  if (input.operation === "working_time") {
    const minTs = Math.min(start.getTime(), end.getTime());
    const maxTs = Math.max(start.getTime(), end.getTime());
    let workingDays = 0;
    const cursor = new Date(minTs);
    let guard = 0;
    while (cursor.getTime() <= maxTs && guard < 400) {
      const day = cursor.getUTCDay();
      if (day >= 1 && day <= 5) workingDays++;
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      guard++;
    }
    return {
      ok: true,
      operation: input.operation,
      data: {
        workingDays,
        estimatedWorkingHours: workingDays * 8,
        cappedAtDays: guard >= 400,
      },
    };
  }

  // date_range
  return {
    ok: true,
    operation: "date_range",
    data: {
      startUtc: start.toISOString(),
      endUtc: end.toISOString(),
      totalDays: absDays,
      totalHours: absHours,
    },
  };
}

export type DataProcessingOperation =
  | "count"
  | "sort"
  | "filter"
  | "group"
  | "aggregate"
  | "deduplicate"
  | "basic_stats"
  | "compare";

export function executeDataProcessing(input: {
  operation: DataProcessingOperation;
  items: Array<Record<string, unknown>>;
  field?: string;
  filterValue?: unknown;
  sortDirection?: "asc" | "desc";
  compareItems?: Array<Record<string, unknown>>;
}): {
  ok: true;
  operation: DataProcessingOperation;
  data: Record<string, unknown>;
} | {
  ok: false;
  error: string;
} {
  if (input.items.length > 500) {
    return { ok: false, error: "Batas maksimal pemrosesan data adalah 500 item." };
  }

  const field = input.field?.trim();

  switch (input.operation) {
    case "count":
      return { ok: true, operation: "count", data: { count: input.items.length } };

    case "filter": {
      if (!field) return { ok: false, error: "Field wajib diisi untuk filter." };
      const filtered = input.items.filter((row) => row[field] === input.filterValue);
      return { ok: true, operation: "filter", data: { count: filtered.length, items: filtered } };
    }

    case "sort": {
      if (!field) return { ok: false, error: "Field wajib diisi untuk pengurutan." };
      const dir = input.sortDirection === "desc" ? -1 : 1;
      const sorted = [...input.items].sort((a, b) => {
        const va = String(a[field] ?? "");
        const vb = String(b[field] ?? "");
        return va.localeCompare(vb) * dir;
      });
      return { ok: true, operation: "sort", data: { count: sorted.length, items: sorted } };
    }

    case "group": {
      if (!field) return { ok: false, error: "Field wajib diisi untuk pengelompokan." };
      const groups: Record<string, number> = {};
      for (const row of input.items) {
        const key = String(row[field] ?? "lainnya");
        groups[key] = (groups[key] ?? 0) + 1;
      }
      return { ok: true, operation: "group", data: { groups } };
    }

    case "deduplicate": {
      const seen = new Set<string>();
      const unique: Array<Record<string, unknown>> = [];
      for (const row of input.items) {
        const key = field ? String(row[field] ?? "") : JSON.stringify(row);
        if (!seen.has(key)) {
          seen.add(key);
          unique.push(row);
        }
      }
      return {
        ok: true,
        operation: "deduplicate",
        data: {
          originalCount: input.items.length,
          uniqueCount: unique.length,
          removedCount: input.items.length - unique.length,
          items: unique,
        },
      };
    }

    case "aggregate":
    case "basic_stats": {
      if (!field) return { ok: false, error: "Field numerik wajib diisi untuk statistik." };
      const nums = input.items
        .map((r) => Number(r[field]))
        .filter((n) => Number.isFinite(n));
      if (nums.length === 0) {
        return { ok: true, operation: input.operation, data: { count: 0, sum: 0, avg: 0, min: null, max: null } };
      }
      const sum = nums.reduce((a, b) => a + b, 0);
      return {
        ok: true,
        operation: input.operation,
        data: {
          count: nums.length,
          sum: Math.round(sum * 10000) / 10000,
          avg: Math.round((sum / nums.length) * 10000) / 10000,
          min: Math.min(...nums),
          max: Math.max(...nums),
        },
      };
    }

    case "compare": {
      const other = input.compareItems ?? [];
      return {
        ok: true,
        operation: "compare",
        data: {
          leftCount: input.items.length,
          rightCount: other.length,
          delta: input.items.length - other.length,
        },
      };
    }
  }
}

export type TextProcessingOperation =
  | "word_count"
  | "char_count"
  | "normalize"
  | "extract_structured"
  | "compare"
  | "detect_duplicates";

export function executeTextProcessing(input: {
  operation: TextProcessingOperation;
  text: string;
  compareText?: string;
}): {
  ok: true;
  operation: TextProcessingOperation;
  data: Record<string, unknown>;
} | {
  ok: false;
  error: string;
} {
  if (input.text.length > 50_000) {
    return { ok: false, error: "Teks melebihi batas maksimal 50.000 karakter." };
  }

  switch (input.operation) {
    case "word_count": {
      const words = input.text.trim() ? input.text.trim().split(/\s+/) : [];
      return { ok: true, operation: "word_count", data: { words: words.length } };
    }
    case "char_count":
      return {
        ok: true,
        operation: "char_count",
        data: {
          characters: input.text.length,
          charactersNoSpaces: input.text.replace(/\s+/g, "").length,
        },
      };
    case "normalize":
      return {
        ok: true,
        operation: "normalize",
        data: {
          normalized: input.text.replace(/\s+/g, " ").trim(),
        },
      };
    case "extract_structured": {
      const lines = input.text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const bullets = lines.filter((l) => /^[-*•\d.]+\s+/.test(l)).slice(0, 50);
      return {
        ok: true,
        operation: "extract_structured",
        data: { lineCount: lines.length, bulletItems: bullets },
      };
    }
    case "compare": {
      const other = input.compareText ?? "";
      return {
        ok: true,
        operation: "compare",
        data: {
          identical: input.text.trim() === other.trim(),
          lengthDelta: input.text.length - other.length,
        },
      };
    }
    case "detect_duplicates": {
      const lines = input.text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const counts = new Map<string, number>();
      for (const line of lines) {
        counts.set(line, (counts.get(line) ?? 0) + 1);
      }
      const duplicates = Array.from(counts.entries())
        .filter(([, count]) => count > 1)
        .map(([line, count]) => ({ line, count }));
      return {
        ok: true,
        operation: "detect_duplicates",
        data: { duplicateCount: duplicates.length, duplicates },
      };
    }
  }
}
