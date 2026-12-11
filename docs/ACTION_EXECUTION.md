# JAWIR — Action Execution & Reconciliation

- **State Machine:** `proposed`, `awaiting_approval`, `approved`, `executing`, `verifying`, `succeeded`, `failed`, `cancelled`, `outcome_unknown`.
- **No Blind Retry:** Apabila mutasi eksternal timeout, engine tidak melakukan retry buta, melainkan memanggil `adapter.reconcile()` untuk memeriksa kondisi aktual di penyedia.
- **Idempotency Eksternal:** `calendar.create_event` menggunakan `buildDeterministicCalendarEventId(idempotencyKey)` yang kompatibel dengan Google Calendar API.
