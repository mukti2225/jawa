import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "JAWIR",
    short_name: "JAWIR",
    description:
      "Sistem Kecerdasan Personal untuk pemilik tunggal. Hidupmu, terhubung.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#101010",
    theme_color: "#101010",
    lang: "id",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
    shortcuts: [
      {
        name: "Buka JAWIR",
        short_name: "Beranda",
        description: "Buka ringkasan kecerdasan personal kamu.",
        url: "/",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Buat Tugas",
        short_name: "Tugas Baru",
        description: "Buka Catat Cepat untuk membuat tugas baru.",
        url: "/?capture=task",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Catat Ide atau Catatan",
        short_name: "Catatan Baru",
        description: "Buka Catat Cepat untuk menyimpan catatan atau ide.",
        url: "/?capture=note",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Ringkasan Terbaru",
        short_name: "Ringkasan",
        description: "Lihat ringkasan harian dan evaluasi terbaru.",
        url: "/briefings",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
