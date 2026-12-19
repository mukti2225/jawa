/**
 * Centralized Indonesian (`id-ID`) terminology and UI string dictionary.
 * Pure module with zero `@/` imports so unit tests can import it directly.
 */

export const ID_TERMS = {
  brandName: "JAWIR",
  brandTagline: "Sistem Kecerdasan Personal",
  plannerApproval: {
    invalid: (title: string) => `Periksa tanggal dan jam tugas "${title}". Jadwal harus berada dalam satu hari dan jam selesai setelah jam mulai.`,
    duplicate: (title: string) => `Tugas "${title}" dipilih lebih dari sekali.`,
    conflict: (title: string, other: string) => `Jadwal "${title}" berbenturan dengan "${other}". Ubah jam sebelum menyetujui. Belum ada perubahan yang disimpan.`,
    calendarUnavailable: "Agenda terbaru belum dapat diperiksa. Coba lagi setelah koneksi Google Calendar pulih. Belum ada perubahan yang disimpan.",
  },
  plannerAdaptive: {
    title: "Saran penyesuaian",
    review: "Tinjau tugas dan jadwal",
    previewTitle: "Tinjau penyesuaian jadwal",
    dateChange: (source: string, target: string) => source === target
      ? `Rencana ${target} · WIB`
      : `Pindah dari ${source} ke ${target} · WIB`,
    chooseTasks: "Pilih tugas yang ingin diubah, periksa waktunya, lalu tekan Setujui & Terapkan. Tenggat dan pengingat tugas tetap mengikuti pengaturan sebelumnya. Waktu disimpan sebagai agenda jika Google Calendar dipilih.",
    unavailable: "Tugas berikut belum mendapat slot. Tinjau kapasitas atau prasyaratnya sebelum menjadwalkan.",
  },
  home: {
    summary: "Ringkasan hari ini",
    summaryNoTasks: "Semua tugas sudah selesai.",
    summaryAttention: (count: number) => `${count} tugas perlu ditinjau.`,
    summaryOpenTasks: (tasks: number, projects: number) => `${tasks} tugas belum selesai · ${projects} proyek aktif.`,
    summaryFallback: "Ringkasan ini memakai data tugas dan proyek yang tersimpan.",
    openSummary: "Baca ringkasan",
    agenda: "Agenda hari ini",
    openAgenda: "Buka agenda",
    addAgenda: "Tambah agenda",
    agendaSource: "Dari sinkronisasi Google Calendar terakhir.",
    emptyAgenda: "Belum ada agenda tersinkron untuk hari ini.",
    calendarDisconnected: "Hubungkan Google Calendar untuk melihat agenda di sini.",
    allDay: "Sepanjang hari",
    tasks: "Tugas hari ini",
    openTasks: "Semua tugas",
    emptyTasks: "Belum ada tugas untuk hari ini.",
    taskProgress: (completed: number, total: number) => `${completed} dari ${total} tugas selesai`,
    quickTask: "Apa tugasmu hari ini?",
  },
  productivity: {
    title: "Produktivitas",
    back: "Kembali ke Beranda",
    periodLabel: "Periode analitik",
    rangeLabel: "Pilih rentang tanggal",
    periods: { today: "Hari ini", weekly: "Mingguan", monthly: "Bulanan" },
    currentPeriod: "Periode ini",
    previousPeriod: "Periode sebelumnya",
    completion: "Penyelesaian tugas",
    completedCount: (completed: number, total: number) => `${completed} dari ${total} tugas selesai`,
    completionComparison: (delta: number) => {
      if (delta === 0) return "Jumlah tugas selesai sama dengan periode sebelumnya.";
      const direction = delta > 0 ? "lebih banyak" : "lebih sedikit";
      return `${Math.abs(delta)} tugas selesai ${direction} dibanding periode sebelumnya.`;
    },
    planToday: "Rencana hari ini",
    estimatedWorkload: "Estimasi beban tugas",
    availableTime: "Waktu tersedia",
    minutes: "menit",
    openPlan: "Buka rencana harian",
    dailyCompletion: "Tugas selesai per hari",
    chartPoint: (day: string, count: number) => `${day}, ${count} tugas selesai`,
    emptyChart: "Belum ada tugas yang tercatat selesai pada periode ini.",
    planningAccuracy: "Akurasi perencanaan",
    completedPlanned: (completed: number, planned: number) =>
      `${completed} dari ${planned} tugas terjadwal selesai pada periode ini.`,
    unallocatedToday: (count: number) => `${count} tugas hari ini belum mendapat slot.`,
    calendarConflicts: (count: number) => `${count} konflik pada rencana hari ini.`,
  },
  productivityCalendar: {
    google_live: "Waktu tersedia memperhitungkan durasi agenda dari Google Calendar.",
    local_cache: "Waktu tersedia memakai agenda terakhir yang tersinkron, dengan perkiraan 60 menit per agenda.",
    none: "Data agenda tidak tersedia. Waktu tersedia dihitung dari jam kerja dan jeda.",
  },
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
