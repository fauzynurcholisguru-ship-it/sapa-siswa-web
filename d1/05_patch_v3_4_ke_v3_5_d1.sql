ALTER TABLE profil_pengguna ADD COLUMN wilayah_kecamatan TEXT NOT NULL DEFAULT '';
ALTER TABLE profil_pengguna ADD COLUMN gdrive_refresh_token_enc TEXT NOT NULL DEFAULT '';
ALTER TABLE profil_pengguna ADD COLUMN gdrive_email TEXT NOT NULL DEFAULT '';
ALTER TABLE profil_pengguna ADD COLUMN gdrive_connected_at TEXT NOT NULL DEFAULT '';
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
    nama_siswa_prestasi TEXT NOT NULL DEFAULT '',
    nama_lomba TEXT NOT NULL DEFAULT '',
    tingkat_prestasi TEXT NOT NULL DEFAULT '',
    visibilitas TEXT NOT NULL DEFAULT 'publik' CHECK (visibilitas IN ('publik', 'internal')),
    is_hot INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'tayang' CHECK (status IN ('tayang', 'arsip')),
    views INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_berita_pub_hot ON berita(visibilitas, status, is_hot DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_berita_sek_vis ON berita(sekolah_id, visibilitas, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sekolah_kecamatan ON sekolah(kecamatan, status_aktif);
