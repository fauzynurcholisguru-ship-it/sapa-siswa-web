-- ============================================================================
-- SAPA SISWA v3.0 — DATA AWAL CLOUDFLARE D1 (SD/MI & SMP/MTs + SUPER ADMIN)
-- Login Super Admin Awal: superadmin@sapasiswa.id | Password: admin12345
-- (Segera ubah email & password setelah login di menu Pengaturan Akun!)
-- ============================================================================

INSERT OR IGNORE INTO profil_pengguna (
    id, sekolah_id, email, password_hash, nama_lengkap, nip, role, peran_guru, kelas_pengampu, mapel_pengampu, wali_kelas_rombel, status
) VALUES (
    'sa-0000-0000-0000-000000000001', NULL, 'superadmin@sapasiswa.id', 'pbkdf2$100000$7361706173697377613230323673616c$4c7cea48193bbc7d5a0dd8db7c337094bd5e2fe5a9ad87f2c5df273f7e0474fe',
    'Super Admin SAPA SISWA', '', 'superadmin', 'Super Admin', '', '', '', 'Aktif'
);

-- Contoh 1 Sekolah SD (CBT Otomatis Disembunyikan) & 1 Sekolah SMP/MTs (CBT Aktif)
INSERT OR IGNORE INTO sekolah (id, npsn, nama_sekolah, jenjang, kecamatan, kabupaten) VALUES
('sek-sd-0001', '20214567', 'SD Negeri 2 Greged', 'SD', 'Kecamatan Greged', 'Kabupaten Cirebon'),
('sek-smp-0001', '20299001', 'MTs / SMP Negeri 1 Greged', 'SMP', 'Kecamatan Greged', 'Kabupaten Cirebon');

-- Struktur Mapel Baku SD (Kelas 1-6) & SMP/MTs (Kelas 7-9)
INSERT OR IGNORE INTO struktur_mapel (id, kelas, mata_pelajaran, jp_intrakurikuler, jp_kokurikuler, urutan) VALUES
('str-1-1','1','Pendidikan Agama Islam',3,1,1),('str-1-2','1','Pendidikan Pancasila',4,1,2),('str-1-3','1','Bahasa Indonesia',6,2,3),('str-1-4','1','Matematika',4,1,4),('str-1-5','1','PJOK',3,1,5),('str-1-6','1','Seni Budaya',3,1,6),
('str-3-1','3','Pendidikan Agama Islam',3,1,1),('str-3-2','3','Pendidikan Pancasila',4,1,2),('str-3-3','3','Bahasa Indonesia',6,1,3),('str-3-4','3','Matematika',5,1,4),('str-3-5','3','IPAS',5,1,5),('str-3-6','3','PJOK',3,1,6),('str-3-7','3','Bahasa Inggris',2,0,7),('str-3-8','3','Seni Budaya',3,1,8),
('str-7-1','7','Pendidikan Agama Islam / PAI',3,1,1),('str-7-2','7','Al-Qur''an Hadis (MTs)',2,0,2),('str-7-3','7','Akidah Akhlak (MTs)',2,0,3),('str-7-4','7','Fikih (MTs)',2,0,4),('str-7-5','7','Sejarah Kebudayaan Islam (MTs)',2,0,5),('str-7-6','7','Bahasa Arab (MTs)',3,0,6),('str-7-7','7','Pendidikan Pancasila',3,1,7),('str-7-8','7','Bahasa Indonesia',6,1,8),('str-7-9','7','Matematika',5,1,9),('str-7-10','7','Ilmu Pengetahuan Alam (IPA)',5,1,10),('str-7-11','7','Ilmu Pengetahuan Sosial (IPS)',4,1,11),('str-7-12','7','Bahasa Inggris',4,1,12),('str-7-13','7','PJOK',3,1,13),('str-7-14','7','Informatika',3,1,14),('str-7-15','7','Seni Budaya / Prakarya',3,1,15),('str-7-16','7','Bahasa Sunda',2,0,16),
('str-8-1','8','Matematika',5,1,1),('str-8-2','8','Ilmu Pengetahuan Alam (IPA)',5,1,2),('str-8-3','8','Bahasa Indonesia',6,1,3),('str-8-4','8','Bahasa Inggris',4,1,4),('str-8-5','8','Al-Qur''an Hadis (MTs)',2,0,5),('str-8-6','8','Bahasa Arab (MTs)',3,0,6),('str-8-7','8','Fikih (MTs)',2,0,7),('str-8-8','8','Informatika',3,1,8),
('str-9-1','9','Matematika',5,1,1),('str-9-2','9','Ilmu Pengetahuan Alam (IPA)',5,1,2),('str-9-3','9','Bahasa Indonesia',6,1,3),('str-9-4','9','Bahasa Inggris',4,1,4),('str-9-5','9','Al-Qur''an Hadis (MTs)',2,0,5),('str-9-6','9','Bahasa Arab (MTs)',3,0,6),('str-9-7','9','Fikih (MTs)',2,0,7),('str-9-8','9','Informatika',3,1,8);

-- Contoh Master Materi Global (SD Fase A-C & SMP/MTs Fase D)
INSERT OR IGNORE INTO master_atp (id, sekolah_id, guru_id, sumber_mode, jenjang, kelas, fase, mata_pelajaran, bab, topik, materi, tp, sub_topik, atp, urutan) VALUES
('atp-sd-3-1', NULL, NULL, 'global', 'SD', '3', 'B', 'Matematika', 'Bab 1', 'Perkalian & Pembagian', 'Perkalian & Pembagian', 'Menyelesaikan operasi hitung bilangan cacah sampai 1.000', 'Perkalian sebagai penjumlahan berulang', 'Perkalian sebagai penjumlahan berulang', 1),
('atp-sd-3-2', NULL, NULL, 'global', 'SD', '3', 'B', 'IPAS', 'Bab 1', 'Siklus Hidup Hewan', 'Siklus Hidup Hewan', 'Menganalisis siklus hidup dan metamorfosis hewan', 'Metamorfosis sempurna dan tidak sempurna', 'Metamorfosis sempurna dan tidak sempurna', 2),
('atp-smp-7-1', NULL, NULL, 'global', 'SMP', '7', 'D', 'Matematika', 'Bab 1', 'Bilangan Bulat & Aljabar', 'Bilangan Bulat & Aljabar', 'Menyelesaikan operasi bilangan bulat dan bentuk aljabar', 'Operasi campuran bilangan bulat & suku sejenis', 'Operasi campuran bilangan bulat & suku sejenis', 3),
('atp-smp-7-2', NULL, NULL, 'global', 'SMP', '7', 'D', 'Ilmu Pengetahuan Alam (IPA)', 'Bab 1', 'Pengukuran & Hakikat Sains', 'Pengukuran & Hakikat Sains', 'Melakukan pengukuran besaran pokok menggunakan alat ukur baku', 'Besaran pokok, satuan SI, dan jangka sorong', 'Besaran pokok, satuan SI, dan jangka sorong', 4),
('atp-smp-7-3', NULL, NULL, 'global', 'SMP', '7', 'D', 'Al-Qur''an Hadis (MTs)', 'Bab 1', 'Hukum Bacaan Mad Thabi''i', 'Hukum Bacaan Mad Thabi''i', 'Menganalisis dan mempraktikkan hukum bacaan Mad Thabi''i dalam Al-Qur''an', 'Huruf mad dan panjang bacaan 2 harakat', 'Huruf mad dan panjang bacaan 2 harakat', 5),
('atp-smp-7-4', NULL, NULL, 'global', 'SMP', '7', 'D', 'Bahasa Arab (MTs)', 'Bab 1', 'At-Ta''aruf (Perkenalan)', 'At-Ta''aruf (Perkenalan)', 'Memahami kosakata dan struktur kalimat Mubtada Khabar tentang perkenalan', 'Mufradat perkenalan dan dhamir munfashil', 'Mufradat perkenalan dan dhamir munfashil', 6),
('atp-smp-8-1', NULL, NULL, 'global', 'SMP', '8', 'D', 'Matematika', 'Bab 1', 'Teorema Pythagoras', 'Teorema Pythagoras', 'Menerapkan Teorema Pythagoras pada segitiga siku-siku', 'Tripel Pythagoras & jarak dua titik', 'Tripel Pythagoras & jarak dua titik', 7),
('atp-smp-9-1', NULL, NULL, 'global', 'SMP', '9', 'D', 'Ilmu Pengetahuan Alam (IPA)', 'Bab 1', 'Listrik Dinamis', 'Listrik Dinamis', 'Menganalisis rangkaian seri dan paralel berdasarkan Hukum Ohm', 'Hambatan pengganti dan daya listrik', 'Hambatan pengganti dan daya listrik', 8);
