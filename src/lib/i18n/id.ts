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
    profile: "Profil",
  },
  navDescriptions: {
    home: "Ringkasan harian, agenda, dan hal yang perlu diperhatikan",
    activity: "Riwayat aktivitas, otomatisasi, dan log sistem",
    assistant: "Ruang kerja JAWIR untuk obrolan, suara, gambar, dan dokumen",
    memory: "Catatan, preferensi, dokumen, dan pengetahuan pribadi",
    projects: "Proyek aktif, tugas berikutnya, dan target saya",
    settings: "Aplikasi terhubung, suara, personalisasi, dan kondisi sistem",
  },
  sections: {
    morningBriefing: "Ringkasan Pagi",
    middayCheck: "Evaluasi Siang",
    dailyRecap: "Ringkasan Harian",
    weeklyReview: "Evaluasi Mingguan",
    needsAttention: "Perlu Perhatian",
    recommendations: "Saran untukmu",
    quickCapture: "Catat Cepat",
    quickActions: "Aksi Cepat",
    agentMode: "Pengaturan Lanjutan",
    agentWorkspace: "Ruang Kerja JAWIR",
    executionHistory: "Riwayat pekerjaan",
    systemHealth: "Kondisi sistem",
    automation: "Otomatisasi",
    aiBudget: "Penggunaan AI",
    toolApproval: "Konfirmasi tindakan",
    connectedDevices: "Aplikasi terhubung",
    notifications: "Notifikasi",
    awaitingApproval: "Menunggu persetujuanmu",
    tasks: "Tugas",
    goals: "Target saya",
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
    pending: "Memahami permintaanmu",
    planning: "Menyiapkan rencana",
    running: "Mengerjakan permintaanmu",
    awaiting_approval: "Menunggu persetujuanmu",
    failed: "Pekerjaan belum dapat dilanjutkan",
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
