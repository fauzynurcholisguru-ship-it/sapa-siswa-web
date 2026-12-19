ALTER TABLE pengaturan_sistem ADD COLUMN google_oauth_client_id TEXT NOT NULL DEFAULT '';
ALTER TABLE siswa ADD COLUMN izinkan_pwa INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cbt_paket_ujian ADD COLUMN nilai_dirilis INTEGER NOT NULL DEFAULT 0;
UPDATE pengaturan_sistem SET footer_text = '© 2026 SAPA SISWA — Sistem Administrasi, Presensi & Asesmen Siswa' WHERE id = 1;
