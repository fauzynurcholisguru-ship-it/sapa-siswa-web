CREATE TABLE IF NOT EXISTS pengaturan_sistem (
    id INTEGER PRIMARY KEY DEFAULT 1,
    footer_text TEXT NOT NULL DEFAULT '© 2026 SAPA SISWA — Sistem Administrasi, Presensi & Asesmen Siswa',
    logo_sekolah_list TEXT NOT NULL DEFAULT '[]',
    google_oauth_client_id TEXT NOT NULL DEFAULT '',
    gemini_model TEXT NOT NULL DEFAULT 'gemini-3.5-flash-lite',
    drive_bridge_url TEXT NOT NULL DEFAULT '',
    drive_root_folder_id TEXT NOT NULL DEFAULT '',
    minggu_efektif_smt1 INTEGER NOT NULL DEFAULT 18,
    minggu_efektif_smt2 INTEGER NOT NULL DEFAULT 18,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO pengaturan_sistem (id) VALUES (1);

CREATE TABLE IF NOT EXISTS sekolah (
    id TEXT PRIMARY KEY,
    npsn TEXT UNIQUE NOT NULL,
    nama_sekolah TEXT NOT NULL,
    jenjang TEXT NOT NULL DEFAULT 'SMP' CHECK (jenjang IN ('SD', 'SMP')),
    kecamatan TEXT DEFAULT '',
    kabupaten TEXT DEFAULT '',
    alamat_sekolah TEXT DEFAULT '',
    logo_url TEXT DEFAULT '',
    logo_kop_kanan_url TEXT NOT NULL DEFAULT '',
    kop_baris1 TEXT NOT NULL DEFAULT '',
    kop_baris2 TEXT NOT NULL DEFAULT '',
    kop_baris3 TEXT NOT NULL DEFAULT '',
    kop_baris4 TEXT NOT NULL DEFAULT '',
    kop_baris5 TEXT NOT NULL DEFAULT '',
    nama_kepala_sekolah TEXT DEFAULT '',
    nip_kepala_sekolah TEXT DEFAULT '',
    tahun_ajaran TEXT DEFAULT '2026/2027',
    semester TEXT DEFAULT 'Ganjil',
    jam_masuk_batas TEXT NOT NULL DEFAULT '07:15:00',
    daftar_rombel TEXT NOT NULL DEFAULT '',
    status_aktif INTEGER NOT NULL DEFAULT 1,
    kunci_absensi INTEGER NOT NULL DEFAULT 0,
    kunci_administrasi INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS profil_pengguna (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT REFERENCES sekolah(id) ON DELETE SET NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    nama_lengkap TEXT NOT NULL,
    nip TEXT DEFAULT '',
    role TEXT NOT NULL DEFAULT 'pendidik' CHECK (role IN ('superadmin', 'admin', 'kepsek', 'pendidik', 'humas', 'pengawas')),
    peran_guru TEXT NOT NULL DEFAULT 'Guru Kelas',
    kelas_pengampu TEXT DEFAULT '',
    mapel_pengampu TEXT DEFAULT '',
    wali_kelas_rombel TEXT NOT NULL DEFAULT '',
    mode_kurikulum TEXT NOT NULL DEFAULT 'default' CHECK (mode_kurikulum IN ('default', 'hibrid', 'mandiri')),
    gemini_api_key TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Aktif' CHECK (status IN ('Aktif', 'Nonaktif')),
    kunci_absensi INTEGER NOT NULL DEFAULT 0,
    kunci_administrasi INTEGER NOT NULL DEFAULT 0,
    wilayah_kecamatan TEXT NOT NULL DEFAULT '',
    gdrive_refresh_token_enc TEXT NOT NULL DEFAULT '',
    gdrive_email TEXT NOT NULL DEFAULT '',
    gdrive_connected_at TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS siswa (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    kelas TEXT NOT NULL DEFAULT '7A',
    nisn TEXT NOT NULL,
    nipd TEXT DEFAULT '',
    nama_siswa TEXT NOT NULL,
    jk TEXT DEFAULT 'L' CHECK (jk IN ('L', 'P')),
    tempat_lahir TEXT DEFAULT '',
    tanggal_lahir TEXT DEFAULT '',
    nik TEXT DEFAULT '',
    agama TEXT DEFAULT 'Islam',
    alamat TEXT DEFAULT '',
    rt TEXT DEFAULT '',
    rw TEXT DEFAULT '',
    dusun TEXT DEFAULT '',
    kelurahan TEXT DEFAULT '',
    kecamatan TEXT DEFAULT '',
    kode_pos TEXT DEFAULT '',
    jenis_tinggal TEXT DEFAULT 'Bersama Orang Tua',
    transportasi TEXT DEFAULT 'Jalan Kaki',
    tinggi_badan REAL,
    berat_badan REAL,
    fase TEXT DEFAULT 'D',
    uid_rfid TEXT UNIQUE,
    pin_ortu TEXT DEFAULT '123456',
    izinkan_pwa INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'AKTIF' CHECK (status IN ('AKTIF', 'NONAKTIF', 'LULUS', 'PINDAH')),
    keterangan_mutasi TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(sekolah_id, nisn)
);

CREATE INDEX IF NOT EXISTS idx_siswa_sek_kls ON siswa(sekolah_id, kelas, status);
CREATE INDEX IF NOT EXISTS idx_siswa_uid ON siswa(uid_rfid);
CREATE INDEX IF NOT EXISTS idx_siswa_nisn ON siswa(nisn);

CREATE TABLE IF NOT EXISTS master_atp (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT REFERENCES sekolah(id) ON DELETE CASCADE,
    guru_id TEXT REFERENCES profil_pengguna(id) ON DELETE CASCADE,
    sumber_mode TEXT NOT NULL DEFAULT 'global' CHECK (sumber_mode IN ('global', 'hibrid', 'mandiri')),
    jenjang TEXT NOT NULL DEFAULT 'SMP',
    kelas TEXT NOT NULL,
    fase TEXT DEFAULT '',
    mata_pelajaran TEXT NOT NULL,
    bab TEXT NOT NULL DEFAULT '',
    topik TEXT NOT NULL DEFAULT '',
    materi TEXT NOT NULL DEFAULT '',
    kode_atp TEXT DEFAULT '',
    tp TEXT NOT NULL DEFAULT '',
    sub_topik TEXT NOT NULL DEFAULT '',
    atp TEXT NOT NULL DEFAULT '',
    urutan INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_master_atp_filter ON master_atp(sumber_mode, kelas, mata_pelajaran, urutan);

CREATE TABLE IF NOT EXISTS struktur_mapel (
    id TEXT PRIMARY KEY,
    kelas TEXT NOT NULL,
    mata_pelajaran TEXT NOT NULL,
    jp_intrakurikuler INTEGER NOT NULL DEFAULT 0,
    jp_kokurikuler INTEGER NOT NULL DEFAULT 0,
    urutan INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(kelas, mata_pelajaran)
);

CREATE TABLE IF NOT EXISTS pengumuman (
    id TEXT PRIMARY KEY,
    pembuat_id TEXT REFERENCES profil_pengguna(id) ON DELETE SET NULL,
    pembuat_role TEXT NOT NULL DEFAULT 'admin',
    sekolah_id TEXT REFERENCES sekolah(id) ON DELETE CASCADE,
    judul TEXT NOT NULL,
    isi TEXT NOT NULL,
    target_roles TEXT NOT NULL DEFAULT '["admin","pendidik","ortu"]',
    mode_tampil TEXT NOT NULL DEFAULT 'banner' CHECK (mode_tampil IN ('banner', 'lonceng')),
    aktif INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS presensi (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    siswa_id TEXT NOT NULL REFERENCES siswa(id) ON DELETE CASCADE,
    tanggal TEXT NOT NULL,
    kelas TEXT NOT NULL,
    mapel TEXT NOT NULL DEFAULT 'Tematik',
    status TEXT NOT NULL DEFAULT 'H',
    waktu_masuk TEXT,
    sumber_input TEXT DEFAULT 'Manual',
    keterangan TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(siswa_id, tanggal, mapel)
);

CREATE INDEX IF NOT EXISTS idx_presensi_sek_tgl ON presensi(sekolah_id, tanggal, kelas);

CREATE TABLE IF NOT EXISTS scan_rfid_terakhir (
    id INTEGER PRIMARY KEY DEFAULT 1,
    uid TEXT DEFAULT '',
    scanned_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO scan_rfid_terakhir (id, uid) VALUES (1, '');

CREATE TABLE IF NOT EXISTS hari_libur_absensi (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    tanggal TEXT NOT NULL,
    keterangan TEXT NOT NULL DEFAULT 'Libur / Kegiatan Sekolah',
    semua_kelas INTEGER NOT NULL DEFAULT 1,
    kelas_list TEXT NOT NULL DEFAULT '[]',
    dibuat_oleh TEXT REFERENCES profil_pengguna(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(sekolah_id, tanggal)
);

CREATE TABLE IF NOT EXISTS kalender_pendidikan (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT REFERENCES sekolah(id) ON DELETE CASCADE,
    tanggal_mulai TEXT NOT NULL,
    tanggal_selesai TEXT,
    judul TEXT NOT NULL,
    kategori TEXT NOT NULL DEFAULT 'Kegiatan Sekolah',
    keterangan TEXT DEFAULT '',
    dibuat_oleh TEXT REFERENCES profil_pengguna(id) ON DELETE SET NULL,
    pembuat_role TEXT NOT NULL DEFAULT 'superadmin',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS jurnal_mengajar (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    guru_id TEXT REFERENCES profil_pengguna(id) ON DELETE SET NULL,
    tanggal TEXT NOT NULL,
    kelas TEXT NOT NULL,
    jam_ke TEXT DEFAULT '1, 2',
    kategori TEXT DEFAULT 'Pembelajaran Inti',
    mapel TEXT DEFAULT '',
    bab TEXT DEFAULT '',
    topik TEXT DEFAULT '',
    materi TEXT DEFAULT '',
    tp TEXT DEFAULT '',
    sub_topik TEXT DEFAULT '',
    atp TEXT DEFAULT '',
    status_tuntas TEXT DEFAULT 'Tuntas',
    refleksi TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS catatan_siswa (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    siswa_id TEXT NOT NULL REFERENCES siswa(id) ON DELETE CASCADE,
    kelas TEXT NOT NULL,
    tanggal TEXT NOT NULL,
    kategori TEXT DEFAULT 'UMUM',
    bidang_bk TEXT DEFAULT 'Umum / Catatan Lain',
    catatan TEXT NOT NULL,
    tampil_ke_ortu INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS nilai_rapor (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    siswa_id TEXT NOT NULL REFERENCES siswa(id) ON DELETE CASCADE,
    kelas TEXT NOT NULL,
    mapel TEXT NOT NULL,
    uh_1 REAL, uh_2 REAL, uh_3 REAL, uh_4 REAL, uh_5 REAL,
    uh_6 REAL, uh_7 REAL, uh_8 REAL, uh_9 REAL, uh_10 REAL,
    uts_1 REAL, uts_2 REAL,
    uas_1 REAL, uas_2 REAL,
    nilai_raport_1 REAL,
    nilai_raport_2 REAL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(siswa_id, kelas, mapel)
);

CREATE TABLE IF NOT EXISTS konfigurasi_nilai (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    kelas TEXT NOT NULL,
    mapel TEXT NOT NULL,
    kkm REAL DEFAULT 75,
    bobot_uh REAL DEFAULT 50,
    bobot_uts REAL DEFAULT 25,
    bobot_uas REAL DEFAULT 25,
    rilis_json TEXT NOT NULL DEFAULT '{}',
    UNIQUE(sekolah_id, kelas, mapel)
);

CREATE TABLE IF NOT EXISTS master_eskul_kokurikuler (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    jenis TEXT NOT NULL DEFAULT 'Ekstrakurikuler',
    nama_kegiatan TEXT NOT NULL,
    pembina TEXT DEFAULT '',
    aktif INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS nilai_eskul_kokurikuler (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    siswa_id TEXT NOT NULL REFERENCES siswa(id) ON DELETE CASCADE,
    kegiatan_id TEXT NOT NULL REFERENCES master_eskul_kokurikuler(id) ON DELETE CASCADE,
    kelas TEXT NOT NULL,
    semester TEXT NOT NULL DEFAULT 'Ganjil',
    nilai REAL,
    predikat TEXT DEFAULT '',
    keterangan TEXT DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(siswa_id, kegiatan_id, kelas, semester)
);

CREATE TABLE IF NOT EXISTS arsip_administrasi_guru (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    guru_id TEXT NOT NULL REFERENCES profil_pengguna(id) ON DELETE CASCADE,
    kelompok TEXT NOT NULL,
    judul TEXT NOT NULL,
    kelas TEXT DEFAULT '',
    mapel TEXT DEFAULT '',
    materi TEXT DEFAULT '',
    drive_file_id TEXT DEFAULT '',
    drive_web_url TEXT DEFAULT '',
    konten_cadangan TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS arsip_tahunan (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    tahun_ajaran TEXT NOT NULL,
    diarsipkan_oleh TEXT,
    tipe_arsip TEXT DEFAULT 'Admin Sekolah',
    ringkasan TEXT NOT NULL DEFAULT '{}',
    data_snapshot TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cbt_bank_soal (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    guru_id TEXT NOT NULL REFERENCES profil_pengguna(id) ON DELETE CASCADE,
    nama_paket TEXT NOT NULL,
    mata_pelajaran TEXT NOT NULL,
    kelas TEXT NOT NULL DEFAULT '7',
    kategori TEXT NOT NULL DEFAULT 'UH',
    tahun_ajaran_asal TEXT NOT NULL DEFAULT '2026/2027',
    deskripsi TEXT DEFAULT '',
    mode_arab INTEGER NOT NULL DEFAULT 0,
    bagikan_ke_sekolah INTEGER NOT NULL DEFAULT 0,
    jumlah_soal INTEGER NOT NULL DEFAULT 0,
    soal_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cbt_paket_ujian (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    guru_id TEXT NOT NULL REFERENCES profil_pengguna(id) ON DELETE CASCADE,
    bank_soal_id TEXT REFERENCES cbt_bank_soal(id) ON DELETE SET NULL,
    kode_ujian TEXT NOT NULL,
    judul_ujian TEXT NOT NULL,
    mata_pelajaran TEXT NOT NULL,
    kategori TEXT NOT NULL DEFAULT 'UH',
    kelas TEXT NOT NULL DEFAULT '7A',
    durasi_menit INTEGER NOT NULL DEFAULT 60,
    pin_pengawas TEXT NOT NULL DEFAULT '123456',
    acak_soal INTEGER NOT NULL DEFAULT 1,
    acak_opsi INTEGER NOT NULL DEFAULT 0,
    tampilkan_nilai INTEGER NOT NULL DEFAULT 1,
    nilai_dirilis INTEGER NOT NULL DEFAULT 0,
    mode_arab INTEGER NOT NULL DEFAULT 0,
    versi_paket INTEGER NOT NULL DEFAULT 1,
    tahun_ajaran TEXT NOT NULL DEFAULT '2026/2027',
    status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('draft', 'aktif', 'selesai')),
    jumlah_soal INTEGER NOT NULL DEFAULT 0,
    soal_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(sekolah_id, kode_ujian)
);

CREATE TABLE IF NOT EXISTS cbt_peserta_status (
    id TEXT PRIMARY KEY,
    paket_id TEXT NOT NULL REFERENCES cbt_paket_ujian(id) ON DELETE CASCADE,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    nisn TEXT NOT NULL,
    nama_siswa TEXT NOT NULL,
    kelas TEXT NOT NULL,
    status_peserta TEXT NOT NULL DEFAULT 'unduh' CHECK (status_peserta IN ('unduh', 'selesai')),
    waktu_unduh TEXT NOT NULL DEFAULT (datetime('now')),
    perangkat_info TEXT DEFAULT '',
    UNIQUE(paket_id, nisn)
);

CREATE TABLE IF NOT EXISTS cbt_hasil_ujian (
    id TEXT PRIMARY KEY,
    paket_id TEXT NOT NULL REFERENCES cbt_paket_ujian(id) ON DELETE CASCADE,
    sekolah_id TEXT NOT NULL REFERENCES sekolah(id) ON DELETE CASCADE,
    nisn TEXT NOT NULL,
    nama_siswa TEXT NOT NULL,
    kelas TEXT NOT NULL,
    jawaban_json TEXT NOT NULL DEFAULT '{}',
    skor REAL NOT NULL DEFAULT 0,
    jumlah_benar INTEGER NOT NULL DEFAULT 0,
    jumlah_salah INTEGER NOT NULL DEFAULT 0,
    total_soal INTEGER NOT NULL DEFAULT 0,
    pelanggaran_keluar INTEGER NOT NULL DEFAULT 0,
    mode_offline_valid INTEGER NOT NULL DEFAULT 1,
    perangkat_info TEXT DEFAULT '',
    catatan_guru TEXT DEFAULT '',
    waktu_mulai TEXT,
    waktu_selesai TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(paket_id, nisn)
);

CREATE INDEX IF NOT EXISTS idx_cbt_hasil_paket ON cbt_hasil_ujian(paket_id, skor DESC);

CREATE INDEX IF NOT EXISTS idx_siswa_nipd ON siswa(nipd);
CREATE INDEX IF NOT EXISTS idx_siswa_status_sek ON siswa(status, sekolah_id);
CREATE INDEX IF NOT EXISTS idx_profil_role_sek ON profil_pengguna(role, sekolah_id);
CREATE INDEX IF NOT EXISTS idx_presensi_tgl_mapel_sek ON presensi(tanggal, mapel, sekolah_id);
CREATE INDEX IF NOT EXISTS idx_jurnal_sek_tgl ON jurnal_mengajar(sekolah_id, tanggal);
CREATE INDEX IF NOT EXISTS idx_cbt_paket_sek_status ON cbt_paket_ujian(sekolah_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cbt_paket_guru ON cbt_paket_ujian(guru_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cbt_bank_guru ON cbt_bank_soal(guru_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_cbt_hasil_nisn ON cbt_hasil_ujian(nisn);
CREATE INDEX IF NOT EXISTS idx_cbt_peserta_paket ON cbt_peserta_status(paket_id, nisn);

CREATE TABLE IF NOT EXISTS berita (
    id TEXT PRIMARY KEY,
    sekolah_id TEXT REFERENCES sekolah(id) ON DELETE CASCADE,
    penulis_id TEXT REFERENCES profil_pengguna(id) ON DELETE SET NULL,
    penulis_nama TEXT NOT NULL DEFAULT '',
    penulis_role TEXT NOT NULL DEFAULT 'humas',
    judul TEXT NOT NULL,
    ringkasan TEXT NOT NULL DEFAULT '',
    isi TEXT NOT NULL DEFAULT '',
    kategori TEXT NOT NULL DEFAULT 'Kegiatan Sekolah',
    foto_url TEXT NOT NULL DEFAULT '',
    foto_urls TEXT NOT NULL DEFAULT '[]',
    nama_siswa_prestasi TEXT NOT NULL DEFAULT '',
    nama_lomba TEXT NOT NULL DEFAULT '',
    tingkat_prestasi TEXT NOT NULL DEFAULT '',
    visibilitas TEXT NOT NULL DEFAULT 'publik' CHECK (visibilitas IN ('publik', 'internal')),
    is_hot INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'tayang' CHECK (status IN ('tayang', 'arsip')),
    tayang_sampai TEXT NOT NULL DEFAULT '',
    font_size INTEGER NOT NULL DEFAULT 16,
    views INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_berita_pub_hot ON berita(visibilitas, status, is_hot DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_berita_sek_vis ON berita(sekolah_id, visibilitas, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sekolah_kecamatan ON sekolah(kecamatan, status_aktif);

CREATE TABLE IF NOT EXISTS perpustakaan_ebook (
    id TEXT PRIMARY KEY,
    judul TEXT NOT NULL,
    penulis TEXT NOT NULL DEFAULT '',
    deskripsi TEXT NOT NULL DEFAULT '',
    kategori TEXT NOT NULL DEFAULT 'Buku Pelajaran',
    jenjang TEXT NOT NULL DEFAULT 'SD' CHECK (jenjang IN ('SD', 'SMP', 'SEMUA')),
    kelas_target TEXT NOT NULL DEFAULT 'SEMUA',
    audiens TEXT NOT NULL DEFAULT 'semua' CHECK (audiens IN ('semua', 'guru', 'ortu')),
    pdf_url TEXT NOT NULL,
    cover_url TEXT NOT NULL DEFAULT '',
    views INTEGER NOT NULL DEFAULT 0,
    aktif INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_perpus_filter ON perpustakaan_ebook(aktif, jenjang, audiens, created_at DESC);
