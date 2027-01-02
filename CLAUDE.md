# Young Harmonis Production — Sistem Produksi

Aplikasi manajemen produksi konveksi untuk Young Harmoni. Single-file HTML + Firebase (no build step).

## Stack
- **Frontend**: Vanilla JS + CSS — satu file `index.html` (~2600+ baris)
- **Database**: Firebase Firestore (db `yh-sistem-produksi`)
- **Auth**: Firebase Auth, terhubung ke portal Harmoni (`harmoni-indonesia`) via `authDb` (Firebase instance kedua)
- **Storage**: Firebase Storage (butuh Blaze plan) — foto dikompresi dulu via Canvas API sebelum upload
- **Hosting**: GitHub Pages (`adhiitmuh.github.io/yh-sistem-produksi`)

## Struktur Firebase Collections
- `transaksi` — setor jahitan (`type:"jahit"`), setor guntingan (`type:"gunting"`), ambil jahitan (`type:"ambil"`)
- `kasbon`, `pembayaran` — keuangan penjahit
- `qc` — hasil QC & finishing
- `keluar` — stok keluar / pengiriman
- `kain_masuk`, `kain_ambil` — manajemen kain
- `alih_tugas` — pindah bahan antar penjahit
- `config/settings` — daftar penjahit, operator cutting, item, kain, nama konveksi
- `config/stok` — stok barang jadi (`nama||ukuran` → qty)
- `config/stok_guntingan` — stok per operator cutting
- `config/stok_jahitan` — stok per penjahit (bahan dipegang)
- `config/stok_kain` — stok kain per jenis
- `config/modal_data` — data modal & harga jual per item

## Auth Flow
1. User login via portal Harmoni (Firebase instance `authDb`)
2. App baca `users/{uid}.apps.yhk.akses` dan `.role`
3. Role `owner` di portal → `admin` di app; role lain baca `apps.yhk.role`

## Pola Koding
- Semua operasi Firestore lewat helper: `fsGet`, `fsSet`, `fsAdd`, `fsDel`, `fsAll`, `fsQuery`
- `fsAdd` otomatis stamp `createdAt` (server timestamp), `createdBy` (uid), `createdByNama` (nama user) — untuk audit trail
- Konfirmasi dialog: gunakan `confirm2(msg)` yang returns `Promise<boolean>` — JANGAN pakai `new Promise(r=>showConfirm(...,r))` tanpa set `cfmRejectCallback`
- Foto: selalu lewat `uploadFotos(files)` — sudah handle non-blocking dan kompresi otomatis. Photo bucket: `fF.j / g / a / qc / ke / by` (init di line ~896)
- Item blocks (jahit/gunting/ambil/keluar): class harus `.iblock`, ada input `.ibn` (nama), `.ibu` (upah), `.ibl` (lembar), ukuran via `.ukin`
- Penjahit vs Operator: `settings.penjahit[]` → select `j-pjt/a-pjt/kb-pjt/by-pjt/qc-pjt/at-dari/at-ke`; `settings.operator[]` → select `g-op/ka-op`
- Item master punya dua upah: `upah` (jahit) dan `upah_gunting` (cutting) — `acShow` otomatis pilih yang tepat berdasarkan `bid[0]==="g"`
- Render tags: `renderPjtTags()` untuk penjahit, `renderOpTags()` untuk operator — keduanya dipanggil setelah `loadSettings` dan `saveSettings`
- `mkDelBtn(col, docId, cbName)` — `cbName` adalah STRING nama fungsi global (bukan function reference) supaya inline handler aman. Contoh: `mkDelBtn("pembayaran", d._id, "loadRingkasan")`
- Field keterangan: `transaksi` pakai `keterangan`, sisanya (`kasbon`/`pembayaran`/`qc`/`keluar`/dst) pakai `ket`. JANGAN tertukar

## Bug History (sudah diperbaiki)
- `uploadFotos` blocking → sekarang non-blocking + kompresi Canvas
- `submitKeluar` baca `i.qty` padahal colK kirim `i.pcs` → stok tidak terkurangi → sudah fix
- `addGuntingFromKain` buat `.blk` bukan `.iblock` → item tidak tersimpan → sudah fix
- `addQCRow` div id `qcr-i` konflik dengan input reject → reject selalu 0 → sudah fix
- `addQCRow()` tanpa argumen → "undefined – undefined" → sekarang tampil form input
- `submitGunting` tidak simpan `totalUpah` & `colG` tidak isi `subtotal` → upah operator cutting selalu Rp 0 di Ringkasan → sudah fix + tombol Backfill di Pengaturan untuk data lama
- `fsAdd` tidak stamp `createdBy`/`createdByNama` (regressed dari 444c0fe) → panel Menunggu Verifikasi tampil "Diinput oleh: —" → sudah fix
- Hapus pembayaran/kasbon tidak trigger `loadRingkasan` → saldo stale → sudah fix (cb `"loadRingkasan"` di `mkDelBtn`)
- `mkDelBtn` cb pakai `Function.toString()` (inject seluruh body ke onclick) → fragile → refactor jadi string nama fungsi
- `delTx` cuma reload `loadStats`, tidak `loadRingkasan` → saldo stale setelah hapus dari Riwayat → sudah fix
- `showRingDetail` baca `d.keterangan` untuk kasbon/pembayaran (harusnya `d.ket`) → keterangan tidak tampil di modal detail → sudah fix

## Fitur Ringkasan & Profil (modal detail)
- Card di Ringkasan clickable → `showRingDetail(name)` buka modal `#ring-det-modal` dengan 4 stat + 3 list: transaksi (`rdet-tx`), kasbon (`rdet-kb`), pembayaran (`rdet-by`)
- `ringData` (map by name) — struktur: `{name, upah, kasbon, bayar, type, txList, kbList, byList}` di-cache dari `loadRingkasan`
- Setiap entri transaksi di modal punya tombol Edit (mini-modal `#etx-mo`, hanya tanggal + keterangan) & Hapus (`delTxFromRing`)
- Edit ringan (`editTxLite`) juga tersedia di halaman Riwayat (`loadRiwayat`) untuk hunt-and-fix pakai filter
- Formula saldo di Ringkasan: `saldo = upah - kasbon_netto - bayar_verified`
  - `upah` = sum(`transaksi.totalUpah`) semua entri
  - `kasbon_netto` = sum(`kasbon.jumlah`) − sum(`pembayaran.potong_kasbon`) dari entri VERIFIED
  - `bayar_verified` = sum(`pembayaran.jumlah` + `pembayaran.potong_kasbon`) dari entri VERIFIED
  - Pending pembayaran (`status==="pending"`) TIDAK dihitung — saldo baru berkurang saat admin verifikasi

## Fitur Potong Kasbon
- Form Pembayaran (`s-bayar`) punya field `by-pk` (Potong Kasbon) selain `by-jml` (Jumlah TF)
- Disimpan sebagai `pembayaran.potong_kasbon` (default 0)
- `showKasbonInfo()` tampilkan sisa kasbon aktif saat pilih penjahit
- `by-jml` dan `by-pk` pakai `text` + `inputmode="numeric"` dengan `fmtRpIn`/`parseRpIn` (auto thousand separator)

## Fitur Pending → Verifikasi Pembayaran
- Staff bisa catat pembayaran → status `pending`, WAJIB upload bukti TF (`fF.by`) kalau `jml>0`
- Admin catat pembayaran → langsung `verified`, dengan `verifiedBy` + `verifiedAt`
- Panel "⏳ Menunggu Verifikasi" (`#by-verifikasi-wrap`) muncul di atas history — admin lihat tombol Verifikasi/Tolak, staff lihat status baca-saja
- `verifikasiBayar(id)` — update doc `{status:"verified", verifiedBy, verifiedAt}` + reload Ringkasan
- `tolakBayar(id)` — hapus doc (aksi tidak reversible)
- `loadRingkasan` **skip** entri `status==="pending"` — saldo baru berkurang saat admin verifikasi
- Modal detail Ringkasan tampilkan badge `PENDING` (warna gold) untuk entri belum verified
- Backward compat: entri lama tanpa `status` field diperlakukan sebagai `verified`

## Fitur Usulan Kain Baru
- Link di bawah select `km-kain` → `usulkanKain()`. Admin: langsung tambah ke `settings.kain`. Staff: buat doc di collection `kain_usulan` (`{nama}` + stamp `createdByNama`)
- Panel `#kain-usulan-wrap` di halaman Kain Masuk (`loadKainUsulan()`): admin lihat tombol Setujui (`setujuiKain` → push ke `settings.kain` + hapus usulan) / Tolak (`tolakKain`); staff lihat status baca-saja

## Role Permissions
- `STAFF_DEL_ALLOW = ["transaksi"]` — staff hanya boleh hapus setoran (jahit/gunting/ambil), tidak boleh hapus `pembayaran`/`kasbon`/`qc`/`keluar`/`alih_tugas`/`kain_masuk`/`kain_ambil`
- Staff boleh edit ringan transaksi (tanggal + keterangan) via modal Ringkasan atau halaman Riwayat
- Staff boleh catat pembayaran (auto `pending`), tapi TIDAK boleh verifikasi/tolak
- Tombol Backfill Upah Gunting hanya untuk admin (via `applyRole` toggle `#backfill-card`)

## Deploy
Push ke `main` → otomatis live di GitHub Pages (biasanya 1-2 menit).

## Katalog Kain (fitur 2026-11)
- `config/katalog_kain` `{jenis:[{nama, ket, varian:[{kode, ket, hex, hal, adaFoto}]}], waCS}`; foto di `katalog_foto/{jenis__kode}`; data bawaan `katalog/*.json` (UNIONE, PASSUKA, VENOZA, ORLANDO, RIBSTOP).
- Nama kain di stok = `"JENIS KODE"` (mis. `UNIONE 714`); Kain Masuk wajib pilih dari katalog; opname di `opname_kain` → disetujui Admin → `koreksi_stok`.
- Ubah warna/keterangan/foto: konfirmasi + tercatat di `katalog_riwayat` (foto lama ikut disimpan); **hapus warna/foto & kembalikan hanya Owner** (`isOwner`).
- Cari warna dari foto: koreksi kertas putih di ruang linear, CIEDE2000, rata-rata 3 titik, wajib centang "cek ulang".
- Katalog publik untuk customer (tanpa stok): `custom-order-harmoni/katalog-kain.html` (`?merek=`, `?foto=1`), dibagikan lewat tombol "📤 Link katalog untuk customer".
- Link "📲 WA Adi untuk diisi" memakai deep link `#halaman?isi=upah|opname|usulan-kain|katalog|stok&item=…` (`settings.waAdmin`).

## Asal Angka Stok & Log Hapus (fitur 2026-11)
- Kartu di daftar "Pilih dari …" (Setor Guntingan `g`, Ambil Jahitan `a`, Setor Jahitan `j`) punya tombol **🔍 Asal** → modal `#asal-mo` (`bukaAsal(pre,item)`) dan tag umur "tertua sejak …" (`tandaiUmurPilihan`).
- `bukuAsal(pre, orang, src)` menyusun ulang saldo dari catatan: g = `kain_ambil`(+) − `transaksi gunting`; a = `gunting`(+) − `ambil` (semua operator); j = `ambil`(+) − `jahit` − `qc` ± `alih_tugas`; plus `koreksi_stok` (delta) & `hapus_log`.
- `sisaFIFO` membandingkan dengan angka di `config/stok_*`: selisih + = angka tanpa catatan (data lama / impor); sisa ditelusuri FIFO ke tanggal & penginput (`createdByNama`).
- Hapus transaksi/data (`delTx`, `delTxFromRing`, `delRecord`) kini dicatat dulu ke **`hapus_log`** `{col, docId, data, olehNama, tanggal}` lewat `catatHapus`. Hapus TIDAK mengembalikan stok (perilaku lama) — rincian menampilkan entri itu sebagai "DIHAPUS".
- Backup ikut menyertakan `koreksi_stok`, `hapus_log` & `koreksi_usulan`.

## Koreksi Stok dengan Persetujuan Owner (fitur 2026-11)
- Kartu Koreksi Stok (`#ks-card`) kini tampil untuk semua yang login. **Hanya Owner (`isOwner`) yang langsung mengubah stok** (`ksBolehLangsung`); selain Owner (Admin lain, CS, staff) → dokumen `koreksi_usulan` `{jenis, pemegang, kunci, dari, ke, alasan, fotos, status:'pending'|'disetujui'|'ditolak', diputusOleh, alasanTolak, angkaSaatDisetujui}`.
- Foto bukti (`fF.ks`, `#ks-fg/#ks-fi`) **wajib** untuk usulan, opsional untuk Owner. Setelah kirim usulan otomatis buka WA ke Pak Adi (deep link `#stok?isi=koreksi`).
- Panel `#ks-usulan` (`loadKoreksiUsulan`): Owner lihat semua yang menunggu + Setujui/Tolak; pengaju lihat usulannya sendiri + tombol "Ingatkan Pak Adi".
- `setujuiKoreksi` membaca ulang angka sekarang (peringatan bila berubah sejak diajukan), lalu `ksTerapkan` → set `config/stok_*` + `koreksi_stok` dengan `fotos`, `diajukanOleh`, `disetujuiOleh`, `usulanId`. Tolak wajib alasan (dokumen disimpan, tidak dihapus).

## Upah penjahit & operator gunting
- Upah operator gunting = **Setor Guntingan**; upah penjahit = **Setor Jahitan**. Ambil Jahitan hanya tanda penjahit membawa potongan.
- Data lama (sebelum `settings.upahSetorMulai`, default 2026-11-11) mencatat pekerjaan di Ambil Jahitan saja dan sudah dibayar dari situ → Ambil sebelum tanggal batas tetap berupah; sesudahnya tidak.
- `tandaiUpahAmbil(docs)` (dipanggil otomatis di `fsAll("transaksi")`) mengisi `_upah` per transaksi: Ambil lama dikurangi pcs yang dicatat lagi di Setor Jahitan (penjahit+item+ukuran, cocokkan ke Ambil terbaru s/d tanggal setor, order sama didahulukan). Semua total upah memakai `upahTx(d)`.
- Ringkasan (Admin): kotak "Cek upah dobel" + atur tanggal batas; Owner: "Nolkan stok jahitan lama" (stok_jahitan dari Ambil sebelum batas yang belum disetor → 0, dicatat di koreksi_stok). Pengaman langkah: `cekTersedia` menolak staff bila melebihi stok tahap sebelumnya (hanya Admin bisa memaksa dengan alasan).

## Hitung Stok Kain (opname) — pengaman selisih besar
- Selisih besar = ≥ 20 m atau ≥ 10% (min 5 m) (`selisihOpnameBesar`). Staff yang hitungnya jauh di atas sistem ditanya "ada kain datang belum dicatat?" → petugas gudang diarahkan ke form Kain Masuk; staff lain mengirim dengan tanda `dugaMasukTerlewat`.
- Admin menyetujui selisih besar wajib memilih: **Kain masuk terlewat** (form Kain Masuk terisi, harga/m wajib, opname ditandai `lewat:'kain_masuk'` + `kainMasukId`) atau **Koreksi** (alasan wajib, `koreksi_stok.tanpaHargaMeter`, `sumberKoreksi:'opname'`).
- Dashboard Modal → kartu "Kain bertambah tanpa harga" per bulan (koreksi stok naik + Kain Masuk tanpa harga/m).

## Nota Kain Masuk (wajib)
- Kain Masuk wajib `notaNo` + foto `nota` (dataURL ≤ ~700 KB, `fotoNota` maks 1400 px). Admin boleh simpan tanpa nota dengan alasan → `notaMenyusul`, ditandai di riwayat; unggah/ganti dari riwayat (`unggahNotaKM`, ganti = Admin, nota lama ke `kain_masuk_nota_lama`), jejak di `notaRiwayat`.
- Cek nota ganda (`cekNotaGanda`): nomor sama + kain sama → ditolak (Admin boleh dengan alasan `notaGandaAlasan`); foto mirip (dHash `notaSidik`, jarak ≤ 3) + kain sama → peringatan; nomor sama kain beda → info (satu nota berisi beberapa kain). Riwayat menampilkan jumlah tanpa nota & kemungkinan ganda.

## Hapus data = stok dibalik (`hapusDenganBalik`, `rencanaBalik`) — sejak Des 2026
- Semua tombol hapus (delTx, delTxFromRing, delRecord) lewat `hapusDenganBalik`: alasan wajib → `hapus_log.alasan` + `stokDibalik` (ringkasan).
- Gunting: guntingan operator −, kain kembali ke pegangan operator (`stok_ambil_kain`), sisa kain ditarik dari stok kain. Ditolak bila guntingan sudah diambil penjahit.
- Ambil jahitan: bahan penjahit −, guntingan kembali ke operator asal (`transaksi.dariOperator`, dicatat sejak Des 2026; data lama → operator terakhir yang menyetor item itu). Ditolak bila sudah disetor.
- Setor jahitan (qcWajib): antrean QC −, bahan kembali ke penjahit. Ditolak bila sudah di-QC; setoran lama tanpa QC tidak bisa dibalik otomatis.
- Pengambilan kain: pegangan operator −, meter kembali ke stok kain. Ditolak bila sudah disetor guntingan. Kain masuk: stok kain − (boleh minus + peringatan; tidak di-clamp ke 0).
- QC (disetujui): stok jadi −ok, antrean QC +ok+reject, reject "perbaiki" ditarik dari penjahit; ditolak bila barang jadi sudah keluar / reject sudah disetor ulang. QC menunggu/ditolak: tanpa efek stok. Stok Keluar: stok jadi kembali. Alih Tugas: bahan kembali ke penjahit asal (ditolak bila sudah disetor).
- Staff hanya boleh hapus transaksi input sendiri di hari yang sama; lainnya Admin. Kasbon/pembayaran: tanpa efek stok. Semua penghapusan baru punya `stokDibalik` (atau "tanpa efek stok").
- Riwayat → "Penghapusan lama perlu dicek" (Admin, `loadHapusLama`/`putusHapusLama`): hapus_log tanpa `stokDibalik`/`dicek` → ↩️ Pulihkan (doc dibuat lagi dengan id lama, stok tidak diubah, `dicek:'dipulihkan'`), 🔄 Balik stok (`rencanaBalik`, `dicek:'dibalik'`), ✓ Sudah beres (`dicek:'beres'`).
- "Asal angka stok" melewati hapus_log yang `stokDibalik` (efeknya sudah dibalik).

- Penghapusan = SATU batch (`simpanAtomik`): stok dibalik + `hapus_log` + doc dihapus; gagal → tidak ada yang berubah. `rencanaBalik` hanya menghitung (`stok:[{doc,pemegang,delta}]`, `ringkas`), tidak menulis. Stok Keluar `co_…`/`sumber:'custom-order'` tidak bisa dihapus dari YH (batalkan dari Custom Order). Staff tidak bisa hapus data lama tanpa `createdBy`/`createdAt`.

## Stok atomik (sejak 22 Des 2026) — WAJIB untuk semua perubahan stok
- Jangan pernah baca-lalu-`set` seluruh dokumen `config/stok*` (menimpa simpanan orang lain & potongan dari Worker Custom Order). Pakai `simpanAtomik({ tambah, ubah, hapus, stok })`: catatan + `FieldValue.increment` per kunci dalam satu batch. Helper: `deltaItems(items, ±1)`, `isiDelta`.
- Koreksi/opname: set satu kunci saja dengan merge (bukan seluruh doc). Opname = stok sekarang + (hitung − `o.sistem` saat dihitung), bukan set absolut.
- QC: `stokQC(d)` = efek stok QC (antrean −ok−reject, jadi +ok, reject perbaiki → penjahit). `cekKuotaQC`: lolos+reject ≤ masuk dan ≤ antrean `stok_setor` dikurangi QC lain yang menunggu (staff ditolak, Admin dengan alasan `lebihAntrean`). `putusQC` = transaksi (status harus 'menunggu') → tidak bisa disetujui dua kali. Baris QC manual hanya Admin.
- Stok Keluar: nama/ukuran harus ada di `config/stok` (dicocokkan tanpa beda huruf/spasi), `cekTersedia`, tujuan wajib.

## Uang (sejak 22 Des 2026)
- SATU rumus saldo: `hitungSaldo(tx, kb, by, pt)` → saldo = upah − potongan_upah − pembayaran sah (TF + potong kasbon) − kasbon aktif. Kasbon/pembayaran `pending`/`ditolak` tidak dihitung. Dipakai Ringkasan, Progres, Pembayaran, Cek dobel — jangan buat rumus lain.
- Kasbon staff → `status:'pending'`, Admin `putusKasbon` (verified/ditolak + alasan). Pembayaran ditolak tidak dihapus: `status:'ditolak'`, `alasanTolak`. Bayar: cek dobel (penjahit+jumlah ±3 hari) & potong kasbon ≤ kasbon aktif.
- Upah staff selalu dari Daftar Item & Upah (`upahResmi`), angka di layar diabaikan. Isi upah massal hanya mengisi yang Rp 0, dengan `riwayatEdit`.
- Ambil Jahitan berupah hanya bila tanggal DAN tanggal input (`createdAt`) sebelum `upahSetorMulai`.
- Ubah tanggal transaksi: hanya Admin, alasan wajib, `riwayatEdit` (arrayUnion). Staff hanya keterangan.
- `jagaSimpan` membungkus semua fungsi simpan: tanggal wajar (`salahTanggal`: tahun 20xx, tidak > besok, staff ≥ hari ini −7) dan tidak bisa diproses dobel. Fungsi simpan baru → daftarkan di `pasangPenjagaSimpan`.

## Keamanan tampilan
- Semua teks dari input staff yang masuk HTML (innerHTML, `confirm2`, `showConfirm`) wajib `escH(...)`. `toast`/`showAlert` memakai textContent (tanpa escH). Foto di `fotoThumb` hanya `data:image/` atau `https://`.
- Fungsi khusus Admin mengecek `role` sendiri (jangan hanya disembunyikan di menu). Logout juga `firebase.auth().signOut()` (sesi data YH).
- Rules Firestore YH (`firestore.rules`, sejak 2 Jan 2027; tempel manual di Console, tanpa CI). Token Worker `/yh/token` berklaim `yh`, `role` (admin|staff|penjahit; Owner Portal = admin) dan `owner`. Penjahit: tanpa akses database. Staf: baca/tambah/ubah umum; `pembayaran`/`kasbon` hanya buat `status:'pending'` (verifikasi/hapus Admin); `config/settings` hanya Admin kecuali menambah `kain` (arrayUnion, `pastikanNamaKain`); `config/modal_data`, `koreksi_stok` Admin; `koreksi_usulan` diputus Owner; hapus data umum Admin, `transaksi` milik sendiri < 1 hari; hapus `katalog_foto` Owner; publik hanya `get` `config/katalog_kain` & `katalog_foto/{id}`. **Uji dulu sebelum tempel**: `uji/rules-yh-stok.mjs` (emulator Firestore + @firebase/rules-unit-testing; butuh Java — JDK portabel di scratchpad cukup). Fitur baru yang menulis koleksi/field baru → cek rules.

## Staff tidak melihat uang & hitung kain buta (keputusan Owner 22 Des 2026)
- `body.staf` (bukan Admin) → `.uang` disembunyikan (CSS) + isian upah (`.ibu`) disembunyikan. Uang baru di layar → beri class `uang` atau cek `role === "admin"`.
- Staff: menu & halaman Ringkasan tidak ada (go() mengalihkan) KECUALI petugas dengan izin `ringkasan` (Pengaturan → Petugas Gudang, centang "Lihat Ringkasan"; `bolehRingkasan()`; data lama tanpa izin = tidak); Progres tanpa upah/saldo; Kasbon/Pembayaran hanya catatan yang dibuat sendiri (`createdBy === uid`); tanpa sisa kasbon orang; harga kain/m & total Kain Masuk, biaya kain di Lacak Order hanya Admin; peringatan "upah siap dibayar" hanya Admin.
- Hitung buta: staff tidak melihat angka stok kain sistem — kotak Stok Kain kosong, Katalog "Ada stok/Stok habis", koreksi kain tanpa "sekarang", daftar opname tanpa sistem/selisih, pesan kain kurang tanpa angka (`cekTersedia` satuan meter).

## Alur bersambung KETAT (keputusan Owner 22 Des 2026)
- Tahap sebelumnya tidak ada / kurang → TIDAK bisa disimpan: Kain Masuk → Pengambilan Kain (stok kain) → Setor Guntingan (kain dipegang operator) → Ambil Jahitan (stok guntingan) → Setor Jahitan (bahan dipegang penjahit) → QC (antrean setoran) → Stok Keluar (stok jadi). Berlaku untuk staff DAN Admin.
- Hanya Owner (`isOwner` = portal role 'owner', Pak Adi) boleh tetap menyimpan dengan alasan (`lebihStok` / `lebihAntrean`), juga menghapus Kain Masuk yang kainnya sudah terpakai (stok minus + peringatan). Selain Owner: perbaiki sumbernya (Kain Masuk + nota, hapus input salah, Koreksi Stok).

## Warna & kontras (22 Des 2026)
- Teks di atas latar aksen pakai variabel tema, jangan hardcode: `var(--on-a)` di atas `--a`/`--bl`, `var(--on-g)` di atas `--g`, `--gold-bg` + `--on-gold` untuk tombol peringatan, `var(--warn)` untuk oranye "menunggu". Latar kartu `var(--s)` (bukan `--s1`, tidak ada). Tombol WhatsApp `#15803d` + putih.
- Sebelum push perubahan tampilan: jalankan pemindai kontras (Playwright, kedua tema, semua halaman; batas 3:1).

## Petugas & Tugas, peran Penjahit, Order Baju (29 Des 2026)
- `IZIN_GUDANG` kini juga `gunting`, `ambil`, `jahit`, `qc`, `keluar` (`IZIN_TUGAS`). Selama belum ada petugas di `settings.gudang` yang dicentang untuk tugas itu → semua staff boleh (perilaku lama); begitu ada → hanya petugas itu + Admin (`petugasTugas`, `bolehGudang`). Petugas lama tanpa `izin` = `IZIN_LAMA` (kainMasuk, ambilKain, bahan) saja. Kartu form tiap halaman `.khusus-gudang[data-izin]` + info `.khusus-gudang-info` (nama petugas di `.nama-petugas`); `submitGunting/Ambil/Jahit/QC/Keluar` juga mengecek.
- Peran Portal `apps.yhk.role = 'penjahit'` → `role = 'penjahit'` di app: hanya halaman 👕 Order Baju (`go()` mengalihkan, `body.penjahit-saja` menyembunyikan menu lain), `bolehGudang` selalu false. Worker: `authYh(req, env, baca)` menolak penjahit di endpoint tulis (hanya `/yh/orders` & `/yh/token` baca=true).
- 👕 Order Baju (`s-order`, `loadOrderBaju`/`renderOrderBaju`): order Konveksi berjalan dari Worker `/yh/orders` — sekarang ikut `designFiles` (https), `notes` & item `varian/ukuran/namaCustom/notes` (nomor HP disamarkan, tanpa harga/kontak). Gambar → `openLb`, PDF → tautan.
- Penjahit dikunci juga di rules (`token.role != 'penjahit'` → tidak bisa baca/tulis database YH); `loadAll` untuk penjahit langsung ke Order Baju tanpa membaca Firestore (data order dari Worker). Pembatasan staff vs Admin masih di sisi aplikasi.

## 🕵️ Audit — kerja tanpa order (khusus Owner)
Menu `#audit` (`.hanya-owner`, `go()` mengalihkan non-Owner). `loadAudit()` membaca `kain_ambil`, `transaksi` (gunting/ambil/jahit) & `keluar` dalam rentang tanggal:
catatan tanpa `orderId` (tanda "Untuk stok" bila `order==='STOK'`, selain itu "Tanpa order"), Stok Keluar manual (bukan `sumber:'custom-order'`/`co_*`),
dirangkum per pencatat (`createdByNama`) & per orang; plus order CO berjalan yang guntingan/setor jahitnya > `totalQty`×1,05. Ekspor Excel `auditExcel()`. Hanya membaca.
