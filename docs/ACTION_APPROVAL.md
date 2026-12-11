# JAWIR — Action Approval & Parameter Binding

- Setiap proposal mengikat parameter melalui `computeActionParamsHash()` (`__paramsHash`).
- Mengubah parameter setelah proposal dibuat menggagalkan eksekusi persetujuan lama (`approval_hash_mismatch`) sehingga persetujuan baru wajib dibuat.
- Idempotency key (`action.id`) mencegah replay dan duplikasi eksekusi.
