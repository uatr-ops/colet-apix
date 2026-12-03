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
  apiKey:            "BURAYA_API_KEY",
  authDomain:        "ops-manager-v6.firebaseapp.com",
  projectId:         "ops-manager-v6",
  storageBucket:     "ops-manager-v6.firebasestorage.app",
  messagingSenderId: "BURAYA_SENDER_ID",
  appId:             "BURAYA_APP_ID"
};
