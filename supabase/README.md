# Supabase (SplitSnap)

Şema tek kaynak: [`docs/DATABASE.md`](../docs/DATABASE.md).

> **Ortam:** Geliştirme **yerelde** yapılıyor. Simülatör `.env.development.local` üzerinden bu yerel yığına bağlanıyor, production build ise EAS ortam değişkenleriyle canlıya. `supabase db reset` migration'ları ve [`seed.sql`](seed.sql)'i uygular. Seed, yerel test hesaplarını (`deniz@` / `mert@` / `sude@borak.dev`, şifre `localdev123`, sadece yerelde geçerli) ve Test grubu'nu kurar. Kurulum: [`docs/DEVELOPMENT_WORKFLOW.md`](../docs/DEVELOPMENT_WORKFLOW.md) §1.

## Migrations

- Hafta 3 çekirdek şema: [`migrations/20260405140000_week3_core.sql`](migrations/20260405140000_week3_core.sql) (`profiles`, `friend_requests`, `groups`, `group_members`, `activity_log`, `activity_log_archive`, RLS, RPC'ler, Realtime).
- Hafta 4 harcama / settlement şeması: [`migrations/20260412140000_week4_expenses.sql`](migrations/20260412140000_week4_expenses.sql) (`expenses`, `expense_shares`, `settlements`, RLS, Realtime).

Canlıya uygulamak: aşağıdaki *Canlıya migration push*.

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
| [`tests/applied_migrations_test.sql`](tests/applied_migrations_test.sql) | 4 vaka: release workflow'unun okuduğu migration listesi; `anon` listeyi alır, tabloyu doğrudan okuyamaz |
| [`tests/expense_payer_preservation_test.sql`](tests/expense_payer_preservation_test.sql) | 8 vaka: `p_payers` gönderilmeyen düzenlemede ödeyenin korunması (korunur, tutar değiştiyse oranlanır, hiç yoksa `paid_by`'a düşer; açık `p_payers` hâlâ kazanır) |

## Canlıya migration push (kontrollü)

Canlı 24 Aralık 2026'dan beri kendi sunucumuzda (`https://api.splitsnap.borak.dev`). Betik veritabanına SSH tüneliyle bağlanır; veritabanı portu dışarıya kapalıdır.

```bash
SPLITSNAP_SSH=<sunucu> scripts/self-host/migrate.sh          # yalnız bekleyenleri gösterir
SPLITSNAP_SSH=<sunucu> scripts/self-host/migrate.sh --push   # yedek alır, onay ister, uygular, listeyi yeniden basar
```

**Çıplak `supabase db push --remote` kullanma:** hâlâ eski, salt okunur barındırılan projeyi hedefler. Release workflow'u OTA yayınlamadan önce canlının migration listesini `applied_migrations()` ile kendisi kontrol eder.

Önce migration yerelde `db reset` ile uygulanmalı ve `tests/` temiz geçmeli. Geri dönüş yolu bir sonraki migration'dır: önceki fonksiyon gövdesi git'teki eski migration dosyasında durur. Canlıya push bir dış eylemdir, geliştiricinin açık onayı olmadan yapılmaz.

Bu dosya aynı zamanda "migration'lar tek başına çalışan bir veritabanı üretiyor mu?" sorusunun da cevabı: `authenticated` rolünün izinleri artık [`migrations/20260727223000_codify_role_grants.sql`](migrations/20260727223000_codify_role_grants.sql) içinde tanımlı, test fixture'ı hiçbir ek `GRANT` vermiyor. İzinler yanlışsa RLS kontrolleri "yanlış nedenle geçmek" yerine `permission denied` ile düşer.

## Canlı Auth ayarları (sunucuda, dosyada)

Bu ayarlar migration değil; `config.toml` yalnızca local stack'i ayarlar. Canlıda Dashboard yok: Auth ayarları altyapı reposundaki `supabase/docker-compose.splitsnap.yml` dosyasında ve sunucudaki `.env`'dedir. Değişiklik PR ile gider, merge deploy eder. Yerelle aynı kalması gerekenler:

- **SMTP:** `mail-eu.smtp2go.com`, port `2525`, kullanıcı `splitsnap-auth`, gönderen `noreply@borak.dev` / `SplitSnap`. SMTP2GO'da bu kullanıcının tıklama ve açılma takibi **kapalı** olmalı: takip linkleri yeniden yazar ve sıfırlama token'ını bozar.
- **URL'ler:** Site URL `https://splitsnap.borak.dev`; izinli yönlendirmeler `/reset-password` ve `/verify-email`. Listede olmayan bir `redirectTo` Site URL'e düşer.
- **E-posta onayı açık** (1.4.0 ile zorunlu). **Var olan e-postayla kayıt** `user_already_exists` döner: `GOTRUE_SMS_AUTOCONFIRM=true` bunu sağlar. E-posta ve telefon onayı birlikte açıkken Auth hesabın var olduğunu gizler ve uygulama hiç gelmeyecek kodu bekletir (25 Aralık 2026'da görüldü).
- **Apple:** client ID `dev.borak.splitsnap`, nonce kontrolü açık (uygulama SHA-256 nonce gönderir); Services ID gerekmez. **Google:** `<web-id>,<ios-id>`, nonce kontrolü **kapalı**, çünkü ücretsiz `@react-native-google-signin/google-signin` iOS'ta nonce geçirmeyi desteklemiyor.
- **`delete-account` için Apple anahtarları (App Store 5.1.1(v)):** `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`; sunucudaki `.env.functions`'ta.
- **E-posta şablonları:** `supabase/templates/confirmation.html` (konu `SplitSnap E-posta Doğrulama`) ve `recovery.html` (`SplitSnap Şifre Sıfırlama`); `scripts/self-host/deploy-backend.sh` kopyalar.
- **Sınırlar:** saatte 30 e-posta, kullanıcı başına en az 60 sn aralık (uygulamadaki "Tekrar Gönder" sayacı da 60 sn).
- **Yerel stack'te sosyal giriş testi:** `supabase/config.toml` içindeki `[auth.external.apple]` ve `[auth.external.google]` açıktır; Google için `supabase start` öncesinde `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID="<web-id>,<ios-id>"` tanımlanır (`.env.example`).
- **Universal link:** `/reset-password` ve `/verify-email` yolları `website/.well-known/apple-app-site-association` içinde. Apple bu dosyayı kendi CDN'inden önbellekler; site deploy'undan sonra yeni yol cihazlara gecikmeli ulaşabilir.

## Denetim (prod, salt okunur)

[`audit/expense_integrity_audit.sql`](audit/expense_integrity_audit.sql) — canlıda sunucudaki `psql` ile çalıştırılır; yalnızca okur. Beş sorgu:

1. Payları veya ödeyenleri toplamı tutmayan harcamalar
2. Grup başına üye net bakiyeleri — `net_toplam` her grupta `0.00` olmalı, değilse uygulamanın asla kapatamayacağı bir bakiye var demektir
3. Gruba hiç ait olmamış bir kullanıcıya ait pay/ödeyen satırları (bakiye matematiğinden sessizce düşerler)
4. Hiç ödeyen satırı olmayan harcamalar
5. Sprint #6 kısıtlarına takılacak ödemeler: kendine ödeme (`20261122200000` push'undan önce boş olmalı, yoksa push düşer) ve grupta olmayan karşı taraf (yalnızca rapor)

`20260727215500` öncesinde RPC'ler gelen payları doğrulamadığı için 1. sorgunun boş dönmesi garanti değil; migration yeni bozuk satırı engeller, eskisini onarmaz.

## `activity_log` arşivi (`pg_cron`)

[`docs/DATABASE.md`](../docs/DATABASE.md) P6: eski satırları `activity_log_archive` tablosuna taşıma. `pg_cron` her Supabase planda aynı şekilde açılmaz; bu yüzden **ayrı migration olarak zorunlu koyulmadı**.

Canlıda `pg_cron` kurulu değil. Kurulursa örnek job (tarih eşiğini ihtiyaca göre değiştir):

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

Cron kullanılamıyorsa aynı `INSERT … SELECT` + `DELETE` bloğunu sunucudaki bir zamanlayıcıdan çalıştırın.

## RPC'ler (istemci)

| Fonksiyon | Amaç |
|-----------|------|
| `join_group_by_invite(code)` | Grup `invite_code` ile katıl / `left_at` kaldır |
| `lookup_user_by_friend_code(code)` | Arkadaş `user_invite_code` ile profil özeti |
| `send_friend_request_by_code(code)` | İstek oluştur |

`authenticated` rolüne `EXECUTE` verilmiştir; doğrudan tablo `INSERT` politikaları kapalıdır (grup üyeliği / arkadaşlık RPC ve trigger'lar üzerinden).
