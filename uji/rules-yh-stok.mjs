import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing'
import { readFileSync } from 'fs'
import { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, getDocs, serverTimestamp, arrayUnion, increment, Timestamp, writeBatch } from 'firebase/firestore'

let gagal = 0, lulus = 0
async function cek(nama, harap, p) {
  try { await (harap ? assertSucceeds(p) : assertFails(p)); lulus++ }
  catch (e) { gagal++; console.log('✗', nama, '— harap', harap ? 'BOLEH' : 'DITOLAK', '|', e.message?.slice(0, 120)) }
}

// ───────── YH ─────────
{
  const env = await initializeTestEnvironment({ projectId: 'yh-uji', firestore: { rules: readFileSync(process.argv[2], 'utf8'), host: '127.0.0.1', port: 8089 } })
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore()
    await setDoc(doc(d, 'config/settings'), { kain: [{ nama: 'A' }], items: [{ nama: 'X', upah: 1000 }], penjahit: ['P1'] })
    await setDoc(doc(d, 'config/stok'), { 'KAOS||M': 5 })
    await setDoc(doc(d, 'config/modal_data'), { X: { harga_jual: 1 } })
    await setDoc(doc(d, 'config/katalog_kain'), { jenis: [] })
    await setDoc(doc(d, 'katalog_foto/UNIONE__001'), { foto: 'data:' })
    await setDoc(doc(d, 'transaksi/milikStaf'), { type: 'jahit', createdBy: 'staf1', createdAt: Timestamp.now() })
    await setDoc(doc(d, 'transaksi/lama'), { type: 'jahit', createdBy: 'staf1', createdAt: Timestamp.fromMillis(Date.now() - 3 * 86400000) })
    await setDoc(doc(d, 'transaksi/orangLain'), { type: 'jahit', createdBy: 'staf2', createdAt: Timestamp.now() })
    await setDoc(doc(d, 'pembayaran/p1'), { status: 'pending', jumlah: 1 })
    await setDoc(doc(d, 'kasbon/k1'), { status: 'pending', jumlah: 1 })
    await setDoc(doc(d, 'koreksi_usulan/u1'), { status: 'pending' })
    await setDoc(doc(d, 'qc/q1'), { status: 'menunggu' })
    await setDoc(doc(d, 'users/x'), { email: 'a' })
  })
  const publik = env.unauthenticatedContext().firestore()
  const penjahit = env.authenticatedContext('pj1', { yh: true, role: 'penjahit' }).firestore()
  const staf = env.authenticatedContext('staf1', { yh: true, role: 'staff', owner: false }).firestore()
  const admin = env.authenticatedContext('adm1', { yh: true, role: 'admin', owner: false }).firestore()
  const owner = env.authenticatedContext('own1', { yh: true, role: 'admin', owner: true }).firestore()
  const anonim = env.authenticatedContext('anon', {}).firestore()

  await cek('publik baca transaksi', false, getDoc(doc(publik, 'transaksi/milikStaf')))
  await cek('publik baca katalog_kain', true, getDoc(doc(publik, 'config/katalog_kain')))
  await cek('publik baca 1 foto', true, getDoc(doc(publik, 'katalog_foto/UNIONE__001')))
  await cek('publik daftar foto', false, getDocs(collection(publik, 'katalog_foto')))
  await cek('publik baca settings', false, getDoc(doc(publik, 'config/settings')))
  await cek('anonim baca transaksi', false, getDoc(doc(anonim, 'transaksi/milikStaf')))
  await cek('penjahit baca transaksi', false, getDoc(doc(penjahit, 'transaksi/milikStaf')))
  await cek('penjahit baca settings', false, getDoc(doc(penjahit, 'config/settings')))
  await cek('penjahit tulis qc', false, setDoc(doc(penjahit, 'qc/baru'), { a: 1 }))

  // staf: pekerjaan harian
  await cek('staf baca settings', true, getDoc(doc(staf, 'config/settings')))
  await cek('staf daftar transaksi', true, getDocs(collection(staf, 'transaksi')))
  await cek('staf tambah transaksi', true, addDoc(collection(staf, 'transaksi'), { type: 'gunting', createdBy: 'staf1', createdAt: serverTimestamp() }))
  await cek('staf ubah keterangan transaksi', true, updateDoc(doc(staf, 'transaksi/orangLain'), { keterangan: 'x' }))
  await cek('staf increment stok', true, setDoc(doc(staf, 'config/stok'), { 'KAOS||M': increment(-1) }, { merge: true }))
  await cek('staf tambah nama kain (arrayUnion)', true, updateDoc(doc(staf, 'config/settings'), { kain: arrayUnion({ nama: 'B' }) }))
  await cek('staf ubah upah di settings', false, updateDoc(doc(staf, 'config/settings'), { items: [{ nama: 'X', upah: 9999 }] }))
  await cek('staf tulis ulang seluruh settings', false, setDoc(doc(staf, 'config/settings'), { kain: [], items: [], penjahit: [] }))
  await cek('staf tulis modal_data', false, setDoc(doc(staf, 'config/modal_data'), { X: 1 }))
  await cek('staf ajukan pembayaran pending', true, addDoc(collection(staf, 'pembayaran'), { status: 'pending', jumlah: 5 }))
  await cek('staf buat pembayaran verified', false, addDoc(collection(staf, 'pembayaran'), { status: 'verified', jumlah: 5 }))
  await cek('staf verifikasi pembayaran', false, updateDoc(doc(staf, 'pembayaran/p1'), { status: 'verified' }))
  await cek('staf hapus pembayaran', false, deleteDoc(doc(staf, 'pembayaran/p1')))
  await cek('staf ajukan kasbon pending', true, addDoc(collection(staf, 'kasbon'), { status: 'pending', jumlah: 5 }))
  await cek('staf setujui kasbon', false, updateDoc(doc(staf, 'kasbon/k1'), { status: 'verified' }))
  await cek('staf ajukan koreksi', true, addDoc(collection(staf, 'koreksi_usulan'), { status: 'pending' }))
  await cek('staf setujui koreksi', false, updateDoc(doc(staf, 'koreksi_usulan/u1'), { status: 'disetujui' }))
  await cek('staf koreksi stok langsung', false, addDoc(collection(staf, 'koreksi_stok'), { a: 1 }))
  await cek('staf hapus transaksi sendiri hari ini', true, deleteDoc(doc(staf, 'transaksi/milikStaf')))
  await cek('staf hapus transaksi lama', false, deleteDoc(doc(staf, 'transaksi/lama')))
  await cek('staf hapus transaksi orang lain', false, deleteDoc(doc(staf, 'transaksi/orangLain')))
  await cek('staf hapus qc', false, deleteDoc(doc(staf, 'qc/q1')))
  await cek('staf tambah hapus_log', true, addDoc(collection(staf, 'hapus_log'), { col: 'transaksi' }))
  await cek('staf ubah qc', true, updateDoc(doc(staf, 'qc/q1'), { catatan: 'x' }))
  await cek('staf hapus foto katalog', false, deleteDoc(doc(staf, 'katalog_foto/UNIONE__001')))
  await cek('staf simpan katalog', true, setDoc(doc(staf, 'config/katalog_kain'), { jenis: [{ nama: 'A' }] }))
  await cek('staf baca users lama', false, getDoc(doc(staf, 'users/x')))
  // batch hapus staf = stok + hapus_log + transaksi (seperti hapusDenganBalik)
  await env.withSecurityRulesDisabled(async c => setDoc(doc(c.firestore(), 'transaksi/milikStaf2'), { createdBy: 'staf1', createdAt: Timestamp.now() }))
  { const b = writeBatch(staf); b.set(doc(collection(staf, 'hapus_log')), { col: 'transaksi' }); b.delete(doc(staf, 'transaksi/milikStaf2')); b.set(doc(staf, 'config/stok_jahitan'), { P1: { 'KAOS||M': increment(1) } }, { merge: true })
    await cek('staf batch hapus+balik stok', true, b.commit()) }

  // admin
  await cek('admin verifikasi pembayaran', true, updateDoc(doc(admin, 'pembayaran/p1'), { status: 'verified' }))
  await cek('admin putus kasbon', true, updateDoc(doc(admin, 'kasbon/k1'), { status: 'verified' }))
  await cek('admin simpan settings', true, setDoc(doc(admin, 'config/settings'), { kain: [], items: [{ nama: 'X', upah: 2000 }], penjahit: [] }))
  await cek('admin simpan modal_data', true, setDoc(doc(admin, 'config/modal_data'), { X: 2 }))
  await cek('admin koreksi stok (opname)', true, addDoc(collection(admin, 'koreksi_stok'), { a: 1 }))
  await cek('admin hapus qc', true, deleteDoc(doc(admin, 'qc/q1')))
  await cek('admin hapus transaksi lama', true, deleteDoc(doc(admin, 'transaksi/lama')))
  await cek('admin (bukan owner) setujui koreksi', false, updateDoc(doc(admin, 'koreksi_usulan/u1'), { status: 'disetujui' }))
  await cek('admin (bukan owner) hapus foto katalog', false, deleteDoc(doc(admin, 'katalog_foto/UNIONE__001')))
  // owner
  await cek('owner setujui koreksi', true, updateDoc(doc(owner, 'koreksi_usulan/u1'), { status: 'disetujui' }))
  await cek('owner hapus foto katalog', true, deleteDoc(doc(owner, 'katalog_foto/UNIONE__001')))
  await env.cleanup()
}

// ───────── STOK ─────────
{
  const env = await initializeTestEnvironment({ projectId: 'stok-uji', firestore: { rules: readFileSync(process.argv[3], 'utf8'), host: '127.0.0.1', port: 8089 } })
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore()
    await setDoc(doc(d, 'products/SKU1'), { name: 'A', stock_qty_toko: 1 })
    await setDoc(doc(d, 'opname/o1'), { status: 'menunggu' })
    await setDoc(doc(d, 'nota/n1'), { supplier: 'S' })
    await setDoc(doc(d, 'nota/n2'), { supplier: 'S' })
  })
  const publik = env.unauthenticatedContext().firestore()
  const yhToken = env.authenticatedContext('x', { yh: true, role: 'admin' }).firestore()
  const staf = env.authenticatedContext('s', { stok: true, owner: false }).firestore()
  const owner = env.authenticatedContext('o', { stok: true, owner: true }).firestore()
  await cek('stok publik baca', false, getDoc(doc(publik, 'products/SKU1')))
  await cek('stok token YH baca', false, getDoc(doc(yhToken, 'products/SKU1')))
  await cek('stok staf baca produk', true, getDocs(collection(staf, 'products')))
  await cek('stok staf ubah produk', true, updateDoc(doc(staf, 'products/SKU1'), { stock_qty_toko: 3 }))
  await cek('stok staf kirim opname', true, addDoc(collection(staf, 'opname'), { status: 'menunggu' }))
  await cek('stok staf opname langsung disetujui', false, addDoc(collection(staf, 'opname'), { status: 'disetujui' }))
  await cek('stok staf setujui opname', false, updateDoc(doc(staf, 'opname/o1'), { status: 'disetujui' }))
  await cek('stok staf tambah nota', true, addDoc(collection(staf, 'nota'), { supplier: 'S' }))
  await cek('stok staf hapus nota', false, deleteDoc(doc(staf, 'nota/n1')))
  await cek('stok staf baca arsip nota', false, getDocs(collection(staf, 'nota_dihapus')))
  await cek('stok owner setujui opname', true, updateDoc(doc(owner, 'opname/o1'), { status: 'disetujui' }))
  { const b = writeBatch(owner); b.set(doc(owner, 'nota_dihapus/n2'), { supplier: 'S' }); b.delete(doc(owner, 'nota/n2')); await cek('stok owner bersihkan nota dobel', true, b.commit()) }
  await env.cleanup()
}
console.log(`\nLULUS ${lulus}, GAGAL ${gagal}`)
process.exit(gagal ? 1 : 0)
