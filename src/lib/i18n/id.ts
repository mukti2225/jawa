/**
 * Centralized Indonesian (`id-ID`) terminology and UI string dictionary.
 * Pure module with zero `@/` imports so unit tests can import it directly.
 */

export const ID_TERMS = {
  brandName: "JAWIR",
  brandTagline: "Sistem Kecerdasan Personal",
  nav: {
    home: "Beranda",
    activity: "Aktivitas",
    assistant: "JAWIR",
    memory: "Ingatan",
    projects: "Proyek",
    settings: "Pengaturan",
  },
  navDescriptions: {
    home: "Ringkasan harian, hal yang perlu perhatian, dan prioritas",
    activity: "Riwayat aktivitas, otomatisasi, dan log sistem",
    assistant: "Perintah kontekstual, Mode Agen, dan persetujuan aksi",
    memory: "Catatan, ide, dan konteks personal tersimpan",
    projects: "Proyek aktif, tugas, dan tenggat waktu",
    settings: "Tampilan, batas kuota, integrasi, dan privasi",
  },
  sections: {
    morningBriefing: "Ringkasan Pagi",
    middayCheck: "Evaluasi Siang",
    dailyRecap: "Ringkasan Harian",
    weeklyReview: "Evaluasi Mingguan",
    needsAttention: "Perlu Perhatian",
    recommendations: "Rekomendasi",
    quickCapture: "Catat Cepat",
    quickActions: "Aksi Cepat",
    agentMode: "Mode Agen",
    agentWorkspace: "Ruang Kerja Agen",
    executionHistory: "Riwayat Eksekusi",
    systemHealth: "Kesehatan Sistem",
    automation: "Otomatisasi",
    connectedDevices: "Perangkat Terhubung",
    notifications: "Notifikasi",
    awaitingApproval: "Menunggu Persetujuan",
    tasks: "Tugas",
    goals: "Tujuan",
  },
  actions: {
    approve: "Setujui",
    reject: "Tolak",
    cancel: "Batalkan",
    retry: "Coba Lagi",
    save: "Simpan",
    saving: "Menyimpan...",
    create: "Buat",
    delete: "Hapus",
    dismiss: "Abaikan",
    snooze: "Tunda",
    markRead: "Tandai Dibaca",
    markAllRead: "Tandai Semua Dibaca",
    syncNow: "Sinkronkan Sekarang",
    reconnect: "Hubungkan Ulang",
    disconnect: "Putuskan",
    runNow: "Jalankan Sekarang",
    signIn: "Masuk",
    signOut: "Keluar",
    close: "Tutup",
  },
  statusLabels: {
    new: "Baru",
    read: "Dibaca",
    dismissed: "Diabaikan",
    resolved: "Selesai",
    snoozed: "Ditunda",
    todo: "Belum Mulai",
    in_progress: "Sedang Berjalan",
    done: "Selesai",
    active: "Aktif",
    paused: "Dijeda",
    completed: "Selesai",
    archived: "Diarsipkan",
    pending: "Menunggu",
    planning: "Menyusun Rencana",
    running: "Berjalan",
    awaiting_approval: "Menunggu Persetujuan",
    failed: "Gagal",
    cancelled: "Dibatalkan",
    connected: "Terhubung",
    disconnected: "Belum Terhubung",
    error: "Bermasalah",
    expired: "Kedaluwarsa",
  } as Record<string, string>,
  priorityLabels: {
    urgent: "Mendesak",
    high: "Tinggi",
    medium: "Sedang",
    low: "Rendah",
    normal: "Normal",
  } as Record<string, string>,
} as const;

/**
 * Simple `{param}` template interpolation helper.
 */
export function formatTemplate(
  template: string,
  params: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in params ? String(params[key]) : `{${key}}`
  );
}

/**
 * Translates an internal status/priority identifier at the presentation layer.
 */
export function translateStatusId(status: string): string {
  return ID_TERMS.statusLabels[status] ?? status;
}

export function translatePriorityId(priority: string): string {
  return ID_TERMS.priorityLabels[priority] ?? priority;
}
