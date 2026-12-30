INSERT OR IGNORE INTO desa (id, kode_desa, nama_desa, aktif, nama_bidan_pj, no_wa_bidan) VALUES
(1,  '3209122001', 'Beber',        0, 'Bidan Desa Beber',          '081200000001'),
(2,  '3209122002', 'Ciawigajah',   1, 'Bella Lutviani, A.Md.Keb',  '081234567890'),
(3,  '3209122003', 'Cikancas',     0, 'Bidan Desa Cikancas',       '081200000003'),
(4,  '3209122004', 'Cipinang',     0, 'Bidan Desa Cipinang',       '081200000004'),
(5,  '3209122005', 'Halimpu',      0, 'Bidan Desa Halimpu',        '081200000005'),
(6,  '3209122006', 'Kondangsari',  0, 'Bidan Desa Kondangsari',    '081200000006'),
(7,  '3209122007', 'Patapan',      0, 'Bidan Desa Patapan',        '081200000007'),
(8,  '3209122008', 'Sindanghayu',  0, 'Bidan Desa Sindanghayu',    '081200000008'),
(9,  '3209122009', 'Sindangkasih', 0, 'Bidan Desa Sindangkasih',   '081200000009'),
(10, '3209122010', 'Wanayasa',     0, 'Bidan Desa Wanayasa',       '081200000010');
INSERT OR IGNORE INTO posyandu (id, desa_id, nama_posyandu, dusun, jadwal_rutin, nama_kader_pj, no_wa_kader, status_aktif) VALUES
(1, 2, 'ANGGREK',    'Blok 1', 'Tanggal 5 setiap bulan',  'Kader Anggrek',    '081311112221', 1),
(2, 2, 'DAHLIA',     'Blok 2', 'Tanggal 8 setiap bulan',  'Kader Dahlia',     '081311112222', 1),
(3, 2, 'MAWAR',      'Blok 3', 'Tanggal 10 setiap bulan', 'Kader Mawar',      '081311112223', 1),
(4, 2, 'MELATI',     'Blok 4', 'Tanggal 12 setiap bulan', 'Kader Melati',     '081311112224', 1),
(5, 2, 'NUSA INDAH', 'Blok 5', 'Tanggal 15 setiap bulan', 'Kader Nusa Indah', '081311112225', 1),
(6, 2, 'ROSE',       'Blok 6', 'Tanggal 18 setiap bulan', 'Kader Rose',       '081311112226', 1);
INSERT OR IGNORE INTO users (id, username, no_hp, nama_lengkap, password_hash, role, desa_id, posyandu_id, status_aktif) VALUES
(1, 'superadmin',     '081100000001', 'Super Admin',                  'plain:admin12345', 'super_admin',       NULL, NULL, 1),
(2, 'koordinator',    '081100000002', 'Bidan Koordinator Puskesmas',  'plain:abc12345',   'bidan_koordinator', NULL, NULL, 1),
(3, 'bidanciawigajah','081234567890', 'Bella Lutviani, A.Md.Keb',     'plain:abc12345',   'bidan_desa',        2,    NULL, 1),
(4, 'kaderanggrek',   '081311112221', 'Kader Posyandu Anggrek',       'plain:abc12345',   'kader_posyandu',    2,    1,    1),
(5, 'kaderdahlia',    '081311112222', 'Kader Posyandu Dahlia',        'plain:abc12345',   'kader_posyandu',    2,    2,    1);
