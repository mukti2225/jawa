# Voice Privacy & Security — JAWIR (Phase 10A)

## Kebijakan Privasi Suara
- **Tidak Ada Always-On Microphone:** Mikrofon hanya aktif setelah klik eksplisit pengguna dan maksimal **60 detik** per sesi.
- **Pembersihan Track Otomatis:** Semua `MediaStreamTrack` dihentikan segera ketika sesi selesai, dibatalkan, halaman disembunyikan (`visibilitychange`), atau komponen di-unmount.
- **Tidak Ada Penyimpanan Audio Mentah:** JAWIR tidak merekam atau menyimpan berkas audio mentah di server maupun database.
- **Pemrosesan Browser:** Pengenalan suara (`SpeechRecognition`) bawaan browser dapat menggunakan layanan vendor browser/OS (mis. Google Speech API pada Chrome) jika tersedia. Pengguna dapat menonaktifkan fitur suara kapan saja di `/settings` atau memakai input teks fallback.
- **Kontrol Persetujuan & Keamanan:** Perintah suara disanitasi terhadap *prompt injection*, tidak dapat melewati autentikasi single-owner, tidak berfungsi sebagai autentikasi biometrik, dan setiap mutasi data tetap memerlukan konfirmasi eksplisit pemilik.
