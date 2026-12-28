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
