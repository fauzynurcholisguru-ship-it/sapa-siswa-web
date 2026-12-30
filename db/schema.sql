CREATE TABLE IF NOT EXISTS desa (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kode_desa TEXT NOT NULL UNIQUE,
    nama_desa TEXT NOT NULL UNIQUE,
    aktif INTEGER NOT NULL DEFAULT 0,
    nama_bidan_pj TEXT,
    no_wa_bidan TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS posyandu (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    desa_id INTEGER NOT NULL,
    nama_posyandu TEXT NOT NULL,
    dusun TEXT NOT NULL,
    jadwal_rutin TEXT,
    nama_kader_pj TEXT,
    no_wa_kader TEXT,
    status_aktif INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (desa_id) REFERENCES desa(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    no_hp TEXT,
    nama_lengkap TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('super_admin', 'bidan_koordinator', 'bidan_desa', 'kader_posyandu')),
    desa_id INTEGER,
    posyandu_id INTEGER,
    status_aktif INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (desa_id) REFERENCES desa(id),
    FOREIGN KEY (posyandu_id) REFERENCES posyandu(id)
);
CREATE TABLE IF NOT EXISTS ibu (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kode_qr TEXT NOT NULL UNIQUE,
    nik TEXT,
    no_kk TEXT,
    nama_lengkap TEXT NOT NULL,
    tgl_lahir TEXT NOT NULL,
    nama_suami TEXT,
    desa_id INTEGER NOT NULL,
    posyandu_id INTEGER,
    dusun TEXT,
    rt TEXT,
    rw TEXT,
    gol_darah TEXT DEFAULT 'Belum Tahu',
    riwayat_alergi TEXT,
    riwayat_penyakit TEXT,
    tipe_kontak TEXT NOT NULL DEFAULT 'pribadi' CHECK (tipe_kontak IN ('pribadi', 'keluarga', 'kader')),
    no_wa TEXT,
    nama_pemilik_wa TEXT,
    status_verifikasi TEXT NOT NULL DEFAULT 'terverifikasi' CHECK (status_verifikasi IN ('menunggu', 'terverifikasi', 'ditolak')),
    status_kia TEXT NOT NULL DEFAULT 'hamil' CHECK (status_kia IN ('hamil', 'nifas', 'pasca_nifas', 'meninggal', 'non_aktif')),
    status_meninggal INTEGER NOT NULL DEFAULT 0,
    tgl_meninggal TEXT,
    alasan_meninggal TEXT,
    tempat_meninggal TEXT,
    status_aktif INTEGER NOT NULL DEFAULT 1,
    is_dummy INTEGER NOT NULL DEFAULT 0,
    catatan_bidan TEXT,
    created_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (desa_id) REFERENCES desa(id),
    FOREIGN KEY (posyandu_id) REFERENCES posyandu(id)
);
CREATE TABLE IF NOT EXISTS riwayat_pindah_desa (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ibu_id INTEGER NOT NULL,
    desa_asal_id INTEGER NOT NULL,
    desa_tujuan_id INTEGER NOT NULL,
    posyandu_tujuan_id INTEGER,
    alasan TEXT,
    dipindah_oleh INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (ibu_id) REFERENCES ibu(id) ON DELETE CASCADE,
    FOREIGN KEY (desa_asal_id) REFERENCES desa(id),
    FOREIGN KEY (desa_tujuan_id) REFERENCES desa(id)
);
CREATE TABLE IF NOT EXISTS kehamilan (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ibu_id INTEGER NOT NULL,
    desa_id INTEGER NOT NULL,
    kehamilan_ke INTEGER NOT NULL DEFAULT 1,
    paritas INTEGER DEFAULT 0,
    abortus INTEGER DEFAULT 0,
    status_tt TEXT,
    hpht TEXT NOT NULL,
    hpl TEXT NOT NULL,
    tb_cm REAL,
    bb_awal_kg REAL,
    lila_awal_cm REAL,
    faktor_risti TEXT,
    is_risti INTEGER NOT NULL DEFAULT 0,
    jadwal_kontrol_berikutnya TEXT,
    k_monitor_json TEXT DEFAULT '{}',
    status_aktif INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (ibu_id) REFERENCES ibu(id) ON DELETE CASCADE,
    FOREIGN KEY (desa_id) REFERENCES desa(id)
);
CREATE TABLE IF NOT EXISTS anc (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kehamilan_id INTEGER NOT NULL,
    ibu_id INTEGER NOT NULL,
    desa_id INTEGER NOT NULL,
    tgl_periksa TEXT NOT NULL,
    usia_kehamilan_minggu INTEGER,
    tensi_sistolik INTEGER,
    tensi_diastolik INTEGER,
    bb_kg REAL,
    lila_cm REAL,
    tfu_cm REAL,
    presentasi_janin TEXT,
    djj_bpm INTEGER,
    status_tt TEXT,
    hb_gdl REAL,
    tes_kehamilan TEXT,
    hasil_triple_e TEXT,
    gds_mgdl REAL,
    usg_dokter TEXT,
    skrining_jiwa TEXT,
    tablet_fe INTEGER DEFAULT 0,
    keluhan_anc TEXT,
    tindakan TEXT,
    is_risti INTEGER NOT NULL DEFAULT 0,
    alasan_risti TEXT,
    jadwal_kontrol_berikutnya TEXT,
    petugas_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (kehamilan_id) REFERENCES kehamilan(id) ON DELETE CASCADE,
    FOREIGN KEY (ibu_id) REFERENCES ibu(id) ON DELETE CASCADE,
    FOREIGN KEY (desa_id) REFERENCES desa(id)
);
CREATE TABLE IF NOT EXISTS persalinan (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kehamilan_id INTEGER NOT NULL,
    ibu_id INTEGER NOT NULL,
    desa_id INTEGER NOT NULL,
    tgl_persalinan TEXT NOT NULL,
    jam_persalinan TEXT,
    cara_persalinan TEXT NOT NULL DEFAULT 'Normal',
    penolong TEXT DEFAULT 'Bidan',
    tempat_persalinan TEXT DEFAULT 'Puskesmas/PMB',
    keadaan_ibu TEXT DEFAULT 'Sehat',
    komplikasi TEXT,
    umur_kehamilan_lahir_mg INTEGER,
    tempat_shk TEXT,
    tgl_kunjungan_kn_lengkap TEXT,
    petugas_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (kehamilan_id) REFERENCES kehamilan(id) ON DELETE CASCADE,
    FOREIGN KEY (ibu_id) REFERENCES ibu(id) ON DELETE CASCADE,
    FOREIGN KEY (desa_id) REFERENCES desa(id)
);
CREATE TABLE IF NOT EXISTS nifas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    persalinan_id INTEGER NOT NULL,
    ibu_id INTEGER NOT NULL,
    desa_id INTEGER NOT NULL,
    jenis_kf TEXT NOT NULL CHECK (jenis_kf IN ('KF1', 'KF2', 'KF3', 'KF4')),
    tgl_jadwal TEXT NOT NULL,
    tgl_kunjungan TEXT,
    tensi_sistolik INTEGER,
    tensi_diastolik INTEGER,
    suhu_c REAL,
    pendarahan TEXT DEFAULT 'Normal',
    asi_eksklusif INTEGER DEFAULT 1,
    vit_a_nifas INTEGER DEFAULT 0,
    status_kunjungan TEXT NOT NULL DEFAULT 'terjadwal' CHECK (status_kunjungan IN ('terjadwal', 'selesai')),
    is_risti INTEGER NOT NULL DEFAULT 0,
    catatan TEXT,
    petugas_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (persalinan_id) REFERENCES persalinan(id) ON DELETE CASCADE,
    FOREIGN KEY (ibu_id) REFERENCES ibu(id) ON DELETE CASCADE,
    FOREIGN KEY (desa_id) REFERENCES desa(id)
);
CREATE TABLE IF NOT EXISTS anak (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ibu_id INTEGER NOT NULL,
    kehamilan_id INTEGER,
    persalinan_id INTEGER,
    desa_id INTEGER NOT NULL,
    posyandu_id INTEGER,
    nik_anak TEXT,
    nama_anak TEXT NOT NULL,
    jenis_kelamin TEXT NOT NULL CHECK (jenis_kelamin IN ('L', 'P')),
    tgl_lahir TEXT NOT NULL,
    bb_lahir_kg REAL,
    pb_lahir_cm REAL,
    lk_lahir_cm REAL,
    imd INTEGER DEFAULT 1,
    status_gizi_terakhir TEXT DEFAULT 'Normal',
    tren_terakhir TEXT DEFAULT 'Baru',
    is_stunting_alert INTEGER NOT NULL DEFAULT 0,
    status_meninggal INTEGER NOT NULL DEFAULT 0,
    tgl_meninggal TEXT,
    alasan_meninggal TEXT,
    tempat_meninggal TEXT,
    status_aktif INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (ibu_id) REFERENCES ibu(id) ON DELETE CASCADE,
    FOREIGN KEY (desa_id) REFERENCES desa(id),
    FOREIGN KEY (posyandu_id) REFERENCES posyandu(id)
);
CREATE TABLE IF NOT EXISTS penimbangan (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    anak_id INTEGER NOT NULL,
    desa_id INTEGER NOT NULL,
    posyandu_id INTEGER,
    tgl_timbang TEXT NOT NULL,
    usia_bulan INTEGER NOT NULL,
    bb_kg REAL NOT NULL,
    tb_cm REAL NOT NULL,
    lk_cm REAL,
    tren_bb TEXT DEFAULT 'Baru',
    status_gizi TEXT DEFAULT 'Normal',
    is_alert INTEGER NOT NULL DEFAULT 0,
    vit_a INTEGER DEFAULT 0,
    catatan TEXT,
    petugas_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (anak_id) REFERENCES anak(id) ON DELETE CASCADE,
    FOREIGN KEY (desa_id) REFERENCES desa(id),
    FOREIGN KEY (posyandu_id) REFERENCES posyandu(id)
);
CREATE TABLE IF NOT EXISTS imunisasi (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    anak_id INTEGER NOT NULL,
    desa_id INTEGER NOT NULL,
    jenis_vaksin TEXT NOT NULL,
    fungsi TEXT,
    usia_bulan INTEGER DEFAULT 0,
    tgl_jadwal TEXT NOT NULL,
    tgl_pemberian TEXT,
    status TEXT NOT NULL DEFAULT 'belum' CHECK (status IN ('belum', 'sudah')),
    catatan TEXT,
    petugas_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (anak_id) REFERENCES anak(id) ON DELETE CASCADE,
    FOREIGN KEY (desa_id) REFERENCES desa(id)
);
CREATE TABLE IF NOT EXISTS keluhan_warga (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ibu_id INTEGER NOT NULL,
    desa_id INTEGER NOT NULL,
    kategori TEXT NOT NULL DEFAULT 'Umum',
    tingkat TEXT NOT NULL DEFAULT 'sedang' CHECK (tingkat IN ('ringan', 'sedang', 'bahaya')),
    isi_keluhan TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'baru' CHECK (status IN ('baru', 'ditindaklanjuti', 'selesai')),
    balasan_bidan TEXT,
    ditangani_oleh INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (ibu_id) REFERENCES ibu(id) ON DELETE CASCADE,
    FOREIGN KEY (desa_id) REFERENCES desa(id)
);
CREATE INDEX IF NOT EXISTS idx_posyandu_desa ON posyandu(desa_id, status_aktif);
CREATE INDEX IF NOT EXISTS idx_users_desa ON users(desa_id, posyandu_id, status_aktif);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_ibu_desa_aktif ON ibu(desa_id, status_aktif);
CREATE INDEX IF NOT EXISTS idx_ibu_posyandu_aktif ON ibu(posyandu_id, status_aktif);
CREATE INDEX IF NOT EXISTS idx_ibu_kode_qr ON ibu(kode_qr);
CREATE INDEX IF NOT EXISTS idx_ibu_nik ON ibu(nik);
CREATE INDEX IF NOT EXISTS idx_ibu_verifikasi ON ibu(desa_id, status_verifikasi, status_aktif);
CREATE INDEX IF NOT EXISTS idx_ibu_dummy ON ibu(is_dummy);
CREATE INDEX IF NOT EXISTS idx_kehamilan_desa_aktif ON kehamilan(desa_id, status_aktif);
CREATE INDEX IF NOT EXISTS idx_kehamilan_ibu ON kehamilan(ibu_id, status_aktif);
CREATE INDEX IF NOT EXISTS idx_kehamilan_risti_hpl ON kehamilan(desa_id, is_risti, hpl);
CREATE INDEX IF NOT EXISTS idx_anc_kehamilan ON anc(kehamilan_id, tgl_periksa);
CREATE INDEX IF NOT EXISTS idx_anc_desa ON anc(desa_id, tgl_periksa);
CREATE INDEX IF NOT EXISTS idx_persalinan_desa ON persalinan(desa_id, tgl_persalinan);
CREATE INDEX IF NOT EXISTS idx_nifas_desa_status ON nifas(desa_id, status_kunjungan, tgl_jadwal);
CREATE INDEX IF NOT EXISTS idx_nifas_ibu ON nifas(ibu_id, tgl_jadwal);
CREATE INDEX IF NOT EXISTS idx_anak_desa_aktif ON anak(desa_id, status_aktif);
CREATE INDEX IF NOT EXISTS idx_anak_posyandu_aktif ON anak(posyandu_id, status_aktif);
CREATE INDEX IF NOT EXISTS idx_anak_ibu ON anak(ibu_id, status_aktif);
CREATE INDEX IF NOT EXISTS idx_penimbangan_anak ON penimbangan(anak_id, tgl_timbang);
CREATE INDEX IF NOT EXISTS idx_penimbangan_desa ON penimbangan(desa_id, posyandu_id, tgl_timbang);
CREATE INDEX IF NOT EXISTS idx_imunisasi_anak ON imunisasi(anak_id, status, tgl_jadwal);
CREATE INDEX IF NOT EXISTS idx_imunisasi_desa ON imunisasi(desa_id, status, tgl_jadwal);
CREATE INDEX IF NOT EXISTS idx_keluhan_desa_status ON keluhan_warga(desa_id, status, tingkat);
CREATE INDEX IF NOT EXISTS idx_keluhan_ibu ON keluhan_warga(ibu_id, created_at);
CREATE TABLE IF NOT EXISTS laporan_posyandu (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    desa_id INTEGER NOT NULL,
    posyandu_id INTEGER NOT NULL,
    tahun INTEGER NOT NULL,
    bulan INTEGER NOT NULL CHECK (bulan BETWEEN 1 AND 12),
    jenis TEXT NOT NULL CHECK (jenis IN ('imunisasi', 'kemandirian', 'penimbangan')),
    data_json TEXT NOT NULL,
    updated_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (posyandu_id, tahun, bulan, jenis),
    FOREIGN KEY (desa_id) REFERENCES desa(id) ON DELETE CASCADE,
    FOREIGN KEY (posyandu_id) REFERENCES posyandu(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_lap_pos_desa_periode ON laporan_posyandu(desa_id, tahun, bulan, jenis);
CREATE INDEX IF NOT EXISTS idx_lap_pos_posyandu ON laporan_posyandu(posyandu_id, tahun, bulan);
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
CREATE TABLE IF NOT EXISTS app_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kategori TEXT NOT NULL DEFAULT 'siklus_hidup',
    judul TEXT NOT NULL,
    deskripsi TEXT,
    url TEXT NOT NULL,
    target_roles TEXT NOT NULL DEFAULT 'kader_posyandu',
    urutan INTEGER NOT NULL DEFAULT 1,
    aktif INTEGER NOT NULL DEFAULT 1,
    updated_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_app_links_kat ON app_links(kategori, aktif, urutan);
