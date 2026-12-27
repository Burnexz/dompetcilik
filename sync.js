// Sinkronisasi DompetCilik <-> Supabase
// ISI DUA BARIS INI (Supabase > Project Settings > API). Jangan pakai service_role key!
const SUPABASE_URL = 'https://jeeqarlgilvggbbzeryv.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_dQqU7e-NHLmRU6n2wEr4iw_T4xWTZE5';

(function () {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return; // belum diisi: aplikasi tetap jalan lokal

  const TABEL = 'dompet_keluarga';
  const META_KEY = 'dompetcilik_sync';
  let db, user = null, timer = null, sibuk = false, meta = { uid: '', versi: 0, kotor: false }, ubahan = 0;
  let tombol, dialog;

  try { meta = Object.assign(meta, JSON.parse(localStorage.getItem(META_KEY))); } catch (e) { console.error(e); }
  const simpanMeta = () => { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { console.error(e); } };
  const status = (ikon, ket) => { if (tombol) { tombol.textContent = ikon; tombol.title = ket; } };
  const modalTerbuka = () => !document.getElementById('modal-root').classList.contains('hidden');

  async function tarik() {
    const { data, error } = await db.from(TABEL).select('data, versi').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    return data;
  }

  function pakai(baris) {
    window.DompetApp.pasang(baris.data);
    meta.versi = baris.versi;
    meta.kotor = false;
    simpanMeta();
  }

  async function sinkron() {
    if (!user || sibuk || modalTerbuka()) return;
    sibuk = true;
    try {
      const jauh = await tarik();
      if (modalTerbuka()) return;
      if (!jauh) {
        const { error } = await db.from(TABEL).insert({ user_id: user.id, data: window.DompetApp.ambil(), versi: 1 });
        if (error) throw error;
        meta.versi = 1; meta.kotor = false; simpanMeta();
      } else if (jauh.versi !== meta.versi) {
        const bentrok = meta.kotor && meta.versi > 0;
        pakai(jauh);
        if (bentrok) window.DompetApp.pesan('Data diperbarui dari HP lain. Cek transaksi terakhir.', 'warning');
      } else if (meta.kotor) {
        const tanda = ubahan;
        const { data, error } = await db.from(TABEL)
          .update({ data: window.DompetApp.ambil(), versi: meta.versi + 1, updated_at: new Date().toISOString() })
          .eq('user_id', user.id).eq('versi', meta.versi).select('versi');
        if (error) throw error;
        if (data.length) {
          meta.versi = data[0].versi;
          meta.kotor = tanda !== ubahan;
          simpanMeta();
          if (meta.kotor) jadwalkan();
        } else {
          jadwalkan(); // keduluan HP lain, putaran berikutnya mengambil data terbaru
        }
      }
      status('☁️', 'Tersinkron');
    } catch (e) {
      console.error(e);
      status('⚠️', 'Belum tersinkron: ' + e.message);
    } finally {
      sibuk = false;
    }
  }

  function jadwalkan() { clearTimeout(timer); timer = setTimeout(sinkron, 1200); }

  async function setUser(u) {
    user = u;
    if (!u) return status('🔑', 'Masuk akun keluarga');
    if (meta.uid !== u.id) { meta = { uid: u.id, versi: 0, kotor: false }; simpanMeta(); }
    await sinkron();
  }

  function buatUI() {
    tombol = document.createElement('button');
    tombol.type = 'button';
    tombol.className = 'px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--card)]';
    document.querySelector('header').lastElementChild.prepend(tombol);

    dialog = document.createElement('dialog');
    dialog.className = 'rounded-2xl p-5 w-80 bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)]';
    const kotak = 'w-full px-3 rounded-xl border border-[var(--border)] bg-[var(--background)]';
    dialog.innerHTML = `
      <form class="space-y-3">
        <h3 class="text-base font-bold">Akun Keluarga</h3>
        <input name="email" type="email" required placeholder="Email" autocomplete="username" class="${kotak}">
        <input name="sandi" type="password" required placeholder="Kata sandi" autocomplete="current-password" class="${kotak}">
        <p data-galat class="text-xs text-[var(--error)]"></p>
        <button class="w-full rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] font-bold">Masuk</button>
        <button type="button" data-tutup class="w-full rounded-xl border border-[var(--border)]">Batal</button>
      </form>`;
    document.body.appendChild(dialog);

    const form = dialog.querySelector('form');
    const galat = dialog.querySelector('[data-galat]');
    dialog.querySelector('[data-tutup]').onclick = () => dialog.close();
    form.onsubmit = async (e) => {
      e.preventDefault();
      galat.textContent = '';
      try {
        const { data, error } = await db.auth.signInWithPassword({ email: form.email.value.trim(), password: form.sandi.value });
        if (error) throw error;
        dialog.close();
        await setUser(data.user);
      } catch (err) {
        console.error(err);
        galat.textContent = 'Gagal masuk: ' + err.message;
      }
    };

    tombol.onclick = async () => {
      try {
        if (!user) return dialog.showModal();
        if (window.DompetApp.peran() !== 'parent') return sinkron();
        if (confirm('Keluar dari akun keluarga di HP ini?')) {
          await db.auth.signOut();
          await setUser(null);
        }
      } catch (e) { console.error(e); window.DompetApp.pesan(e.message, 'error'); }
    };
  }

  async function mulai() {
    try {
      if (!window.supabase) throw new Error('Library Supabase gagal dimuat');
      db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      buatUI();
      window.addEventListener('dompet:simpan', () => { meta.kotor = true; ubahan++; simpanMeta(); jadwalkan(); });
      window.addEventListener('online', sinkron);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) sinkron(); });
      setInterval(() => { if (!document.hidden) sinkron(); }, 20000);
      const { data, error } = await db.auth.getSession();
      if (error) throw error;
      await setUser(data.session ? data.session.user : null);
    } catch (e) {
      console.error(e);
      window.DompetApp.pesan('Sinkronisasi tidak aktif: ' + e.message, 'warning');
    }
  }

  mulai();
})();
