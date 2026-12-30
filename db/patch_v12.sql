CREATE TABLE IF NOT EXISTS app_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kategori TEXT NOT NULL DEFAULT 'siklus_hidup',
    judul TEXT NOT NULL,
    deskripsi TEXT,
    url TEXT NOT NULL,
    urutan INTEGER NOT NULL DEFAULT 1,
    aktif INTEGER NOT NULL DEFAULT 1,
    updated_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_app_links_kat ON app_links(kategori, aktif, urutan);
