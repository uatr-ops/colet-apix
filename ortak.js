/* ═══════════════════════════════════════════════════════════
   ORTAK KATMAN — giriş kontrolü, üst menü, gizli ayarlar

   Her sayfa (index.html, colet.html, apix.html) bu dosyayı
   yükler. Böylece giriş tek yerde yönetilir.

   Kullanımı:
     <script src="firebase-ayar.js"></script>
     <script type="module" src="ortak.js"></script>
   ═══════════════════════════════════════════════════════════ */

import { initializeApp }
  from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { initializeAuth, signInWithEmailAndPassword, onAuthStateChanged,
         setPersistence, browserLocalPersistence, signOut, updateCurrentUser,
         indexedDBLocalPersistence, browserSessionPersistence,
         updatePassword, reauthenticateWithCredential, EmailAuthProvider }
  from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import { getFirestore, doc, getDoc }
  from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

const app  = initializeApp(window.FB_AYAR);
/* Giriş: kullanıcı yalnız adını yazabilir ("eren"); Firebase e-posta biçimi istediği için
   alan adı burada eklenir → "eren@uatr-ops.com". Tam adres yazılırsa olduğu gibi kullanılır.
   Büyük harf ve Türkçe harfler sadeleşir: "Nilgün" → "nilgun@uatr-ops.com". (OPS Manager'la aynı kural.) */
const GIRIS_ALAN_ADI = 'uatr-ops.com';
function girisAdiniTamamla(ad) {
  let t = String(ad || '').trim();
  if (!t) return '';
  if (t.indexOf('@') >= 0) return t.toLowerCase();
  const tr = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u' };
  t = t.toLowerCase().replace(/\u0307/g, '').replace(/[çğıöşü]/g, h => tr[h]);
  return t + '@' + GIRIS_ALAN_ADI;
}

// getAuth() yerine initializeAuth(): giriş e-posta + şifreyle yapılıyor; açılır pencere / yönlendirme
// girişi kullanılmadığı için onun parçası (telefonda açılışta Google'dan yüklenen iframe ve betik) hiç yüklenmez.
const auth = initializeAuth(app, { persistence: browserLocalPersistence });
const db   = getFirestore(app);

// Giriş tarayıcıda kalıcı olsun — şifre her açılışta sorulmasın
await setPersistence(auth, browserLocalPersistence);

/* ─── OPS Manager oturumuyla şifresiz giriş ─────────────────
   OPS Manager aynı sitede ve aynı Firebase projesinde, ama oturumunu 'OM'
   adıyla ayrı tutar. Burada giriş yoksa o oturumun KOPYASI alınır:
     - CoLet-ApiX'ten çıkmak OPS Manager'ı kapatmaz.
     - Kopya OPS Manager'a bağlıdır: orada çıkış yapılmışsa ya da başka kullanıcı
       girmişse, buradaki kopya da sonraki sayfa açılışında kapanır ya da değişir.
     - Burada şifreyle girilmişse OPS Manager oturumuna hiç bakılmaz.
     - "Çıkış"tan sonra aynı sekmede kendiliğinden yeniden girilmez.
   OM oturumu okunamazsa hiçbir şey değişmez, giriş ekranı açılır.            */
const OM_KOPYA  = 'uatr_om_oturumu';      /* localStorage: kopyalanan kullanıcının kimliği (uid) */
const OM_ISTEME = 'uatr_cikis_yapildi';   /* sessionStorage: bu sekmede "Çıkış" denmiş */
const omKopya = {
  al()   { try { return localStorage.getItem(OM_KOPYA) || ''; } catch (e) { return ''; } },
  yaz(v) { try { localStorage.setItem(OM_KOPYA, v); } catch (e) {} },
  sil()  { try { localStorage.removeItem(OM_KOPYA); } catch (e) {} }
};
/* OM'nin açık oturumu; yoksa null, okunamadıysa undefined */
async function omKullanicisi() {
  try {
    const omAuth = initializeAuth(initializeApp(window.FB_AYAR, 'OM'),
      { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] });  /* OM'dekiyle aynı sıra */
    return await Promise.race([
      omAuth.authStateReady().then(() => omAuth.currentUser),
      new Promise(r => setTimeout(() => r(undefined), 6000))
    ]);
  } catch (e) { console.warn('[UATR] OPS Manager oturumu okunamadı:', e); return undefined; }
}
async function oturumuHazirla() {
  await auth.authStateReady();
  const ben = auth.currentUser, kopya = omKopya.al();
  if (ben && ben.uid !== kopya) return;                          /* burada şifreyle girilmiş */
  if (!ben && oturum.al(OM_ISTEME)) return;                      /* bu sekmede çıkış yapılmış */
  const om = await omKullanicisi();
  if (om === undefined) return;
  try {
    if (!om) { omKopya.sil(); if (ben) await signOut(auth); return; }
    if (ben && ben.uid === om.uid) return;
    await updateCurrentUser(auth, om);
    omKopya.yaz(om.uid);
  } catch (e) { console.warn('[UATR] OPS Manager oturumu alınamadı:', e); }
}
async function cikis() {
  oturum.yaz(OM_ISTEME, '1');
  omKopya.sil();
  await signOut(auth);
}

/* ─── Üst menü ─────────────────────────────────────────── */
const SAYFALAR = [
  { id: 'colet', ad: 'CoLet', dosya: 'colet.html', alt: 'Üstyazı Hazırlama' },
  { id: 'apix',  ad: 'ApiX',  dosya: 'apix.html',  alt: 'Vize ve Giriş Kontrolü' }
];

/* ─── Sürüm denetimi ve kendiliğinden güncelleme ────────────
   CoLet ve ApiX'in başında <meta name="uatr-surum" content="YYYY-AA-GG SS:DD"> var.
   Üst menünün sağındaki gösterge, açık sayfanın sürümünü sitedeki dosyanınkiyle
   karşılaştırır (OPS Manager'daki gibi):
     - denetlerken                          → "Güncelleme denetleniyor…"
     - aynıysa (ya da açık sayfa yeniyse)   → "Güncel · 24.12.2026 15:34"
     - sitede daha yenisi varsa             → "Yeni sürüm var · güncelleniyor…" ve sayfa
                                              kendiliğinden yeni sürümle açılır; ardından
                                              "Güncel sürüm yüklendi · …" yazar
     - yarım iş varsa (CoLet'te yazılmış form, ApiX'te liste ya da belge)
                                            → "Yeni sürüm hazır · iş bitince yüklenecek";
                                              iş bitince (Temizle, Listeyi temizle) kendisi yükler.
                                              Beklemeden yüklemek için iki tıklama yeter.
     - site okunamazsa                      → yalnız açık sayfanın sürümü
   Sitedeki dosyanın yalnız ilk 4 KB'ı istenir. Adrese eklenen ?surum=… tarayıcı ve
   GitHub önbelleğini atlatır; yeni sürüm de ?yeni=… adresiyle açılır.
   Sayfa açılınca, sekmeye geri dönülünce ve 15 dakikada bir denetlenir.
   Sonsuz yenileme koruması: aynı sürüm için bir kez yenilenip hâlâ eski sürüm
   geliyorsa durulur ve "Ctrl+Shift+R" önerilir. */
const SURUM_RE = /<meta\s+name=["']uatr-surum["']\s+content=["']([^"']+)["']/i;
const SURUM_DENENDI = 'uatr_surum_denendi:' + location.pathname;
const SURUM_YUKLENDI = 'uatr_surum_yuklendi:' + location.pathname;
function sayfaSurumu() {
  const m = document.querySelector('meta[name="uatr-surum"]');
  return m ? (m.getAttribute('content') || '').trim() : '';
}
function surumYaz(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}:\d{2})$/.exec(s || '');
  return m ? m[3] + '.' + m[2] + '.' + m[1] + ' ' + m[4] : String(s || '');
}
const oturum = {
  al(k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } },
  yaz(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} },
  sil(k) { try { sessionStorage.removeItem(k); } catch (e) {} }
};
let surumSon = 0, surumSitede = '', surumOnayZamani = null, surumBekleZamani = null, surumYuklendiZamani = null;
function surumGoster(durum, metin, ipucu) {
  const el = document.getElementById('ub-surum');
  if (!el) return;
  el.className = 'ub-surum ' + durum;
  el.dataset.durum = durum;
  el.textContent = metin;
  el.title = ipucu;
  el.setAttribute('aria-label', ipucu);
}

/* Yarım iş var mı? Sayfa kendi kuralını verebilir (ApiX: window.uatrMesgul).
   Vermezse: kullanıcı sayfada bir şey yazdıysa yarım iş sayılır; sayfa işi bitince
   window.uatrTemiz() çağırır (CoLet: Temizle). Üst menü ve şifre penceresi sayılmaz. */
let uatrKirli = false;
function yazildi(e) {
  if (!e.isTrusted || !e.target || !e.target.closest) return;
  if (e.target.closest('#uatr-bar, #uatr-sifre')) return;
  uatrKirli = true;
}
document.addEventListener('input', yazildi, true);
document.addEventListener('change', yazildi, true);
function mesgul() {
  if (typeof window.uatrMesgul === 'function') { try { return !!window.uatrMesgul(); } catch (e) { return true; } }
  return uatrKirli;
}
window.uatrTemiz = function () { uatrKirli = false; surumBekleyeniDene(); };

function surumGuncelGoster(bu) {
  const saat = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  surumGoster('guncel', 'Güncel · ' + surumYaz(bu),
    'Açık sayfa sitedeki en son sürüm: ' + surumYaz(bu) + '. Son denetim ' + saat + '. Tıklayınca yeniden denetlenir.');
}
function surumYukle(sitede) {
  clearInterval(surumBekleZamani); surumBekleZamani = null;
  oturum.yaz(SURUM_DENENDI, sitede);
  oturum.yaz(SURUM_YUKLENDI, sitede);
  surumGoster('yukleniyor', 'Yeni sürüm var · güncelleniyor…',
    'Sitede daha yeni sürüm var: ' + surumYaz(sitede) + '. Sayfa yeni sürümle açılıyor.');
  setTimeout(() => location.replace(location.pathname + '?yeni=' + Date.now() + location.hash), 1500);
}
function surumBekleyeniDene() {
  const el = document.getElementById('ub-surum');
  if (!el || el.dataset.durum !== 'bekliyor' || !surumSitede) return;
  if (!mesgul()) surumYukle(surumSitede);
}
function surumBekletGoster() {
  surumGoster('bekliyor', 'Yeni sürüm hazır · iş bitince yüklenecek',
    'Sitede daha yeni sürüm var: ' + surumYaz(surumSitede) + '. Açık sayfa: ' + surumYaz(sayfaSurumu()) +
    '. Yarım işiniz bittiğinde (Temizle / Listeyi temizle) sayfa kendiliğinden yeni sürümle açılır. Hemen yüklemek için iki kez tıklayın; yarım iş silinir.');
}
function surumYeniBulundu(sitede) {
  surumSitede = sitede;
  /* bu sürüm için bir kez yenilendi ama hâlâ eski sürüm açıldıysa tekrar yenileme */
  if (oturum.al(SURUM_DENENDI) === sitede) {
    surumGoster('hata', 'Yeni sürüm yüklenemedi · Ctrl+Shift+R',
      'Sitede ' + surumYaz(sitede) + ' sürümü var ama sayfa yenilendiğinde eski sürüm (' + surumYaz(sayfaSurumu()) +
      ') açıldı; tarayıcı önbelleği inatçı. Ctrl+Shift+R ile yenileyin ya da buraya tıklayın.');
    return;
  }
  if (mesgul()) {
    surumBekletGoster();
    if (!surumBekleZamani) surumBekleZamani = setInterval(surumBekleyeniDene, 5000);
    return;
  }
  surumYukle(sitede);
}
async function surumDenetle(zorla) {
  const bu = sayfaSurumu(), el = document.getElementById('ub-surum');
  if (!bu || !el) return;
  const d0 = el.dataset.durum;
  if (d0 === 'onay' || d0 === 'yukleniyor') return;      /* kullanıcı onaylamak üzere ya da sayfa yenileniyor */
  if (!zorla && Date.now() - surumSon < 60000) return;   /* sekmeye her dönüşte değil, en çok dakikada bir */
  surumSon = Date.now();
  if (d0 !== 'bekliyor' && d0 !== 'yuklendi')
    surumGoster('denetleniyor', 'Güncelleme denetleniyor…', 'Sitedeki sürümle karşılaştırılıyor…');
  let sitede = '';
  try {
    const r = await fetch(location.pathname + '?surum=' + Date.now(),
      { cache: 'no-store', headers: { Range: 'bytes=0-4095' } });
    if (r.ok) { const m = SURUM_RE.exec(await r.text()); if (m) sitede = m[1].trim(); }
  } catch (e) { /* bağlantı yok: aşağıda "denetlenemedi" yazılır */ }
  const d1 = el.dataset.durum;
  if (d1 === 'onay' || d1 === 'yukleniyor') return;
  if (!sitede) {
    if (d1 === 'bekliyor' || d1 === 'yuklendi') return;
    surumGoster('bilinmiyor', 'Sürüm ' + surumYaz(bu),
      'Açık sayfanın sürümü: ' + surumYaz(bu) + '. Sitedeki sürüm denetlenemedi (bağlantı yok ya da dosya okunamadı). Tıklayınca yeniden denenir.');
  } else if (sitede > bu) {
    surumYeniBulundu(sitede);
  } else {
    oturum.sil(SURUM_DENENDI);
    clearInterval(surumBekleZamani); surumBekleZamani = null;
    if (d1 !== 'yuklendi') surumGuncelGoster(bu);
  }
}
function surumTikla() {
  const el = document.getElementById('ub-surum');
  if (!el) return;
  const d = el.dataset.durum;
  if (d === 'onay') {                                     /* ikinci tıklama: yarım işe rağmen yükle */
    clearTimeout(surumOnayZamani);
    surumYukle(surumSitede);
    return;
  }
  if (d === 'bekliyor') {                                 /* ilk tıklama: sor */
    surumGoster('onay', 'Yarım iş silinir · yüklemek için tekrar tıklayın',
      'Yarım kalan işiniz (form, tablo) silinir. Yeni sürümü hemen yüklemek için bir kez daha tıklayın; vazgeçmek için bekleyin.');
    surumOnayZamani = setTimeout(() => { if (el.dataset.durum === 'onay') surumBekletGoster(); }, 5000);
    return;
  }
  if (d === 'hata') { oturum.sil(SURUM_DENENDI); surumYukle(surumSitede || sayfaSurumu()); return; }
  if (d === 'yukleniyor') return;
  surumDenetle(true);
}
function surumBaslat() {
  const el = document.getElementById('ub-surum');
  if (!el) return;
  el.onclick = surumTikla;
  /* yeni sürüm yüklenerek açıldıysa söyle */
  const bu = sayfaSurumu(), beklenen = oturum.al(SURUM_YUKLENDI);
  oturum.sil(SURUM_YUKLENDI);
  if (beklenen && bu >= beklenen) {
    oturum.sil(SURUM_DENENDI);
    surumGoster('yuklendi', 'Güncel sürüm yüklendi · ' + surumYaz(bu), 'Sayfa sitedeki en son sürümle açıldı: ' + surumYaz(bu) + '.');
    surumYuklendiZamani = setTimeout(() => { if (el.dataset.durum === 'yuklendi') surumGuncelGoster(bu); }, 6000);
  } else {
    surumGoster('denetleniyor', 'Güncelleme denetleniyor…', 'Sitedeki sürümle karşılaştırılıyor…');
  }
  surumDenetle(true);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { surumDenetle(false); surumBekleyeniDene(); } });
  setInterval(() => { if (!document.hidden) surumDenetle(true); }, 15 * 60 * 1000);
}
/* Yeni sürümle açıldıysa adres çubuğundaki ?yeni=… temizlenir */
if (/[?&]yeni=\d+/.test(location.search)) {
  try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
}
window.UATR_SURUM_DENETLE = surumDenetle;   /* test ve elle denetim için */

function ustMenuCiz(aktif, kullanici) {
  if (document.getElementById('uatr-bar')) return;
  const bar = document.createElement('div');
  bar.id = 'uatr-bar';
  bar.innerHTML =
    '<a class="ub-logo" href="index.html">UATR<span>OPS</span></a>' +
    '<nav class="ub-nav">' +
      SAYFALAR.map(s =>
        '<a href="' + s.dosya + '"' + (s.id === aktif ? ' class="ub-aktif"' : '') + '>' + s.ad + '</a>'
      ).join('') +
    '</nav>' +
    '<div class="ub-sag">' +
      (sayfaSurumu() ? '<button class="ub-surum" id="ub-surum" type="button" aria-live="polite"></button>' : '') +
      '<span class="ub-mail" title="' + esc(kullanici) + '">' + esc(kullanici) + '</span>' +
      '<button class="ub-cikis ub-sifre" id="ub-sifre" type="button">Şifre</button>' +
      '<button class="ub-cikis" id="ub-cikis" type="button">Çıkış</button>' +
    '</div>';
  document.body.insertBefore(bar, document.body.firstChild);
  document.getElementById('ub-sifre').onclick = sifrePenceresi;
  surumBaslat();
  document.getElementById('ub-cikis').onclick = async () => {
    await cikis();
    location.href = 'index.html';
  };
}

/* ─── Şifre değiştirme ─────────────────────────────────────
   Hesapların e-posta adresleri gerçek posta kutusu olmadığı
   için "şifremi unuttum" e-postası kullanılamaz. Kullanıcı
   şifresini burada, mevcut şifresini girerek değiştirir.
   Aynı hesap OPS Manager'da da kullanıldığı için yeni şifre
   orada da geçerli olur.                                    */
const SIFRE_EN_AZ = 6;

function sifreStili() {
  if (document.getElementById('uatr-sifre-stil')) return;
  const st = document.createElement('style');
  st.id = 'uatr-sifre-stil';
  st.textContent = `
    .ub-sifre:hover { border-color:#c8a96e !important; color:#c8a96e !important; }
    #uatr-sifre { position:fixed; inset:0; z-index:100000; background:rgba(0,0,0,.6);
      display:flex; align-items:center; justify-content:center; padding:16px; }
    #uatr-sifre[hidden] { display:none; }
    #uatr-sifre .us-kutu { background:#1a1a1a; color:#e8e4dc; border:1px solid #2e2e2e;
      border-radius:12px; width:100%; max-width:400px; padding:22px 22px 18px;
      font-family:'Barlow',system-ui,sans-serif; box-shadow:0 12px 40px rgba(0,0,0,.5); }
    #uatr-sifre h2 { margin:0 0 4px; font-size:1.15rem; color:#c8a96e; font-weight:600; }
    #uatr-sifre .us-alt { margin:0 0 16px; font-size:.82rem; color:#9a958e; line-height:1.4; }
    #uatr-sifre label { display:block; font-size:.78rem; color:#9a958e; margin:10px 0 4px; }
    #uatr-sifre input[type=password], #uatr-sifre input[type=text] { width:100%; box-sizing:border-box;
      background:#111; color:#e8e4dc; border:1px solid #2e2e2e; border-radius:7px;
      padding:10px 12px; font-size:1rem; }
    #uatr-sifre input:focus { outline:none; border-color:#c8a96e; }
    #uatr-sifre .us-goster { display:flex; align-items:center; gap:8px; margin-top:10px;
      font-size:.8rem; color:#9a958e; cursor:pointer; }
    #uatr-sifre .us-mesaj { min-height:1.2em; margin:12px 0 0; font-size:.85rem; line-height:1.4; }
    #uatr-sifre .us-mesaj.hata { color:#ff8a7a; }
    #uatr-sifre .us-mesaj.tamam { color:#7fd18b; }
    #uatr-sifre .us-dugmeler { display:flex; justify-content:flex-end; gap:10px; margin-top:16px; }
    #uatr-sifre button { border-radius:7px; padding:9px 16px; font-size:.9rem; cursor:pointer;
      font-family:inherit; }
    #uatr-sifre .us-vazgec { background:none; border:1px solid #2e2e2e; color:#9a958e; }
    #uatr-sifre .us-tamam { background:#c8a96e; border:1px solid #c8a96e; color:#1a1a1a; font-weight:600; }
    #uatr-sifre button:disabled { opacity:.5; cursor:default; }
  `;
  document.head.appendChild(st);
}

function sifrePenceresi() {
  sifreStili();
  let k = document.getElementById('uatr-sifre');
  if (!k) {
    k = document.createElement('div');
    k.id = 'uatr-sifre';
    k.setAttribute('role', 'dialog');
    k.setAttribute('aria-modal', 'true');
    k.setAttribute('aria-label', 'Şifre değiştir');
    k.innerHTML =
      '<form class="us-kutu" novalidate>' +
        '<h2>Şifre değiştir</h2>' +
        '<p class="us-alt">Yeni şifre OPS Manager, CoLet ve ApiX\'in hepsinde geçerli olur. ' +
          'En az ' + SIFRE_EN_AZ + ' karakter; en az bir büyük harf, bir küçük harf ve bir rakam içermeli.</p>' +
        '<input type="text" name="username" autocomplete="username" hidden>' +
        '<label for="us-eski">Mevcut şifre</label>' +
        '<input type="password" id="us-eski" autocomplete="current-password" required>' +
        '<label for="us-yeni">Yeni şifre</label>' +
        '<input type="password" id="us-yeni" autocomplete="new-password" required>' +
        '<label for="us-yeni2">Yeni şifre (tekrar)</label>' +
        '<input type="password" id="us-yeni2" autocomplete="new-password" required>' +
        '<label class="us-goster"><input type="checkbox" id="us-goster"> Şifreleri göster</label>' +
        '<p class="us-mesaj" id="us-mesaj" role="status" aria-live="polite"></p>' +
        '<div class="us-dugmeler">' +
          '<button type="button" class="us-vazgec" id="us-vazgec">Kapat</button>' +
          '<button type="submit" class="us-tamam" id="us-tamam">Şifreyi değiştir</button>' +
        '</div>' +
      '</form>';
    document.body.appendChild(k);

    const form = k.querySelector('form');
    const $ = id => document.getElementById(id);
    const mesaj = (m, tur) => { const e = $('us-mesaj'); e.textContent = m; e.className = 'us-mesaj ' + (tur || ''); };
    const kapat = () => { k.hidden = true; ['us-eski', 'us-yeni', 'us-yeni2'].forEach(i => { $(i).value = ''; }); mesaj(''); };

    $('us-vazgec').onclick = kapat;
    k.addEventListener('click', e => { if (e.target === k) kapat(); });
    k.addEventListener('keydown', e => { if (e.key === 'Escape') kapat(); });
    $('us-goster').onchange = e => {
      ['us-eski', 'us-yeni', 'us-yeni2'].forEach(i => { $(i).type = e.target.checked ? 'text' : 'password'; });
    };

    form.onsubmit = async e => {
      e.preventDefault();
      const eski = $('us-eski').value, yeni = $('us-yeni').value, yeni2 = $('us-yeni2').value;
      if (!eski) return mesaj('Mevcut şifrenizi yazın.', 'hata');
      if (yeni.length < SIFRE_EN_AZ) return mesaj('Yeni şifre en az ' + SIFRE_EN_AZ + ' karakter olmalı.', 'hata');
      if (!/\p{Lu}/u.test(yeni)) return mesaj('Yeni şifrede en az bir büyük harf olmalı.', 'hata');
      if (!/\p{Ll}/u.test(yeni)) return mesaj('Yeni şifrede en az bir küçük harf olmalı.', 'hata');
      if (!/\d/.test(yeni)) return mesaj('Yeni şifrede en az bir rakam olmalı.', 'hata');
      if (yeni !== yeni2) return mesaj('Yeni şifre ile tekrarı aynı değil.', 'hata');
      if (yeni === eski) return mesaj('Yeni şifre mevcut şifreyle aynı olamaz.', 'hata');
      const u = auth.currentUser;
      if (!u) return mesaj('Oturum kapanmış. Sayfayı yenileyip yeniden girin.', 'hata');

      $('us-tamam').disabled = true;
      mesaj('Değiştiriliyor…');
      try {
        // Firebase, şifre değişikliği için yakın zamanda giriş ister: mevcut şifreyle yeniden doğrula
        await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, eski));
        await updatePassword(u, yeni);
        ['us-eski', 'us-yeni', 'us-yeni2'].forEach(i => { $(i).value = ''; });
        mesaj('Şifreniz değiştirildi. Başka cihazlarda açık oturumlarınız kapanabilir; ' +
              'oralarda yeni şifreyle yeniden girin.', 'tamam');
      } catch (err) {
        const kod = (err && err.code) || '';
        const metin = {
          'auth/wrong-password':       'Mevcut şifre yanlış.',
          'auth/invalid-credential':   'Mevcut şifre yanlış.',
          'auth/invalid-login-credentials': 'Mevcut şifre yanlış.',
          'auth/too-many-requests':    'Çok fazla deneme yapıldı. Birkaç dakika bekleyip yeniden deneyin.',
          'auth/weak-password':        'Yeni şifre çok zayıf. Daha uzun bir şifre seçin.',
          'auth/password-does-not-meet-requirements': 'Yeni şifre Firebase şifre kurallarına uymuyor. Daha uzun ve karışık bir şifre deneyin.',
          'auth/network-request-failed': 'İnternet bağlantısı yok. Bağlantıyı kontrol edip yeniden deneyin.',
          'auth/user-disabled':        'Bu hesap devre dışı bırakılmış.',
          'auth/requires-recent-login': 'Güvenlik için çıkış yapıp yeniden girin, sonra tekrar deneyin.'
        }[kod];
        mesaj(metin || ('Şifre değiştirilemedi: ' + ((err && err.message) || kod)), 'hata');
      } finally {
        $('us-tamam').disabled = false;
      }
    };
  }
  k.hidden = false;
  setTimeout(() => document.getElementById('us-eski').focus(), 30);
}

/* ─── Giriş bekçisi ────────────────────────────────────────
   Sayfayı ancak giriş yapmış kullanıcıya açar.             */
const oturumHazir = oturumuHazirla();
async function girisBekle() {
  await oturumHazir;
  return new Promise(res => {
    onAuthStateChanged(auth, u => res(u));
  });
}

async function sayfayiKoru(aktifSayfa) {
  const u = await girisBekle();
  if (!u) { location.replace('index.html'); return null; }
  ustMenuCiz(aktifSayfa, u.email);
  document.body.classList.add('uatr-hazir');
  return u;
}

/* ─── Gizli ayarlar ────────────────────────────────────────
   Antetli kağıt, Apps Script adresi gibi şeyler dosyanın
   içinde DEĞİL, Firestore'da durur ve ancak giriş yapmış
   kullanıcı okuyabilir.                                     */
let _ayarCache = null;
async function gizliAyarlar() {
  if (_ayarCache) return _ayarCache;
  const snap = await getDoc(doc(db, 'uatr_ayar', 'genel'));
  if (!snap.exists()) throw new Error('Ayar kaydı bulunamadı (uatr_ayar/genel)');
  _ayarCache = snap.data();
  return _ayarCache;
}

/* ─── Apps Script'e kimlikli istek ─────────────────────────
   Her isteğe giriş anahtarı eklenir; Apps Script bunu
   doğrulamadan cevap vermez.                                */
async function apiAdresi() {
  const a = await gizliAyarlar();
  return a.appsScriptUrl;
}
async function girisAnahtari() {
  const u = auth.currentUser;
  if (!u) throw new Error('Giriş yapılmamış');
  return await u.getIdToken();
}

/* Apps Script'e istek: her zaman POST, gövdede JSON. Giriş anahtarı
   adres satırına değil gövdeye konur (tarayıcı geçmişine düşmez).
   "text/plain" türü bilerek seçildi: tarayıcı ön kontrol (CORS
   preflight) yapmaz, Apps Script de cevabı okunabilir şekilde döner.

   Süre sınırı: bazı tarayıcılarda Apps Script isteği arada bir hiç
   cevap almadan asılı kalabiliyor (çoğunlukla bir süre kullanılmadıktan
   sonraki ilk istek). Apps Script normalde 1–9 saniyede cevap verir;
   istek belli bir sürede bitmezse kesilir. Yalnızca OKUYAN işlemler
   (sayı, uçuş, liste, Bakanlık sayfası) üç kereye kadar kendiliğinden
   yeniden denenir; YAZAN işlemler
   (TAAHHÜT kaydı, Drive yüklemesi) iki kez yazılmasın diye
   yeniden denenmez, kullanıcıya bildirilir.                    */
const OKUYAN_ISLEMLER = ['nextsayi', 'refs', 'ucuslistesi', 'mfa'];

async function api(islem, veri) {
  const url = await apiAdresi();
  if (!url) throw new Error('Apps Script adresi ayarlı değil (kurulum sayfası).');
  const okuyan = OKUYAN_ISLEMLER.indexOf(islem) >= 0;
  const sure = !okuyan ? 90000 : (islem === 'mfa' ? 30000 : 20000);
  const denemeSayisi = okuyan ? 3 : 1;
  let sonHata = null;

  for (let deneme = 1; deneme <= denemeSayisi; deneme++) {
    const govde = Object.assign({}, veri || {}, { action: islem, token: await girisAnahtari() });
    const kesici = new AbortController();
    const zamanlayici = setTimeout(() => kesici.abort(), sure);
    try {
      let res;
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(govde),
          cache: 'no-store',
          credentials: 'omit',
          signal: kesici.signal
        });
      } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        throw new Error('Sunucuya ulaşılamadı. İnternet bağlantısını kontrol edin.');
      }
      if (!res.ok) throw new Error('Sunucu yanıt vermedi (HTTP ' + res.status + ').');
      let d;
      try { d = await res.json(); }
      catch (e) {
        if (e && e.name === 'AbortError') throw e;
        throw new Error('Sunucudan beklenmeyen yanıt geldi.');
      }
      if (d && d.yetki === false) {
        const h = new Error('Yetkisiz: oturum geçersiz ya da bu hesabın erişimi yok. Çıkış yapıp yeniden girin.');
        h.yetki = true;
        throw h;
      }
      return d;
    } catch (e) {
      if (e && e.yetki) throw e;
      sonHata = (e && e.name === 'AbortError')
        ? new Error('Sunucu ' + (sure / 1000) + ' saniye içinde yanıt vermedi.' +
                    (okuyan ? '' : ' İşlem yine de tamamlanmış olabilir; tekrar denemeden önce kontrol edin.'))
        : e;
      if (deneme < denemeSayisi) console.warn('[UATR] ' + islem + ' yeniden deneniyor: ' + sonHata.message);
    } finally {
      clearTimeout(zamanlayici);
    }
  }
  throw sonHata;
}

/* Sayfaya HTML olarak basılacak her dış veriyi (tablodan, belgeden
   gelen metin) önce bundan geçirin. */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

window.UATR = {
  auth, db, api, esc,
  sayfayiKoru, girisBekle, gizliAyarlar, apiAdresi, girisAnahtari, ustMenuCiz,
  girisYap: async (ad, sifre) => {
    const s = await signInWithEmailAndPassword(auth, girisAdiniTamamla(ad), sifre);
    omKopya.sil(); oturum.sil(OM_ISTEME);
    return s;
  },
  cikisYap: cikis,
  SAYFALAR
};
window.dispatchEvent(new Event('uatr-hazir'));