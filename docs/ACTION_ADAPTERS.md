# JAWIR — Action Adapters

Setiap adapter mengimplementasikan interface `ActionAdapter` (`src/core/actions/adapter.ts`):
`detectCapability`, `validatePermissions`, `prepareAction`, `execute`, `verify`, `reconcile`, `normalizeError`.

## Menambahkan Adapter Baru di Fase Berikutnya
1. Daftarkan `ActionProviderId` baru di `src/core/actions/types.ts`.
2. Tambahkan definisi aksi (input/output Zod schema, risk level, scopes, verification strategy) ke `UNIVERSAL_ACTION_REGISTRY`.
3. Buat kelas adapter di `src/core/actions/adapters/<provider>.ts` yang mengimplementasikan `ActionAdapter`.
4. Daftarkan instance adapter di `getDefaultAdapters()` pada `src/core/actions/engine.ts`.
5. Jalani audit capability, cost, privacy, permission, dan security sebelum diaktifkan.
