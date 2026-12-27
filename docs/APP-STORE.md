# App Store Notları

Kişisel referans — SplitSnap'in App Store yayın sürecine dair kararlar ve yapılan işlemler.

---

## Kimlik Bilgileri (Public)

| Alan | Değer |
|---|---|
| Bundle ID | `dev.borak.splitsnap` |
| App Store Connect App ID (ascAppId) | `6774394620` |
| Apple Team ID | `762X6VC8GW` |
| EAS Project ID | `8e4f6003-7d50-4798-8f12-629afdce2834` |
| EAS Owner (Expo kullanıcı adı) | `brckfrc` |
| App Store URL | https://apps.apple.com/app/id6774394620 |

> Bu değerler herkese açık tanımlayıcılardır, repoya commit edilmeleri sorunsuz.

---

## Komutlar

### Günlük geliştirme

```bash
# Cihaz listesinden seç: tüm simülatörler + bağlı iPhone (varsayılan)
npm run ios:pick

# Ekran görüntülerinin çekildiği cihaz: iPhone 18 Pro Max, iOS 27 (boot edip açar)
npm run ios:27

# Varsayılan simülatör, liste yok
npm run ios
```

> Listeden telefonu seçmek, dev build'i telefondaki App Store sürümünün **üzerine** kurar (aynı bundle ID). Telefonda App Store sürümünü koruman gereken bir test turundaysan telefonu seçme.

Cihaz hedefleri ve iOS sürümü ayrımı: [`DEVELOPMENT_WORKFLOW.md`](./DEVELOPMENT_WORKFLOW.md) §4.

### Fiziksel cihaz — ilk kurulum (bir kez yapılır)

```bash
# 1. Cihazı EAS'a kaydet (QR kod çıkar, telefondan okut)
eas device:create

# 2. Yeni cihazla güncel provisioning profile oluşturmak için development build al
eas build --profile development --platform ios
#    → Build biter → .ipa linki gelir → Expo Go veya EAS ile cihaza yükle
#    → Bundan sonra artık `npm run ios:pick` yeterli
```

### Test dağıtımı (başkasına göndermek için)

```bash
# Internal preview build — kayıtlı cihazlara link ile dağıtılır
eas build --profile preview --platform ios
#    → EAS Dashboard'dan .ipa linkini paylaş
```

### Yayın öncesi test kapısı (her production build'den önce, istisnasız)

Bağımlılık PR'ı olsun olmasın, her `eas build --profile production` bu kapıdan geçer. Build'in derlenmesi yeterli değildir: derleme yalnızca derleme/bağlama hatalarını yakalar, çalışma anı çökmelerini yakalamaz (iOS 27.1 `UIScene` çökmesi sorunsuz derlenen bir build'deydi).

1. `nvm use` → `npm ci` → `npm run check` (tsc + lint) ve `npm test` temiz.
2. `npx expo install --check` "up to date" ve `npx expo-doctor` 20/20.
3. `supabase db reset` → `npm run test:db` 0 ile çıkar (`supabase/README.md` → *Testler*).
4. Native paketler değiştiyse `npx expo prebuild --clean --platform ios`; `ios/SplitSnap/SceneDelegate.swift` ve `Info.plist` → `UIApplicationSceneManifest` mevcut.
5. Simülatörde, yerel stack'e karşı önce `SMOKE_PASSWORD=… npm run test:e2e` (Maestro: giriş, harcama, ödeme, bakiye) geçer, sonra tam UI checklist'i: soğuk açılış, giriş, grup listesi/detay, harcama ekleme + düzenleme + silme, ödeme kaydı ve bakiyelerin tutması, fiş tarama + görüntüleyici, profil/çıkış. Ajan checklist'i verir, geliştirici dokunur.
6. Build TestFlight'a düşünce iOS 27 telefonda kısa smoke testi (açılış, arka plan/ön plan, salt okuma gezinti). Geçmeden incelemeye gönderilmez.

Kapı geçtikten sonra build gönderilene kadar bağımlılık PR'ı merge edilmez (release freeze, `AGENTS.md`). 1–3 CI'da (`.github/workflows/ci.yml`) her PR'da koşar. Release workflow'u 1–3'ü tekrar çalıştırır, 4–5'in yerini Maestro'nun staging'e karşı gerçek build'le koşması alır (açılış çökmesi varsa Maestro düşer). 5'teki tam elle checklist büyük UI değişikliklerinde hâlâ önerilir; 6 her zaman elle.

### App Store release (her yeni sürümde): tek buton

1. `app.json` → `version` App Store Connect'in hâlâ kabul ettiği bir tren mi? (Aşağıdaki *Sürüm treni*.) Değilse artır, PR ile `main`'e al.
2. GitHub → **Actions → Release → Run workflow**, dal `main`. "production_build" açık kalsın (kapalıysa yalnızca test eder, App Store'a bir şey gitmez).
3. Workflow bulutta sırayla: CI → staging sıfırlama + EAS simülatör build'i → Maestro (staging'e karşı) → EAS production build → App Store Connect / TestFlight. Biri kırmızıysa zincir durur; Maestro hatasında `maestro-results` artifact'ında view hierarchy, uygulama logu ve (giriş tamamlandıysa) tek bir ekran görüntüsü var. Yalnızca Maestro ya da yükleme düştüyse yeni run başlatma: `gh run rerun <run-id> --failed`, build harcamaz. Ücretsiz EAS kuyruğunda toplam 40–60 dk sürebilir; beklemen gerekmez.
4. Build TestFlight'a düşünce telefonda kısa smoke testi (test kapısı 6. adım).
5. [`RELEASE_NOTES.md`](RELEASE_NOTES.md) → *Unreleased* metnini son haline getir (run özetindeki "son release'ten beri" commit listesiyle karşılaştır), ASC'de "What's New"e yapıştır, dosyada bölümü sürüm ve build numarasıyla arşivle.
6. ASC'de sürüme build'i ata → **Add for Review**.
7. Sürüm App Store'da **herkese** açıldıktan sonra `website/app-config.json` → `latestBuild` yeni build numarası olur, site deploy edilir: eski sürümlerde "Yeni sürüm hazır" bildirimi çıkar. `minBuild` yalnız eski sürüm artık çalışamayacaksa ve birkaç gün sonra yükseltilir; incelemedeyken ya da kademeli dağıtımda asla. Kurallar: [`plans/minimum-version.md`](plans/minimum-version.md).

Uygulama kodu değiştiyse bir release aylık 15 iOS build'inden 2'sini kullanır (simülatör + production); değişmediyse son build'ler tekrar kullanılır, yüklenmemiş bir production build'i de yeniden build alınmadan yüklenir. Yeni build'e zorlamak için "new_builds" seçeneği var. Workflow'un neyi neden yaptığı: `DEVELOPMENT_WORKFLOW.md` §4 → *Staging and the release workflow*.

Elle yedek (workflow çalışmazsa ya da ayın build hakkı bittiyse): önce test kapısının tamamı elle, sonra bu Mac'te, `main`'in temiz bir kopyasında (`git worktree`, `npm ci`):

```bash
brew install fastlane                                   # bir kez
mkdir -p /tmp/applebin && ln -sf /usr/bin/rsync /tmp/applebin/rsync
PATH="/tmp/applebin:$PATH" LANG=en_US.UTF-8 npx eas-cli@latest build --platform ios --profile production --local --non-interactive --output build.ipa
npx eas-cli@latest submit --platform ios --profile production --path build.ipa --non-interactive
```

Yerel build EAS hakkından düşmez, build numarası yine artar (başarısız deneme de numara harcar). `PATH` satırı gerekli: Homebrew `rsync`'i öndeyse derleme biter ama paketleme `exportArchive Copy failed` ile düşer (25 Aralık 2026). Yüklemeden sonra commit'e `v<version>-build.<n>` tag'i konur. iOS build'i macOS ister, Linux sunucuda alınamaz. Ayrıntı: `DEVELOPMENT_WORKFLOW.md` §4.

### OTA güncellemeleri (`mode=ota`)

1.4.0 build'inden (`expo-updates` + `runtimeVersion: fingerprint`) sonra yalnızca JS ve asset değişiklikleri App Store incelemesi beklemeden dakikalar içinde kullanıcılara ulaşabilir.

**OTA mı, build mi?**

| Değişiklik | Yol |
|---|---|
| JS/TS kodu, ekranlar, metinler, stiller, görseller/asset'ler | **`mode=ota`** |
| Expo SDK veya native paket ekleme/güncelleme, `app.json` native ayarları (izinler, associated domains, config plugin'ler), splash screen | **`mode=build`** |

Kararı geliştirici verir; workflow'daki **fingerprint kapısı** HEAD'in native fingerprint'ini canlıdaki son production build'in `runtimeVersion` değeriyle karşılaştırır. Farklıysa OTA yayınlamadan durur ("run `mode=build`").

**Çalıştırma:**

1. Değişiklikler `main`'de olmalı. Yeni bir Supabase migration'ı varsa önce canlıya uygula (`scripts/self-host/migrate.sh --push`; workflow canlıya uygulanmamış migration görürse durur).
2. GitHub → **Actions → Release → Run workflow**, dal `main`, **mode:** `ota`, **production_build:** açık (kapalıysa veya `main` dışındaki bir dalda çalıştırılıyorsa yalnızca staging + `e2e` kanalında dener, canlıya yayınlamaz).
3. Zincir sırayla: CI → fingerprint kapısı → staging sıfırlama + aynı fingerprint'li `e2e` simülatör build'i (mevcutsa 0 build harcar) → `e2e` kanalına `--environment preview` (staging) ile yayın → Maestro (güncellemenin inmesini bekler, yeniden açar, giriş ekranındaki sürüm etiketinde yeni `updateId` ön ekini doğrular, ardından smoke testini koşar) → canlıya uygulanmamış migration kontrolü → `production` kanalına `--environment production` ile ayrı yayın → `v<version>-ota.<n>` etiketi.
4. [`RELEASE_NOTES.md`](RELEASE_NOTES.md) altında ilgili sürümün *OTA* bölümüne kısa bir kayıt ekle (App Store "What's New" OTA değişikliklerini göstermez).

> **Kesin kural:** `e2e` kanalında test edilen güncelleme **asla** `eas update:republish` ile `production`'a taşınmaz — test güncellemesi `preview` ortamının (staging) `EXPO_PUBLIC_*` adreslerini taşır. Workflow aynı commit'ten iki ayrı yayın yapar (`preview` → `e2e`, `production` → `production`).

**Geri alma (Rollback):**

Canlıya çıkan bir OTA güncellemesinde sorun görülürse grup ID'si Release run özetinde (veya `npx -y eas-cli@latest update:list --branch production --non-interactive` çıktısında) yer alır:

```bash
# 1. En son production OTA'sını bir önceki OTA'ya (yoksa gömülü sürüme) geri al
npx -y eas-cli@latest update:rollback <GROUP_ID> --platform ios --message "Rollback"

# 2. Doğrudan belirli bir eski production grubuna dön (asla e2e grubu değil!)
npx -y eas-cli@latest update:republish --group <ESKI_PROD_GROUP_ID> --destination-channel production --platform ios

# 3. Tüm OTA'ları atlayıp App Store'daki gömülü JS'e dön
npx -y eas-cli@latest update:roll-back-to-embedded --branch production --platform ios --message "Rollback to embedded"
```

Güncellemeler sessizce indirilir ve kullanıcının sonraki soğuk açılışında etkinleşir. Destek için sürüm etiketi (`sürüm 1.4.0 (21) · güncelleme a1b2c3`) giriş ekranının altında ve Profil ekranının en altında görünür.

### Versiyon yönetimi

```bash
# Build number → autoIncrement ile EAS otomatik artırır (1, 2, 3...)
# Marketing version (1.0.0) → app.json'da manuel güncellenir, örneğin:
#   "version": "1.1.0"   ← minor güncelleme
#   "version": "2.0.0"   ← major güncelleme
```

### Sürüm treni (version + build), 2026-11-03'te öğrenildi

- **Sürüm numarası** (`app.json` → `version`) App Store Connect'te bir kez kullanıldıktan sonra tekrar kullanılamaz. `1.2.0` zaten kullanılmış olduğu için yüklemesi reddedildi ve `1.2.1`'e geçildi. Yeni bir yükleme reddedilirse ilk bakılacak yer burası.
- **Build numarası** EAS'ta otomatik artar (`appVersionSource: remote`, `autoIncrement`). Aynı sürüme birden çok build yüklenebilir: `1.2.1` için Build 15 ve Build 16 yüklendi.
- O sürüm **onaylanıp yayınlanana kadar** tren açıktır. İncelemeye gönderirken sürüm sayfasında **doğru build'i seç**: aynı sürümde eski bir build de durabilir.
- `eas submit` (workflow'daki yükleme adımı; elle build'de `--auto-submit` aynısı) build'i App Store Connect'e ve TestFlight'a **yükler**. İncelemeye gönderme işini yapmaz; o adım elle yapılır.
- EAS CLI'yi `npx eas-cli@latest …` olarak çalıştır (`AGENTS.md`).

### Supabase

```bash
# Canlı 24 Aralık 2026'dan beri kendi sunucumuzda; SPLITSNAP_SSH sunucunun SSH adı.
# Edge function ya da e-posta şablonu değişince
SPLITSNAP_SSH=<sunucu> scripts/self-host/deploy-backend.sh

# DB migration: önce ne beklediğini gösterir, --push ile uygular (supabase/README.md → Canlıya migration push)
SPLITSNAP_SSH=<sunucu> scripts/self-host/migrate.sh

# Secret (OPENAI_API_KEY gibi): sunucuda set-secrets.sh ile girilir, altyapı reposunda anlatılır
```

### EAS genel

```bash
# Giriş yap
eas login

# Mevcut build'leri listele
eas build:list

# Build loglarını takip et (build ID ile)
eas build:view

# Kayıtlı cihazları listele
eas device:list
```

---

## Build & Submit — Ne Zaman Yapılır?

`eas build` + `eas submit` her commit'te yapılmaz. Yalnızca **App Store'a yeni sürüm gönderirken** gereklidir.

| Durum | Komut |
|---|---|
| Her gün geliştirme (simülatör veya fiziksel cihaz) | `npm run ios:pick` |
| Ekran görüntüsü karesi çekme (Pro Max, iOS 27) | `npm run ios:27` |
| Cihaz kayıt + dev client (bir kez) | `eas build --profile development` |
| Başkasına test için gönder | `eas build --profile preview` |
| App Store'a yeni sürüm | `eas build --profile production` → `eas submit` |

`autoIncrement: true` sayesinde her `eas build --profile production` build number'ı otomatik artırır. `version` (1.0.0) ise `app.json`'da manuel güncellenir.

---

## Ekran Görüntüleri

### Nerede duruyor

```
docs/store-assets/<sürüm>/
  raw/      → App Store Connect'e yüklenen ham kareler
  mockup/   → README'de kullanılan, cihaz giydirmeli hâlleri
```

Okul projesinin haftalık geliştirme günlüğündeki ekran görüntüleri bunlarla karıştırılmamalı; onlar arşiv reposunda ([splitsnap-archive](https://github.com/brckfrc/splitsnap-archive) → `roadmap-screenshots/`).

### Boyut

Tek boyut yeterli: **1320 × 2868** (6.9", iPhone 18 / 17 / 16 Pro Max'in tam çözünürlüğü). Apple 1290×2796 ve 1260×2736'yı da kabul ediyor, ve verdiğin bu tek seti küçük cihazlara kendisi ölçekliyor. Yerelleştirme başına **en fazla 10** kare yüklenebilir.

Kareleri `npm run ios:27` ile açılan `iPhone 18 Pro Max` simülatöründe (iOS 27) çek: pencere tam bu çözünürlüğe denk geliyor.

**İlk 3 kare** arama sonuçlarında ve yükleme sayfasında görünen tek karelerdir; gerisini çoğu kullanıcı hiç görmez.

### ⚠️ Alfa kanalı tuzağı

Simülatörün kaydettiği PNG'lerde alfa kanalı bulunur ve **App Store Connect saydamlık içeren görselleri reddeder**. Yüklemeden önce mutlaka kontrol et:

```bash
sips -g hasAlpha ekran.png          # "hasAlpha: yes" ise temizlenmeli
```

Temizleme (boyutu ve PNG formatını korur, repoda ImageMagick yok ama ffmpeg var):

```bash
ffmpeg -y -i girdi.png -pix_fmt rgb24 cikti.png
```

Toplu iş için `while read` döngüsü kullan; **zsh dizileri 1'den başladığı için** `for i in $(seq …)` ile dizi indekslemek isimleri bir kaydırır.

### İçerik kuralları

Yaş sınırımız **4+** ve ankette her şeye "No" dedik. Ekran görüntülerindeki içerik bununla tutarlı olmak zorunda. Özellikle fiş fotoğraflarına dikkat: gerçek bir masada çekilen karede **sigara paketi, küllük, alkol** gibi nesneler görünürse reddedilme veya yaş sınırının yükseltilmesi riski var. Fiş fotoğrafını temiz bir yüzeyde çek.

### Demo verisi

Ekran görüntüleri için gerçekçi veri üreten betikler `supabase/seed-local/` altında (gitignore'lu, repoya girmez):

| Betik | İşi |
|---|---|
| `screenshot-seed.sql` | 5 test hesabı için 3 grup, harcamalar, ödeşme kaydı oluşturur |
| `screenshot-refresh-dates.sql` | Tarihleri bugüne kaydırır; "Bu ayki harcamanız" ve "Bugün / Dün" etiketleri tazelenir |
| `screenshot-teardown.sql` | Hepsini siler |

Hesaplar panelden **Authentication > Users > Add user** ile ("Auto Confirm User" işaretli) açılır. Kare çekmeden önce `screenshot-refresh-dates.sql` çalıştır.

Fiş fotoğrafı ve manuel bölüşüm SQL ile kurulamıyor, o iki kare için uygulamada elle harcama eklemek gerekiyor. Simülatörde kamera olmadığından fiş görselini simülatör penceresine sürükleyip bırak, Fotoğraflar'a düşer, sonra "Galeriden Seç" ile al.

### v1.2.0 kare listesi

App Store'a `01`–`10` gidiyor (sınır zaten 10). `11` yedek: profil ekranı bilgi olarak iyi ama görsel olarak zayıf, açık temayı ana sayfa karesi çok daha iyi anlatıyor.

| # | Kare | Store | README |
|---|---|---|---|
| 01 | Ana sayfa özeti (koyu) | ✅ | ✅ mockup/1 |
| 02 | Fiş tarama ve otomatik doldurma | ✅ | ✅ mockup/2 |
| 03 | Ödeşme özeti | ✅ | ✅ mockup/4 |
| 04 | Ödeşmede harcama detay sheet'i | ✅ | |
| 05 | Grup detayı | ✅ | |
| 06 | Çoklu ödeyen seçici | ✅ | ✅ mockup/3 |
| 07 | Tam ekran fiş | ✅ | |
| 08 | Alacak dökümü sheet'i | ✅ | |
| 09 | Hızlı ekle grup seçici | ✅ | |
| 10 | Ana sayfa (açık tema) | ✅ | ✅ mockup/5 |
| 11 | Profil (açık tema) | | |

README'nin beş bölümü sırasıyla gruplar, fiş tarama, bölüşüm, ödeşme ve tema anlatıyor; `mockup/` numaraları bu sırayı takip ediyor, ham kare numaralarını değil.

### Yayın öncesi kontrol listesi

1. `screenshot-refresh-dates.sql` çalıştırıldı mı
2. Rahatsız Etmeyin açık mı (bildirim şeridi kareye girmesin)
3. Tüm kareler 1320×2868 mi
4. `hasAlpha: no` mu
5. Fotoğraflarda 4+ ile çelişen bir nesne var mı
6. İlk 3 kare en güçlü özellikleri mi anlatıyor
7. Kareler bittiğinde `screenshot-teardown.sql` (veri bir sonraki sürümde tekrar kullanılacaksa atla)

---

## App Store Connect — Yapılan Ayarlar

### App Information
- **Name:** SplitSnap
- **Subtitle:** Grup harcamalarını fişle böl
- **Category:** Finance
- **Privacy Policy URL:** https://splitsnap.borak.dev/privacy
- **Support URL:** https://splitsnap.borak.dev

### Age Rating
Tüm sorular No / None → hesaplanan rating: **4+**. Override yok.

### Privacy Nutrition Label — Data Collection
Uygulama şu veri tiplerini toplar, hepsi **App Functionality** amaçlı:

| Veri Tipi | Kimliğe Bağlı? | Tracking? |
|---|---|---|
| Name | Yes | No |
| Email Address | Yes | No |
| User ID | Yes | No |
| Financial Info (harcama tutarları) | Yes | No |
| Photos or Videos (fiş görselleri) | Yes | No |

**Tracking kullanılmıyor** — reklam SDK'sı yok, data broker yok. OpenAI'ya yalnızca OCR metni gönderilir (görsel yok, hesapla ilişkilendirilmez; OpenAI kötüye kullanım için 30 güne kadar saklayabilir).

### App Review Information
- **Sign-in Required:** Yes
- Demo hesap bilgileri ASC'ye girildi (App Review Information bölümü)
- Notes: Test hesabı mevcut gruba dahil; OCR testi için fiş fotoğrafı gereklidir

---

## Teknik Altyapı

### EAS (`eas.json`)
```json
{
  "cli": { "version": ">= 16.0.0", "appVersionSource": "remote" },
  "build": {
    "development": { "developmentClient": true, "distribution": "internal", "ios": { "simulator": true } },
    "preview":     { "distribution": "internal", "ios": { "simulator": true } },
    "e2e":         { "withoutCredentials": true, "environment": "preview", "ios": { "simulator": true }, "channel": "e2e" },
    "production":  { "environment": "production", "autoIncrement": true, "channel": "production" }
  },
  "submit": {
    "production": { "ios": { "ascAppId": "6774394620", "appleTeamId": "762X6VC8GW" } }
  }
}
```

### Privacy Manifest (`app.json → ios.privacyManifests`)
Apple May 2024 zorunluluğu — kullanılan API kategorileri:

| API | Reason Code |
|---|---|
| UserDefaults | CA92.1 — Uygulama ayarlarını saklamak |
| FileTimestamp | C617.1 — Kullanıcı eylemlerine yanıt |
| DiskSpace | E174.1 — İçerik yazma öncesi alan kontrolü |

### Associated Domains
```
applinks:splitsnap.borak.dev      → Grup davet universal link'leri
webcredentials:splitsnap.borak.dev → iOS Keychain otomatik doldurma
```

Apple Developer Portal'da `dev.borak.splitsnap` App ID'sinde **Associated Domains** capability aktif olmalı.

### Export Compliance
`usesNonExemptEncryption: false`: Apple'a belge yüklemek gerekmiyor demek. [Apple'ın tablosu](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption): yalnız işletim sisteminin şifrelemesi → belge yok; işletim sisteminde olmayan standart bir algoritma → uygulama **Fransa'da** dağıtılıyorsa Fransız şifreleme beyanı.

1.4.0 (Build 24), oturumu telefonda `@noble/ciphers` (JavaScript, AES-256-GCM) ile şifreliyor, yani ikinci gruba giriyor. Bu yüzden 25 Aralık 2026'da **Fransa satış listesinden çıkarıldı** (geliştirici kararı; 173 ülke açık, Çin anakarası da kapalı). Kodda şifreleme `expo-crypto`'nun Apple CryptoKit modülüne geçti (`src/lib/auth-storage.ts`); bu kodu içeren ilk **mağaza build'i** yayına girince Fransa yeniden açılır (OTA yetmez, yüklenen build'in içi değişmez): Pricing and Availability → Manage. Yeni bir şifreleme kütüphanesi eklenirse bu bölüm yeniden okunur.

---

## Website (`splitsnap.borak.dev`)

Cloudflare'da **Workers** projesi olarak barındırılır (Pages değil): `white-frog-f7b6`, yalnızca statik dosyalar (`website/` klasörü). Git'e bağlı değil; `main`'e merge siteyi **güncellemez**, her değişiklikten sonra elle deploy edilir:

```bash
npx wrangler deploy --name white-frog-f7b6 --assets website --compatibility-date 2026-11-30
```

Panelden sürükle-bırak yükleme bu adımda takılabiliyor; wrangler hatayı açıkça gösterir. `--dry-run` API doğrulamasını çalıştırmaz, `_redirects` hataları ancak asıl deploy'da çıkar. Deploy sonrası kontrol: `curl -s https://splitsnap.borak.dev/.well-known/apple-app-site-association` ve değişen sayfa.

| URL | İçerik |
|---|---|
| `/` | Ana sayfa |
| `/privacy` | Gizlilik politikası |
| `/.well-known/apple-app-site-association` | AASA (universal link + webcredentials) |
| `/invite/<KOD>` | Grup davet fallback sayfası |
| `/reset-password` | Şifre sıfırlama fallback sayfası (uygulama yüklü değilse) |
| `/verify-email` | E-posta doğrulama fallback sayfası (uygulama yüklü değilse) |
| `/robots.txt`, `/sitemap.xml` | Arama motorları; sitemap'te yalnızca `/` ve `/privacy` var. Davet ve şifre sıfırlama sayfaları `noindex`. Search Console: `borak.dev` Domain mülkü bu subdomain'i kapsıyor |

`_headers`: AASA için `Content-Type: application/json`
`_redirects`: `/invite/*` → `/invite/ 200` (URL korunur; hedef `/invite/index.html` olamaz, Workers bunu sonsuz döngü sayar)

---

## Grup Davet Universal Link Akışı

```
Kullanıcı linke basar
  https://splitsnap.borak.dev/invite/ABC123
        ↓
  [App yüklü?]
  Evet → iOS universal link → src/app/invite/[code].tsx
           ↓
     [Giriş yapılmış?]
     Evet → joinByInviteCode → groups listesi
     Hayır → pendingInviteStore.set(code) → /login
              → login sonrası groups/index mount
              → pendingInviteStore.get() → joinByInviteCode
  
  Hayır → website/invite/index.html gösterilir
           → "App Store'dan İndir" butonu
           → deepLink deneme: splitsnap://invite/ABC123
```

---

## Hesap Silme (Apple 5.1.1(v))

Uygulama içi yol: **Profil → Hesabı Sil**

Supabase Edge Function `delete-account`:
1. Profile anonimleştirilir (`display_name: 'Silinmiş Kullanıcı'`, email/avatar null)
2. Auth kullanıcısı ban edilir (`ban_duration: 876000h`, email/password scramble)

Hard delete yapılmıyor çünkü `expenses.paid_by → profiles RESTRICT (NOT NULL)` — ortak harcama geçmişi kırılır.
