const $ = id => document.getElementById(id);
let run = 0, tt;
function show(v) {
  ['home','form','load','out'].forEach(i => $(i).hidden = i !== v);
  scrollTo(0, 0);
}
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
  run++;
  if (b.dataset.go === 'form') $('f').reset();
  show(b.dataset.go);
});
function toast(t) {
  clearTimeout(tt);
  $('toast').textContent = t;
  $('toast').hidden = false;
  tt = setTimeout(() => $('toast').hidden = true, 3000);
}
$('shot').onchange = () => { if ($('shot').files.length) toast('Screenshot ditambahkan.'); };
const rules = [
  [/(?<!(jangan|tidak perlu) (kasih |kirim |berikan |share )?(kode )?)\b(otp|pin|password|kode verifikasi)\b|\.apk|klik (link|tautan)/, 3, 'Ada permintaan kode rahasia, file APK, atau klik tautan.'],
  [/(biaya|uang|bayar) (admin tambahan|asuransi|bea ?cukai|pajak|aktivasi|pencairan|jaminan|tambahan)|transfer lagi|(refund|pengembalian).{0,40}transfer/, 3, 'Diminta membayar biaya tambahan atau transfer lagi.'],
  [/sekarang|segera|buruan|cepetan|hangus|hari ini (saja|aja)|(tinggal|sisa) (satu|1)|slot terbatas|siapa cepat/, 2, 'Penjual mendesak agar kamu cepat membayar.'],
  [/tidak (bisa|terima|melayani) (cod|rekber|marketplace|shopee|tokopedia)|no cod|tanpa rekber|di ?luar (aplikasi|platform)|transfer langsung/, 2, 'Penjual menolak cara bayar yang terlindungi.'],
  [/(wajib|harus) (transfer|bayar|dp|lunas)|(transfer|bayar) (dulu|duluan|full)|booking fee|uang muka|\bdp\b/, 2, 'Diminta membayar di muka.'],
  [/(rekening|rek) .{0,20}(teman|saudara|admin|suami|istri|adik|kakak|pribadi|berbeda|beda)|beda nama|a\/?n .{0,20}(admin|teman)/, 2, 'Rekening tujuan perlu dicocokkan dengan nama toko.'],
  [/(kirim|foto).{0,15}ktp|rekber (kami|admin kami)/, 2, 'Diminta data pribadi atau memakai rekber milik penjual.']
];
const normalize = t => t.toLowerCase()
  .replace(/\b(tf|trf|tfr|trnsfr)\b/g, 'transfer')
  .replace(/\b(gk|ga|gak|nggak|ngga|enggak|tdk|g)\b/g, 'tidak')
  .replace(/\b(bs)\b/g, 'bisa').replace(/\bdlu\b|\bdl\b/g, 'dulu').replace(/\s+/g, ' ');
const levels = [
  ['Risiko rendah', '#A8BDB2', 'Tidak ditemukan tanda yang dikenali. Ini bukan jaminan aman.', 'Tetap cocokkan nama rekening dan utamakan rekening bersama.'],
  ['Perlu verifikasi', '#D9CDBB', 'Pastikan beberapa hal sebelum transfer.', 'Tunda transfer, minta penjelasan, dan cek identitas penjual.'],
  ['Risiko tinggi', '#E8B4A8', 'Sebaiknya jangan transfer.', 'Hentikan transaksi, simpan bukti chat, dan laporkan akun penjual.']
];
const wait = ms => new Promise(r => setTimeout(r, ms));
async function ocr(file) {
  const worker = await Tesseract.createWorker('ind');
  try { return (await worker.recognize(file)).data.text.trim(); }
  finally { await worker.terminate(); }
}
const official = {
  tokopedia: ['tokopedia.com'], shopee: ['shopee.co.id'], lazada: ['lazada.co.id'], bukalapak: ['bukalapak.com'],
  dana: ['dana.id'], ovo: ['ovo.id'], gopay: ['gopay.co.id'], bca: ['bca.co.id', 'klikbca.com'],
  bri: ['bri.co.id'], bni: ['bni.co.id'], mandiri: ['bankmandiri.co.id']
};
function checkUrl(text) {
  let u;
  try { u = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text); } catch { return null; }
  const host = u.hostname.replace(/\.$/, '');
  if (!host.includes('.')) return null;
  const found = [];
  const add = (points, reason) => found.push([points, reason]);
  const parts = host.split(/[.-]/);
  let trusted = false;
  for (const [brand, domains] of Object.entries(official)) {
    const real = domains.some(d => host === d || host.endsWith('.' + d));
    if (real) trusted = true;
    else if (parts.includes(brand) || (brand.length > 4 && host.includes(brand)))
      add(3, 'URL memakai nama ' + brand + ', tetapi bukan domain resmi yang terdaftar di sini.');
  }
  if (/^\d+(\.\d+){3}$/.test(host)) add(3, 'URL memakai alamat IP, bukan nama domain.');
  if (u.username) add(3, 'URL berisi tanda @ yang menyamarkan tujuan asli.');
  if (/\.apk$/i.test(u.pathname)) add(3, 'Tautan mengunduh file APK.');
  if (host.includes('xn--')) add(2, 'Domain memakai karakter yang bisa meniru huruf lain.');
  if (/^http:\/\//i.test(text)) add(1, 'Tidak memakai HTTPS.');
  if (/^(bit\.ly|tinyurl\.com|s\.id|t\.co|cutt\.ly|is\.gd)$/.test(host)) add(1, 'Tautan pendek menyembunyikan alamat tujuan.');
  if (/\.(xyz|top|click|icu|tk|ml|cf|gq|buzz)$/.test(host)) add(1, 'Akhiran domain ini perlu diwaspadai.');
  if ((host.match(/-/g) || []).length > 2 || host.split('.').length > 4) add(1, 'Struktur domain tidak lazim.');
  if (!trusted && /login|verif|hadiah|bonus|klaim/i.test(text)) add(1, 'URL berisi kata pancingan.');
  return found;
}
$('f').onsubmit = async e => {
  e.preventDefault();
  const nominal = Number($('nominal').value.replace(/\D/g, ''));
  const file = $('shot').files[0];
  const link = $('url').value.trim();
  const links = link ? checkUrl(link) : [];
  if (!links) return toast('URL tidak valid. Contoh: https://contoh.com');
  const urlOnly = link && !file && !$('chat').value.trim();
  if (!urlOnly && (!$('nama').value.trim() || !nominal || !file)) return toast('Data belum lengkap. Isi nama, nominal, dan screenshot, atau URL saja.');
  const id = ++run;
  const step = async t => { $('stage').textContent = t; await wait(700); return id === run; };
  show('load');
  $('stage').textContent = urlOnly ? 'Memeriksa URL' : 'OCR: membaca teks dari screenshot';
  let chat = $('chat').value.trim();
  if (!chat && !urlOnly) {
    try { chat = await ocr(file); } catch (err) { chat = ''; }
    if (id !== run) return;
    if (!chat) { show('form'); return toast('Screenshot gagal dibaca. Ketik isi chat di kolom opsional.'); }
  }
  if (!await step('NLP: menganalisis isi percakapan')) return;
  const found = rules.filter(r => r[0].test(normalize(chat)));
  if (!await step('Memeriksa indikator transaksi')) return;
  const reasons = [...found.map(r => r[2]), ...links.map(r => r[1])];
  let score = found.reduce((a, r) => a + r[1], 0) + links.reduce((a, r) => a + r[0], 0);
  if (nominal >= 1000000) { score++; reasons.push('Nominal transfer Rp1.000.000 atau lebih.'); }
  const flags = [...document.querySelectorAll('.flag:checked')];
  score += flags.length * 2;
  reasons.push(...flags.map(f => f.parentElement.textContent.trim()));
  if (/instagram\.com|wa\.me|whatsapp\.com|facebook\.com|tiktok\.com/i.test(link)) {
    score = Math.max(score, 1);
    reasons.push('Toko di media sosial: domain resmi tidak menjamin akun penjualnya asli.');
  }
  if (!await step('Menggabungkan hasil analisis')) return;
  if (!await step('Menghitung tingkat risiko')) return;
  const [title, color, desc, todo] = levels[score >= 3 ? 2 : score ? 1 : 0];
  $('title').textContent = title;
  $('result').style.background = color;
  $('desc').textContent = desc;
  $('todo').textContent = todo;
  $('read').textContent = [link, chat].filter(Boolean).join('\n');
  $('why').replaceChildren(...(reasons.length ? reasons : ['Tidak ada kata kunci mencurigakan.']).map(t => Object.assign(document.createElement('li'), { textContent: t })));
  show('out');
};
