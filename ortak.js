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
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged,
         setPersistence, browserLocalPersistence, signOut }
  from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import { getFirestore, doc, getDoc }
  from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

const app  = initializeApp(window.FB_AYAR);
const auth = getAuth(app);
const db   = getFirestore(app);

// Giriş tarayıcıda kalıcı olsun — şifre her açılışta sorulmasın
await setPersistence(auth, browserLocalPersistence);

/* ─── Üst menü ─────────────────────────────────────────── */
const SAYFALAR = [
  { id: 'colet', ad: 'CoLet', dosya: 'colet.html', alt: 'Üstyazı Hazırlama' },
  { id: 'apix',  ad: 'ApiX',  dosya: 'apix.html',  alt: 'Vize ve Giriş Kontrolü' }
];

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
      '<span class="ub-mail" title="' + (kullanici || '') + '">' + (kullanici || '') + '</span>' +
      '<button class="ub-cikis" id="ub-cikis">Çıkış</button>' +
    '</div>';
  document.body.insertBefore(bar, document.body.firstChild);
  document.getElementById('ub-cikis').onclick = async () => {
    await signOut(auth);
    location.href = 'index.html';
  };
}

/* ─── Giriş bekçisi ────────────────────────────────────────
   Sayfayı ancak giriş yapmış kullanıcıya açar.             */
function girisBekle() {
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

window.UATR = {
  auth, db,
  sayfayiKoru, girisBekle, gizliAyarlar, apiAdresi, girisAnahtari, ustMenuCiz,
  girisYap: (mail, sifre) => signInWithEmailAndPassword(auth, mail, sifre),
  cikisYap: () => signOut(auth),
  SAYFALAR
};
window.dispatchEvent(new Event('uatr-hazir'));
