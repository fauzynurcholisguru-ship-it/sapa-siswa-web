INSERT OR IGNORE INTO profil_pengguna (
    id, sekolah_id, email, password_hash, nama_lengkap, nip, role, peran_guru, kelas_pengampu, mapel_pengampu, wali_kelas_rombel, status
) VALUES (
    'sa-0000-0000-0000-000000000001', NULL, 'superadmin@sapasiswa.id', 'pbkdf2$100000$7361706173697377613230323673616c$4c7cea48193bbc7d5a0dd8db7c337094bd5e2fe5a9ad87f2c5df273f7e0474fe',
    'Super Admin SAPA SISWA', '', 'superadmin', 'Super Admin', '', '', '', 'Aktif'
);
