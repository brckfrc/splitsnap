# Release Notes (App Store "What's New")

The text pasted into App Store Connect, kept here so it is written while the work is fresh and
archived once it ships. Style: `docs/AGENTS.md` → *Release Notes Guidelines* (user benefit, no
library names or versions, no emoji; Turkish first, English for later localisation).

How it is kept:

- **While working:** a PR that changes something a user can see or feel adds one line under
  *Unreleased*, in both languages. Internal work (tests, CI, docs, server-only changes that are
  already live for every version) does not.
- **On release day:** check *Unreleased* against the commits since the last release tag
  (`git log --oneline <last tag>..main`; the Release workflow lists them in its run summary),
  polish it, then rename the section to the version and build that shipped and start a new empty
  *Unreleased* above it.
- Notes describe the change **since the last version on the App Store**, not since the last
  build: builds that never left TestFlight do not reset the list.
- **OTA updates** (`mode=ota`, tags `v<version>-ota.<n>`) never appear in App Store "What's New".
  Log each shipped OTA under its live version in a `#### OTA` subsection (date, tag, short update
  id, and a one-line user-facing summary).

---

## Unreleased

**TR**

- Yanlış girilen bir ödemeyi artık silebilirsiniz; borç yeniden görünür.
- Önerilen ödemenin bir kısmını kaydedebilirsiniz: "Farklı tutar".
- Uygulamanın yeni bir sürümü çıktığında ana ekranda haber veriliyor.
- Birden fazla ödeyen seçerken dokunduğunuz kişi, tutar yazmadan da seçili görünüyor.
- Ödeme özetinde önerilerin nasıl hesaplandığı kısaca açıklanıyor.
- Harcama ya da ödeme kaydettiğinizde ekranın üstünde kısa bir onay görünüyor.
- Bir şey ters gittiğinde uygulama artık neyin olmadığını Türkçe ve anlaşılır biçimde söylüyor.
- Çok sayıda harcaması olan gruplarda bakiyeler artık her zaman tam hesaplanıyor.

**EN**

- A payment entered by mistake can be deleted; the debt shows again.
- You can record part of a suggested payment: "Other amount".
- The home screen now tells you when a new version of the app is out.
- When several people paid, the person you tap is marked right away, before you type an amount.
- The payment summary explains briefly how suggestions are worked out.
- Saving an expense or a payment now shows a short confirmation at the top of the screen.
- When something goes wrong, the app now says clearly what did not work.
- Balances are now always complete in groups with a very large number of expenses.

---

## Shipped

1.2.1 onwards: archived from this file with both languages, as pasted into App Store Connect.
1.2.0 and earlier: archived from the developer's notes on 2026-11-22, English only (App Store
Connect has the Turkish under each version). 1.0.0's notes were not kept.

### 1.4.0 (Build 24)

Submitted for review on 2026-12-25 (Turkish text pasted), automatic release. Covers everything since 1.3.2 (Build 20, tag
`v1.3.2-build.20`). Builds 21 and 22 stayed on TestFlight, 23 was never packaged. The backend moved to our own server the
same night; users do not see that, so it is not in the text.

**TR**

```text
Yenilikler:
• Apple ve Google ile giriş: Yeni hesap açarken ya da oturum açarken Apple veya Google hesabınızla tek dokunuşla devam edebilirsiniz.
• E-posta doğrulama: Yeni hesaplar kayıt sonrasında e-postadaki bağlantı ya da kodla kolayca doğrulanır.
• İlk kurulum sihirbazı: Yeni kullanıcılar hesap açtıktan sonra görünen adlarını, temalarını ve ilk gruplarını adım adım ayarlayabilir.

İyileştirmeler:
• Kayıt ekranına Gizlilik Politikası bağlantısı eklendi.
• Uygulama sürümü artık Profil ve giriş ekranlarının altında görünüyor.
• Girişten sonra gruplarınız yüklenirken artık boş ekran yerine yükleniyor görünümü gösteriliyor.
• Giriş ve kayıt hataları artık daha anlaşılır; arka arkaya yanlış şifre girildiğinde ne kadar beklemeniz gerektiği gösteriliyor.

Düzeltmeler:
• Gece yarısından sonra eklenen harcamalar artık bir önceki günün tarihiyle kaydedilmiyor.
```

**EN**

```text
Features:
• Sign in with Apple and Google: create an account or sign in with one tap using your Apple or Google account.
• Email verification: new accounts can be confirmed right after sign-up with the link or code sent by email.
• Welcome setup wizard: new users can set their display name, pick a theme, and create or join their first group step by step.

Improvements:
• Added a Privacy Policy link on the registration screen.
• The app version is now shown at the bottom of the Profile and sign-in screens.
• After signing in, a loading view is shown while your groups arrive, instead of an empty screen.
• Sign-in and sign-up errors are clearer, and after several wrong passwords the app shows how long to wait.

Fixes:
• Expenses added just after midnight are no longer saved with the previous day's date.
```

#### OTA

_No OTA updates yet (first OTA-capable build is 1.4.0). Format once live: `- YYYY-MM-DD · v1.4.0-ota.1 (a1b2c3): <summary>`._

### 1.3.2 (Build 20)

Saved in App Store Connect and submitted for review on 2026-12-14 (Turkish text pasted). Covers everything since 1.3.1 (Build 19): checked against `git log v1.3.1-build.19..v1.3.2-build.20`; the user-facing changes are fewer requests on launch and group open, the save screen closing without waiting for the reload, and the retry when iOS drops a connection during an edit or delete. Phone smoke test passed the same day.

**TR**

```text
İyileştirmeler:
• Uygulama açılışta ve grup açarken daha az veri bekliyor; ekranlar daha hızlı yükleniyor.
• Harcama kaydedildiğinde ekran artık listenin yenilenmesini beklemeden kapanıyor.

Hata Düzeltmeleri:
• Bir harcamanın tutarını değiştirirken ya da silerken zaman zaman görülen "bağlantı kesildi" hatası giderildi; bağlantı koptuğunda işlem bir kez daha deneniyor.
```

**EN**

```text
Improvements:
• The app waits for less data on launch and when opening a group, so screens load faster.
• Saving an expense now closes the screen without waiting for the list to refresh.

Bug Fixes:
• Fixed an occasional "connection lost" error when changing or deleting an expense; the action is retried once when the connection drops.
```

### 1.3.1 (Build 19)

Saved in App Store Connect and submitted for review on 2026-12-03. Covers everything since 1.3.0 (Build 18): checked against `git log v1.3.0-build.18..v1.3.1-build.19`; the user-facing changes are the expense sort and the sign-out fix.

**TR**

```text
İyileştirmeler:
• Grup harcamaları artık varsayılan olarak en son eklenene göre sıralanıyor; sonradan girilen eski bir fiş listenin başında görünüyor. Harcama tarihine göre sıralama tek dokunuşla seçilebiliyor ve seçiminiz hatırlanıyor.

Hata Düzeltmeleri:
• Bağlantı zayıfken çıkış yapıldığında uygulamanın yarı açık bir oturumda kalması giderildi; çıkış artık her durumda tamamlanıyor.
```

**EN**

```text
Improvements:
• Group expenses are now sorted by most recently added by default, so an older receipt you just entered shows up at the top. Sorting by expense date is one tap away, and your choice is remembered.

Bug Fixes:
• Fixed signing out on a weak connection leaving the app in a half signed-in state; signing out now always completes.
```

### 1.3.0 (Build 18)

Saved in App Store Connect on 2026-12-01. Covers everything since 1.2.1 (Build 17): checked against `git log v1.2.1-build.17..v1.3.0-build.18`; the user-facing change is password reset; the Expo 58.1 update is the foundations line, as in 1.2.1.

**TR**

```text
Yenilikler:
• Şifremi Unuttum: Şifrenizi unuttuysanız giriş ekranından e-postayla yeni bir şifre belirleyebilirsiniz.
• E-postadaki bağlantı uygulamayı doğrudan açar; e-postayı başka bir cihazda okuyorsanız içindeki kodu girmeniz yeterli.
• Yeni şifre kaydedildiğinde hesabınız diğer cihazlarda da güvenle kapatılır.

İyileştirmeler:
• Uygulamanın altyapısı güncellendi; daha kararlı bir deneyim.
```

**EN**

```text
Features:
• Forgot your password: set a new password by email right from the sign-in screen.
• The link in the email opens the app directly; reading it on another device? Just enter the code it contains.
• Saving a new password also signs your account out on your other devices.

Improvements:
• Updated the app's foundations for a more stable experience.
```

### 1.2.1 (Build 17)

Saved in App Store Connect on 2026-11-24. Builds 15 and 16 of the same version were uploaded but never submitted.

Covers everything since 1.2.0, the version on the App Store (submission prep `43d839e`, 2026-07-27): checked against `git log 43d839e..main` on 2026-11-22, which added Sprint #4's settle-up fixes (`3bcbcf7`) to the first draft.

**TR**

```text
İyileştirmeler:
• Ödeme özetindeki döküm artık kaydedilen ödemeleri de gösteriyor ve en üstteki net bakiyeyle birebir tutuyor.
• Kaydedilen bir ödeme, gruptaki diğer kişilerin ekranına anında yansıyor.
• Uygulamanın altyapısı güncellendi; daha kararlı bir deneyim.

Hata Düzeltmeleri:
• Bir borç bu arada değiştiyse ya da kapandıysa, önerilen ödeme artık sessizce kaydedilmiyor; uygulama önce uyarıyor.
• Ödemeyi onaylarken art arda dokununca açılan çift onay penceresi giderildi.
• Koyu modda tarih seçicideki tarihler artık okunaklı.
• "1.234,56" gibi binlik ayraçlı tutarlar doğru okunuyor; belirsiz bir tutarda uygulama uyarı gösteriyor.
• Manuel bölüşümde 1 kuruşluk yuvarlama farkı her tutarda kabul ediliyor.
• Çok küçük bir tutarı eşit bölüştürürken oluşan hata giderildi.
```

**EN**

```text
Improvements:
• The breakdown on the settle-up screen now includes recorded payments and always adds up to the net balance at the top.
• A recorded payment now shows up on the other group members' screens right away.
• Updated the app's foundations for a more stable experience.

Bug Fixes:
• If a debt changed or was already settled in the meantime, a suggested payment is no longer recorded silently; the app warns you first.
• Fixed a double confirmation dialog when tapping repeatedly to confirm a payment.
• Dates in the date picker are now easy to read in dark mode.
• Amounts with thousands separators (such as "1,234.56") are read correctly; an ambiguous amount now shows a warning.
• A one-cent rounding difference in a manual split is now accepted at any amount.
• Fixed an error when splitting a very small amount equally.
```

### 1.2.0 (Build 13)

**EN**

```text
Features:
• The home screen now opens on a summary: what you are owed, what you owe, how much you have spent this month, and the latest activity across all your groups. Tap a balance to see exactly which groups it came from.
• Any unpaid debt is surfaced on a dedicated card at the top of the home screen, one tap away from the settle-up screen.
• When more than one person paid for an expense, you can now record every payer on that single expense.
• A new floating navigation bar with a center add button makes it much faster to pick a group and jump straight into a new expense.
• Receipt photos can be opened full screen, then pinched to zoom and dragged around so the details are actually readable.
• Tap any expense in the settle-up summary to see its full breakdown: who paid how much, each person's share, and how it affects your balance.
• Joining a group now accepts the whole message or link you were sent; the invite code is extracted automatically. Every member of a group can share an invite, not just the person who created it.
• The expense list can be sorted by the date on the receipt or by the date it was added to the app.
• Password fields have an eye button so you can check what you typed.

Improvements:
• Dark mode moved to a true black background, and light mode gained a new layered look.
• Sheets open and close noticeably more smoothly.
• Recent activity is now ordered by when an expense was added, with easy-to-read labels such as Today and Yesterday.
• Choosing a new password now shows a live strength meter alongside clearer form guidance.
• You are asked to sign in again after changing your password, for security.
• Deleting your account moved to a dedicated screen that spells out what will happen.
• Refreshed visual identity on the login and registration screens with the new logo design.
• General performance and stability improvements.

Bug Fixes:
• Receipt photos were not actually being uploaded and never appeared when you reopened a saved expense. This is fixed, and a failed upload is now reported instead of passing silently.
• Fixed the title staying from the previous receipt when you replaced the photo.
• The app claimed it had filled in the details even for an unreadable image. It now clearly says when a receipt could not be read.
• Fixed the invite link being added to the shared message twice.
• Fixed a connection issue that prevented group and expense details from syncing in real time.
```

### 1.1.0 (assumed: the version before 1.2.0; the note did not name it)

**EN**

```text
Features:
• Updated visual identity on login and registration screens with the new logo design.

Improvements:
• Performance improvements and code optimization for a smoother, faster app experience.

Bug Fixes:
• Fixed an issue where group details and expenses occasionally failed to synchronize in real-time.
```
