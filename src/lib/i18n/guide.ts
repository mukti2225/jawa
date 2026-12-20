/**
 * Single source of truth for feature explanations in plain Indonesian.
 * Pure module (no `@/` imports) so sidebar, onboarding, and /guide share one wording.
 */

export type GuideIconKey =
  | "home"
  | "tasks"
  | "agenda"
  | "planner"
  | "productivity"
  | "projects"
  | "memory"
  | "assistant"
  | "settings";

export interface GuideFeature {
  id: GuideIconKey;
  label: string;
  href: string;
  /** One sentence: what this page is for. */
  summary: string;
  /** When the owner should open it. */
  whenToUse: string;
  /** Example the owner can copy into JAWIR chat, if relevant. */
  example?: string;
}

export const GUIDE_FEATURES: readonly GuideFeature[] = [
  {
    id: "home",
    label: "Beranda",
    href: "/",
    summary: "Ringkasan hari ini: agenda, tugas, dan hal yang perlu perhatianmu.",
    whenToUse: "Buka pertama kali setiap pagi untuk tahu apa yang harus dikerjakan.",
  },
  {
    id: "tasks",
    label: "Tugas",
    href: "/tasks",
    summary: "Daftar pekerjaan harian yang bisa dicentang, diberi tenggat, dan pengingat.",
    whenToUse: "Saat ingin mencatat atau menyelesaikan pekerjaan.",
    example: "Ingatkan aku kirim laporan besok jam 9",
  },
  {
    id: "agenda",
    label: "Agenda",
    href: "/agenda",
    summary: "Jadwal pertemuan dan acara yang terhubung ke Google Calendar.",
    whenToUse: "Saat ingin melihat atau membuat acara dengan jam tertentu.",
    example: "Buat agenda rapat tim Jumat jam 14.00",
  },
  {
    id: "planner",
    label: "Planner",
    href: "/planner",
    summary: "Menyusun jam kerja otomatis dari tugas dan agenda, lalu kamu setujui.",
    whenToUse: "Saat hari terasa padat dan butuh urutan kerja yang jelas.",
  },
  {
    id: "productivity",
    label: "Produktivitas",
    href: "/productivity",
    summary: "Grafik tugas yang selesai dan perbandingannya dengan periode sebelumnya.",
    whenToUse: "Saat ingin mengevaluasi kerja minggu atau bulan ini.",
  },
  {
    id: "projects",
    label: "Proyek",
    href: "/projects",
    summary: "Mengelompokkan tugas, ingatan, dan agenda dalam satu proyek.",
    whenToUse: "Saat pekerjaan punya tujuan lebih besar dari satu tugas.",
  },
  {
    id: "memory",
    label: "Ingatan",
    href: "/memory",
    summary: "Catatan, preferensi, dan dokumen yang JAWIR ingat untuk membantumu.",
    whenToUse: "Saat ada informasi penting yang tidak boleh lupa.",
    example: "Ingat bahwa aku lebih suka rapat di pagi hari",
  },
  {
    id: "assistant",
    label: "JAWIR",
    href: "/assistant",
    summary: "Obrolan dengan asisten: tanya, minta ringkasan, atau perintahkan tindakan.",
    whenToUse: "Saat lebih mudah mengetik atau berbicara daripada mengisi formulir.",
    example: "Apa yang paling penting hari ini?",
  },
  {
    id: "settings",
    label: "Pengaturan",
    href: "/settings",
    summary: "Hubungkan Google, atur notifikasi, suara, dan lihat kondisi sistem.",
    whenToUse: "Saat pertama kali memakai atau ada fitur yang tidak berjalan.",
  },
] as const;

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  href: string;
  cta: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    id: "capture",
    title: "Catat tugas pertamamu",
    description: "Ketik apa saja di kolom \"Apa tugasmu hari ini?\" di bawah. JAWIR memahami kata seperti \"besok\" dan \"jam 9\".",
    href: "/tasks",
    cta: "Buka Tugas",
  },
  {
    id: "calendar",
    title: "Hubungkan Google Calendar",
    description: "Agar agenda muncul di Beranda dan Planner tidak menabrak jadwalmu.",
    href: "/settings",
    cta: "Buka Pengaturan",
  },
  {
    id: "ask",
    title: "Coba tanya JAWIR",
    description: "Misalnya: \"Apa yang paling penting hari ini?\" JAWIR akan menjawab dari datamu sendiri.",
    href: "/assistant",
    cta: "Mulai Obrolan",
  },
  {
    id: "notify",
    title: "Aktifkan notifikasi",
    description: "Supaya pengingat tenggat sampai ke HP walau aplikasi sedang tertutup.",
    href: "/settings",
    cta: "Atur Notifikasi",
  },
] as const;

export interface GuideTerm {
  term: string;
  meaning: string;
}

export const GUIDE_TERMS: readonly GuideTerm[] = [
  { term: "Ringkasan", meaning: "Rangkuman singkat kondisi hari ini yang disusun otomatis dari tugas dan agenda." },
  { term: "Ingatan", meaning: "Informasi yang kamu simpan agar JAWIR bisa mengingatnya di percakapan berikutnya." },
  { term: "Persetujuan", meaning: "JAWIR tidak mengubah apa pun di luar aplikasi tanpa kamu menekan Setujui lebih dulu." },
  { term: "Perlu perhatian", meaning: "Tugas yang lewat tenggat, belum dijadwalkan, atau bentrok dengan agenda." },
  { term: "WIB", meaning: "Semua jam di JAWIR memakai Waktu Indonesia Barat (Asia/Jakarta)." },
];

export const GUIDE_STORAGE_KEY = "jawir.onboarding.dismissed.v1";
