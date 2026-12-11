# JAWIR — Google Calendar Write Integration

- **Incremental OAuth Scope:** `https://www.googleapis.com/auth/calendar.events.owned` (diminta terpisah melalui **Pengaturan → Aplikasi Terhubung → Google Calendar → Aktifkan Pengelolaan Agenda**).
- **Read Scope Tetap:** `https://www.googleapis.com/auth/calendar.readonly` dipertahankan untuk pembacaan agenda dan deteksi konflik.
- **Batasan Fase 11B.1:** Hanya kalender utama (`primary`), tanpa peserta eksternal (*attendees*), tanpa undangan eksternal, dan tanpa pengiriman email otomatis.
- **Kemampuan:** `calendar.list_events`, `calendar.get_event`, `calendar.check_conflicts`, `calendar.create_event`, `calendar.update_event`, `calendar.delete_event`.
