# JAWIR — Action Verification

- `JawirInternalActionAdapter`: menggunakan `db_returning_verify` (`INSERT/UPDATE ... RETURNING`).
- `GoogleCalendarActionAdapter`: menggunakan `read_back_verify` (`GET /calendars/primary/events/{eventId}`) setelah `create_event`, `update_event`, dan `delete_event`, serta `If-Match: etag` untuk kontrol konkurensi.
- Keberhasilan tidak pernah diklaim hanya dari output terstruktur Gemini.
