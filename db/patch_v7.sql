ALTER TABLE kehamilan ADD COLUMN k_monitor_json TEXT DEFAULT '{}';
ALTER TABLE imunisasi ADD COLUMN fungsi TEXT;
ALTER TABLE imunisasi ADD COLUMN usia_bulan INTEGER DEFAULT 0;
CREATE TABLE IF NOT EXISTS master_imunisasi (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    desa_id INTEGER NOT NULL DEFAULT 0,
    nama_vaksin TEXT NOT NULL,
    fungsi TEXT NOT NULL,
    usia_bulan INTEGER NOT NULL DEFAULT 0,
    urutan INTEGER NOT NULL DEFAULT 1,
    status_aktif INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_master_imunisasi_desa ON master_imunisasi(desa_id, status_aktif, usia_bulan);
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'HB0', 'Mencegah penularan Hepatitis B sejak bayi baru lahir (<24 jam)', 0, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'HB0');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'BCG', 'Melindungi bayi dari penyakit Tuberkulosis (TBC) berat', 1, 2, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'BCG');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'Polio 1', 'Mencegah penyakit lumpuh layuh (Polio) dosis ke-1', 1, 3, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'Polio 1');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'DPT-HB-Hib 1', 'Mencegah Difteri, Pertusis, Tetanus, Hepatitis B & radang otak dosis ke-1', 2, 4, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'DPT-HB-Hib 1');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'Polio 2', 'Mencegah penyakit Polio dosis ke-2', 2, 5, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'Polio 2');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'PCV 1', 'Melindungi bayi dari infeksi paru-paru (Pneumonia) dosis ke-1', 2, 6, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'PCV 1');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'RV 1', 'Mencegah diare berat akibat Rotavirus dosis ke-1', 2, 7, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'RV 1');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'DPT-HB-Hib 2', 'Mencegah Difteri, Pertusis, Tetanus, Hepatitis B & Hib dosis ke-2', 3, 8, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'DPT-HB-Hib 2');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'Polio 3', 'Mencegah penyakit Polio dosis ke-3', 3, 9, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'Polio 3');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'PCV 2', 'Melindungi bayi dari Pneumonia dosis ke-2', 3, 10, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'PCV 2');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'RV 2', 'Mencegah diare berat akibat Rotavirus dosis ke-2', 3, 11, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'RV 2');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'DPT-HB-Hib 3', 'Mencegah Difteri, Pertusis, Tetanus, Hepatitis B & Hib dosis ke-3', 4, 12, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'DPT-HB-Hib 3');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'Polio 4', 'Mencegah penyakit Polio dosis ke-4', 4, 13, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'Polio 4');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'IPV', 'Imunisasi Polio suntik untuk kekebalan optimal', 4, 14, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'IPV');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'RV 3', 'Mencegah diare berat akibat Rotavirus dosis ke-3', 4, 15, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'RV 3');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'Campak / MR', 'Mencegah penyakit Campak dan Rubella', 9, 16, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'Campak / MR');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'PCV 3', 'Booster perlindungan Pneumonia pada usia 12 bulan', 12, 17, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'PCV 3');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'Boster DPT-HB-Hib', 'Imunisasi lanjutan penguat kekebalan DPT-HB-Hib', 18, 18, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'Boster DPT-HB-Hib');
INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
SELECT 0, 'Boster Campak / MR', 'Imunisasi lanjutan penguat kekebalan Campak & Rubella', 18, 19, 1
WHERE NOT EXISTS (SELECT 1 FROM master_imunisasi WHERE desa_id = 0 AND nama_vaksin = 'Boster Campak / MR');
