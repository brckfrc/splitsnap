# Supabase (SplitSnap)

Şema tek kaynak: [`docs/DATABASE.md`](../docs/DATABASE.md).

> **Ortam:** Geliştirme **yerelde** yapılıyor. Simülatör `.env.development.local` üzerinden bu yerel yığına bağlanıyor, production build ise EAS ortam değişkenleriyle canlıya. `supabase db reset` migration'ları ve [`seed.sql`](seed.sql)'i uygular. Seed, yerel test hesaplarını (`deniz@` / `mert@` / `sude@borak.dev`, şifre `localdev123`, sadece yerelde geçerli) ve Test grubu'nu kurar. Kurulum: [`docs/DEVELOPMENT_WORKFLOW.md`](../docs/DEVELOPMENT_WORKFLOW.md) §1.

## Migrations

- Hafta 3 çekirdek şema: [`migrations/20260405140000_week3_core.sql`](migrations/20260405140000_week3_core.sql) (`profiles`, `friend_requests`, `groups`, `group_members`, `activity_log`, `activity_log_archive`, RLS, RPC'ler, Realtime).
- Hafta 4 harcama / settlement şeması: [`migrations/20260412140000_week4_expenses.sql`](migrations/20260412140000_week4_expenses.sql) (`expenses`, `expense_shares`, `settlements`, RLS, Realtime).

Bağlı projeye (canlı) uygulamak: aşağıdaki *Canlıya migration push* sırasıyla, hedef bayrağıyla:

```bash
supabase db push --remote
```

Yerel Docker ile test:

```bash
supabase start
supabase db reset
```

## Testler

`tests/` altındaki her SQL dosyası kontrol başına `PASS` / `FAIL` basar ve sonunda `rollback` ile iz bırakmaz. psql `FAIL` basılsa bile 0 ile çıktığı için dosyaları doğrudan değil, [`scripts/test-db.sh`](../scripts/test-db.sh) ile çalıştır: herhangi bir `FAIL`/`ERROR` satırında, psql hatasında ya da hiç `PASS` basmayan bir dosyada **sıfırdan farklı kodla çıkar**. CI (`.github/workflows/ci.yml`) aynı betiği her PR'da çalıştırır.

```bash
supabase start            # Docker açık olmalı (yalnız veritabanı için: supabase db start)
supabase db reset         # YALNIZCA yerel; tüm migration zincirini sıfırdan uygular. Asla --linked ile değil.
npm run test:db           # tüm suite'ler; tek dosya için: ./scripts/test-db.sh supabase/tests/<dosya>.sql
supabase stop             # bitince
```

Yeni bir suite eklerken aynı biçimi koru: her kontrol `raise notice 'PASS  …'` ya da `'FAIL  …'` bassın; betik bu satırları sayar.

| Dosya | Kapsam |
|-------|--------|
| [`tests/expense_write_integrity_test.sql`](tests/expense_write_integrity_test.sql) | 19 vaka: `expense_payers` RLS'i, harcama RPC'lerinin pay/ödeyen doğrulaması, gruplar arası harcama ele geçirme senaryosu |
| [`tests/groups_settlements_receipts_test.sql`](tests/groups_settlements_receipts_test.sql) | 24 vaka, bugünkü davranışın kaydı: davet kodu (büyük/küçük harf, geçersiz/boş/silinmiş grup, ayrılan üyenin geri dönmesi, tekrar katılmanın kopya üretmemesi), `settlements` RLS'i (kim kaydedebilir/görebilir/silebilir, eski üye yalnız okur), fiş deposunda grup yolu kapsamı. Sprint #6 settlement kurallarını sıkılaştırınca ilgili vakalar bilerek değişecek |
| [`tests/expense_payer_preservation_test.sql`](tests/expense_payer_preservation_test.sql) | 8 vaka: `p_payers` gönderilmeyen düzenlemede ödeyenin korunması (korunur, tutar değiştiyse oranlanır, hiç yoksa `paid_by`'a düşer; açık `p_payers` hâlâ kazanır) |

## Canlıya migration push (kontrollü)

Tek hosted proje var: canlı. Geliştirme yerelde yapılıyor, hosted dev projesi yok ve `db push` **bekleyen tüm** migration'ları uygular. Bu yüzden sıra şu:

```bash
supabase migration list --remote     # yalnızca beklediğini bildiğin dosya(lar) remote="" görünmeli
supabase db push --dry-run --remote  # neyin uygulanacağını basar, hiçbir şey yazmaz
supabase db push --remote            # onay isteminde "Target: project splitsnap … production" yazmalı
supabase migration list --remote     # bekleyen kalmamalı
supabase db dump --remote -f /tmp/prod-schema.sql   # fonksiyon gövdesini oku ve doğrula; asla "-f -"
```

**Hedef bayrağı zorunlu.** CLI'ın varsayılan hedefi artık yerel stack: bayraksız `db push --dry-run` 2026-11-22'de yereli kontrol edip "up to date" dedi. `--linked` hâlâ çalışıyor ama v4'te kalkacak, yerine `--remote` kullan.

Önce migration yerelde `db reset` ile uygulanmalı ve `tests/` temiz geçmeli. Geri dönüş yolu bir sonraki migration'dır: önceki fonksiyon gövdesi git'teki eski migration dosyasında durur. Canlıya push bir dış eylemdir, geliştiricinin açık onayı olmadan yapılmaz.

Bu dosya aynı zamanda "migration'lar tek başına çalışan bir veritabanı üretiyor mu?" sorusunun da cevabı: `authenticated` rolünün izinleri artık [`migrations/20260727223000_codify_role_grants.sql`](migrations/20260727223000_codify_role_grants.sql) içinde tanımlı, test fixture'ı hiçbir ek `GRANT` vermiyor. İzinler yanlışsa RLS kontrolleri "yanlış nedenle geçmek" yerine `permission denied` ile düşer.

## Canlı Auth ayarları (Dashboard, elle)

Bu ayarlar migration değil; `config.toml` yalnızca local stack'i ayarlar. Canlıda Dashboard'dan girilir:

- **Authentication → Emails → SMTP Settings:** custom SMTP açık. Host `mail-eu.smtp2go.com`, port `2525` (alternatif `587`), kullanıcı SMTP2GO'daki `splitsnap-auth` (SMTP2GO kullanıcı adları tüm SMTP2GO'da tekil olmak zorunda) (şifresi SMTP2GO'da). Gönderen `noreply@borak.dev`, ad `SplitSnap`. Bu SMTP kullanıcısında tıklama/açılma takibi **kapalı** olmalı: takip linkleri yeniden yazar ve sıfırlama token'ını bozar.
- **Authentication → URL Configuration:** Site URL `https://splitsnap.borak.dev`; Redirect URLs listesinde `https://splitsnap.borak.dev/reset-password` ve `https://splitsnap.borak.dev/verify-email`. Listede olmayan bir `redirectTo` Site URL'e düşer.
- **Authentication → Sign In / Providers → Email:** **Confirm email** açık (1.4.0 ile zorunlu; mevcut hesaplar önceden onaylı olduğundan etkilenmez).
- **Authentication → Sign In / Providers → Apple:** etkin. **Client IDs:** `dev.borak.splitsnap` (native `signInWithIdToken` akışında Bundle ID yeterlidir; Services ID gerekmez). **Skip nonce check:** kapalı (uygulama SHA-256 nonce gönderir).
- **Authentication → Sign In / Providers → Google:** etkin. **Client IDs:** Google Cloud'daki Web Client ID ve iOS Client ID virgülle ayrılmış olarak (`<web-id>,<ios-id>`). **Skip nonce check:** **açık** — ücretsiz `@react-native-google-signin/google-signin` iOS sürümü özel nonce geçmeyi desteklemediği için zorunludur.
- **Edge Function `delete-account` Apple gizli anahtarları (App Store 5.1.1(v)):** Apple ile giriş yapmış hesapların silinmesinde `/auth/token` + `/auth/revoke` çağrısı için `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (`.p8` PEM içeriği; opsiyonel `APPLE_CLIENT_ID`, varsayılan `dev.borak.splitsnap`) Supabase secret olarak tanımlanır ve `supabase functions deploy delete-account` ile yayınlanır.
- **Yerel stack'te sosyal giriş testi:** `supabase/config.toml` içindeki `[auth.external.apple]` (`client_id = "dev.borak.splitsnap"`) ve `[auth.external.google]` (`skip_nonce_check = true`) açıktır; Google testi için `supabase start` öncesinde shell'de `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID="<web-id>,<ios-id>"` tanımlanır (`.env.example` içine bakınız).
- **Authentication → Emails → Templates → Confirm signup:** konu `SplitSnap E-posta Doğrulama`, gövde `supabase/templates/confirmation.html` dosyasının tamamı.
- **Authentication → Emails → Templates → Reset Password:** konu `SplitSnap Şifre Sıfırlama`, gövde `supabase/templates/recovery.html` dosyasının tamamı. Şablon değişince ikisini birlikte güncelle.
- **Authentication → Rate Limits:** custom SMTP açılınca e-posta sınırı saatte 30'a çıkar; kullanıcı başına en az 60 sn aralık kalır (uygulamadaki "Tekrar Gönder" sayacı da 60 sn).
- **Universal link:** `/reset-password` ve `/verify-email` yolları `website/.well-known/apple-app-site-association` içinde. Apple bu dosyayı kendi CDN'inden önbellekler; site deploy'undan sonra yeni yol cihazlara gecikmeli ulaşabilir.

## Denetim (prod, salt okunur)

[`audit/expense_integrity_audit.sql`](audit/expense_integrity_audit.sql) — Supabase SQL editor'a olduğu gibi yapıştırılabilir; yalnızca okur. Beş sorgu:

1. Payları veya ödeyenleri toplamı tutmayan harcamalar
2. Grup başına üye net bakiyeleri — `net_toplam` her grupta `0.00` olmalı, değilse uygulamanın asla kapatamayacağı bir bakiye var demektir
3. Gruba hiç ait olmamış bir kullanıcıya ait pay/ödeyen satırları (bakiye matematiğinden sessizce düşerler)
4. Hiç ödeyen satırı olmayan harcamalar
5. Sprint #6 kısıtlarına takılacak ödemeler: kendine ödeme (`20261122200000` push'undan önce boş olmalı, yoksa push düşer) ve grupta olmayan karşı taraf (yalnızca rapor)

`20260727215500` öncesinde RPC'ler gelen payları doğrulamadığı için 1. sorgunun boş dönmesi garanti değil; migration yeni bozuk satırı engeller, eskisini onarmaz.

## `activity_log` arşivi (`pg_cron`)

[`docs/DATABASE.md`](../docs/DATABASE.md) P6: eski satırları `activity_log_archive` tablosuna taşıma. `pg_cron` her Supabase planda aynı şekilde açılmaz; bu yüzden **ayrı migration olarak zorunlu koyulmadı**.

**Dashboard'ta:** Database → Extensions → `pg_cron` etkinleştir (mümkünse). Ardından SQL Editor'da örnek job (tarih eşiğini ihtiyaca göre değiştir):

```sql
-- Örnek: 90 günden eski kayıtları arşive taşı (tek transaction)
-- İlk çalıştırmadan önce cron.schedule sözdizimini pg_cron sürümünüze göre doğrulayın.

select cron.schedule(
  'archive-old-activity-log',
  '0 3 * * *', -- her gece 03:00 UTC
  $$
  insert into public.activity_log_archive (
    id, group_id, actor_id, action, entity_type, entity_id, details, created_at
  )
  select id, group_id, actor_id, action, entity_type, entity_id, details, created_at
  from public.activity_log
  where created_at < now() - interval '90 days';

  delete from public.activity_log
  where created_at < now() - interval '90 days';
  $$
);
```

Cron kullanılamıyorsa aynı `INSERT … SELECT` + `DELETE` bloğunu periyodik olarak SQL Editor'dan çalıştırın.

## RPC'ler (istemci)

| Fonksiyon | Amaç |
|-----------|------|
| `join_group_by_invite(code)` | Grup `invite_code` ile katıl / `left_at` kaldır |
| `lookup_user_by_friend_code(code)` | Arkadaş `user_invite_code` ile profil özeti |
| `send_friend_request_by_code(code)` | İstek oluştur |

`authenticated` rolüne `EXECUTE` verilmiştir; doğrudan tablo `INSERT` politikaları kapalıdır (grup üyeliği / arkadaşlık RPC ve trigger'lar üzerinden).
