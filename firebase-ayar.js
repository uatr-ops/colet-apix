/* ═══════════════════════════════════════════════════════════
   FIREBASE AYARLARI — SADECE BU DOSYAYA DOKUNUN

   Firebase Console → OPS Manager V6 → Proje ayarları (dişli) →
   "Uygulamalarınız" bölümü → Web uygulaması → "SDK kurulumu ve
   yapılandırması" → "Yapılandırma" seçeneği.
   Orada çıkan firebaseConfig bloğundaki değerleri aşağıya yazın.

   NOT: apiKey gizli bir şifre DEĞİLDİR. Firebase'de güvenlik,
   bu anahtarla değil, Firestore kurallarıyla ve giriş zorunluluğuyla
   sağlanır. Bu yüzden herkese açık bir sayfada durması normaldir.
   ═══════════════════════════════════════════════════════════ */

window.FB_AYAR = {
  apiKey:            "AIzaSyDi2krwi0zIL7-aRDuf6wBnDO241SKS-pE",
  authDomain:        "ops-manager-v6.firebaseapp.com",
  projectId:         "ops-manager-v6",
  storageBucket:     "ops-manager-v6.firebasestorage.app",
  messagingSenderId: "632505329655",
  appId:             "1:632505329655:web:7a13124f8b897bdd1f70f2"
};
