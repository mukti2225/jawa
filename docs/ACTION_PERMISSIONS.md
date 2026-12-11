# JAWIR — Action Permissions & Risk Classification

- **Risk Levels:** `read_only`, `low_risk_mutation`, `medium_risk_mutation`, `high_risk_mutation`.
- **Approval Mandatory:** Seluruh mutasi yang diinisiasi AI wajib disetujui pemilik secara eksplisit.
- **Least Privilege:** Model hanya boleh memilih `actionId` terdaftar; validasi kepemilikan `ownerId`, izin agen, dan OAuth scope dilakukan ulang tepat sebelum eksekusi.
