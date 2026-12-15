# TATİLPLANLA

Arkadaş grupları, çiftler ve aileler için ortak tatil planlama uygulaması. Next.js 16, React 19, TypeScript, Tailwind CSS 4, Supabase (PostgreSQL, Auth, Realtime, Storage). Türkçe ve İngilizce, açık ve koyu tema, telefona kurulabilir.

**Para transferi yoktur.** Uygulama yalnızca elle girilen harcama ve ödeme kayıtlarını tutar, borçları hesaplar. Banka, sanal POS ya da kart entegrasyonu içermez.

## Bu bilgisayarda çalıştırma

Gerekenler: Node.js 22+ ve çalışan Docker Desktop.

```powershell
npm install
npm run db:start
npm run build
npm start
```

Adres: http://localhost:3000. Geliştirirken `npm run build` ve `npm start` yerine `npm run dev` kullan. Durdurmak için uygulamada Ctrl+C, veritabanında `npm run db:stop` (veriler saklanır).

İlk kurulumda önce `.env.example` dosyasını `.env.local` olarak kopyala ve `db:start` yerine `npm run db:keys` çalıştır. Bu komut veritabanını sana özel anahtarlarla başlatır ve değerleri `.env.local` dosyasına yazar. `CRON_SECRET` ve `DEMO_PASSWORD` için kendi değerini belirle.

| Araç | Adres |
| --- | --- |
| Supabase Studio (veritabanı) | http://127.0.0.1:55323 |
| Yerel posta kutusu (gönderilen e-postalar) | http://127.0.0.1:55324 |

Yerel Supabase'in yönetim ekranı ve veritabanı portu aynı ağdaki cihazlardan erişilebilir. Gerçek kişisel belgeler için bulut kurulumunu kullan, ortak ağlarda Windows güvenlik duvarını açık tut.

### Örnek veri

`npm run db:seed` dört örnek hesap, "Yol Arkadaşları" grubunu ve dört tatili oluşturur. Tekrar çalıştırılırsa yalnızca örnek grubu yeniler. Hesaplar `ada@` (platform yöneticisi), `mert@`, `elif@` ve `can@demo.tripcrew.test`. Ortak şifre `.env.local` içindeki `DEMO_PASSWORD` satırındadır. Oteller, biletler ve tutarlar örnektir ve ekranda "Örnek" diye işaretlidir.

**Dikkat:** `npm run db:reset` bütün veritabanını siler.

### Bildirim zamanlayıcısı

Yaklaşan ödeme ve aktivite hatırlatmaları için ayrı bir pencerede `npm run cron` çalıştır. 10 dakikada bir `/api/cron` adresini çağırır.

### Başka ağdan deneme (geçici tünel)

```powershell
npm run build
npm run tunnel
```

Ekrana yazılan `https://….trycloudflare.com` adresi her ağdan açılır. Pencere kapanınca ya da bilgisayar uyuyunca erişim kesilir, sonraki açılışta adres değişir. [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/) kurulu olmalıdır. Tünelden yalnızca uygulama ve tarayıcının kullandığı API'ler geçer, veritabanı yönetim ekranı geçmez. Adresi bilen herkes kayıt olabilir, ama yalnızca davet edildiği grubu görür. Şifre yenileme e-postaları yerel posta kutusunda kalır.

## Kalıcı olarak internete açma

1. [supabase.com](https://supabase.com) üzerinde proje aç. Sırayla `npx supabase@2.58.5 login`, `npx supabase@2.58.5 link --project-ref PROJE_KODU` ve `npx supabase@2.58.5 db push` çalıştır. Tablolar, güvenlik kuralları ve dosya alanları bu adımda kurulur.
2. Authentication, URL Configuration bölümünde Site URL olarak alan adını, Redirect URLs listesine `https://ALAN_ADIN/**` adresini ekle. E-posta doğrulamasını açık bırak ve kendi SMTP sunucunu tanımla.
3. Uygulamayı aşağıdaki yollardan biriyle yayınla.
4. Siteden hesap aç, sonra `.env.local` canlı projeyi gösterirken `npm run make-admin -- e-posta@adresin` ile kendini platform yöneticisi yap.

Her yolda şu ortam değişkenleri gerekir:

| Değişken | Ne zaman okunur | Değer |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | derleme ve çalışma | `https://PROJE_KODU.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | derleme ve çalışma | Supabase anon (publishable) anahtarı |
| `NEXT_PUBLIC_SITE_URL` | derleme ve çalışma | `https://ALAN_ADIN` |
| `SUPABASE_SERVICE_ROLE_KEY` | yalnızca çalışma, **gizli** | Supabase service role (secret) anahtarı |
| `CRON_SECRET` | yalnızca çalışma, **gizli** | uzun ve rastgele bir değer |

`NEXT_PUBLIC_` değerleri değişirse uygulamayı yeniden derle. İsteğe bağlı anahtarlar `.env.example` dosyasındadır.

### Coolify

1. New Resource, Public ya da Private Repository: bu depoyu ve `main` dalını seç. Build Pack: **Dockerfile**.
2. Ports Exposes: `3000`. Domain: `https://ALAN_ADIN`.
3. Tablodaki değişkenleri ekle. `NEXT_PUBLIC_` ile başlayanlarda "Build Variable" açık, gizli olanlarda kapalı olsun.
4. Health check yolu `/api/health` (imajın içinde hazır gelir). Deploy'a bas.

Supabase'i de Coolify'da barındırabilirsin. O zaman adresi HTTPS ile dışarı açık olmalı, tabloları 1. adımdaki `link` yerine `npx supabase@2.58.5 db push --db-url VERITABANI_ADRESI` ile kur.

### Render

1. New, Blueprint: bu depoyu seç. `render.yaml` servisi kurar ve değerleri sorar, `CRON_SECRET` kendiliğinden üretilir.
2. Adres `https://tatilplanla.onrender.com` değilse `NEXT_PUBLIC_SITE_URL` değerini düzeltip yeniden derle.

Ücretsiz planda uygulama kullanılmayınca uyur, ilk açılış yavaşlar ve hatırlatmalar gecikir. Sürekli açık kalması için ücretli plan seç.

### Uyumayı önleme

Ücretsiz planlarda iki şey uykuya geçer. `.github/workflows` içindeki iki iş akışı bunu önler:

- `site-keepalive.yml` siteyi 5 dakikada bir açar, Render 15 dakika sonra uyumaz.
- `supabase-keepalive.yml` üç günde bir veritabanına küçük bir kayıt yazar, Supabase bir hafta sonra projeyi durdurmaz. Depo ayarlarında `SUPABASE_URL` ve `SUPABASE_ANON_KEY` secret'ları gerekir.

### Zamanlayıcı

Docker imajında `INTERNAL_CRON=true` gelir: uygulama hatırlatmaları 10 dakikada bir kendi gönderir. Birden fazla kopya çalıştırırsan kapat ve tek bir zamanlayıcıdan `Authorization: Bearer CRON_SECRET` başlığıyla `/api/cron` adresini çağır. Vercel'de `vercel.json` günde bir çalışır.

Telefona kurma ve tarayıcı bildirimi HTTPS ister (localhost hariç). iPhone'da bildirim için önce "Ana Ekrana Ekle" gerekir.

## Anahtar isteyen özellikler

Anahtarları ortam değişkeni olarak ya da uygulamadaki Yönetim ekranında girebilirsin. Ekranda girilenler geri gösterilmez.

| Özellik | Gereken | Anahtar yokken |
| --- | --- | --- |
| Yapay zekâ asistanı | `ANTHROPIC_API_KEY` | Eksik hazırlık listesi ve bütçe kontrolü hesapla üretilir, plan elle yapılır |
| E-posta bildirimi | `SMTP_*` | Uygulama içi bildirim çalışır |
| Tarayıcı bildirimi | `VAPID_*` (`npx web-push generate-vapid-keys`) | Uygulama içi bildirim çalışır |
| Google ile giriş | Google Cloud OAuth istemcisi, Supabase'de Google sağlayıcısı, `NEXT_PUBLIC_GOOGLE_AUTH=true` | Düğme gizlenir, e-posta ile girilir |
| WhatsApp bildirimi | WhatsApp Cloud API, onaylı `tatilplanla_notification` şablonu (iki değişken) | Özetler "WhatsApp'ta paylaş" ile elle gönderilir |

Google için Cloud Console'da yetkili yönlendirme adresi `https://PROJE_KODU.supabase.co/auth/v1/callback` olmalıdır.

## Veri kaynakları

Anahtar istemezler: Open-Meteo (hava, şehir), OpenStreetMap üzerinden Nominatim, Overpass ve Photon (adres, mekân), OSRM (rota), OpenFreeMap (harita), Wikimedia Commons (fotoğraf), Avrupa Merkez Bankası kurları. Bunlar ücretsiz ortak sunuculardır, yoğun kullanımda yavaşlayabilir. Yoğun trafikte kendi sunucunu ya da ücretli planı kullan (`OVERPASS_URL`).

Bu kaynaklarda kullanıcı puanı ve canlı fiyat yoktur. Uygulama bunları uydurmaz: puanı elle yazarsın ya da "Puan ve yorumlar" bağlantısıyla Google Haritalar'da açarsın, elle yazılan tahminler "tahmini" diye görünür.

## Güvenlik

- Her tabloda satır düzeyinde güvenlik açıktır, bir grubun verisini yalnızca üyeleri okur.
- Belgeler ve kişisel harcamalar varsayılan olarak yalnızca sahibine görünür, paylaşım kişi bazında açılır. Dosyalar süreli bağlantıyla açılır.
- `SUPABASE_SERVICE_ROLE_KEY` yalnızca sunucuda kullanılır.
- Çevrimdışı saklanan sayfalar ve belgeler çıkış yapınca cihazdan silinir.

## Testler

```powershell
npm test            # borç, paylaşım, taksit, çakışma, ortak tarih hesapları
npm run test:db     # gruplar arası yalıtım ve dosya izinleri (yerel Supabase)
npm run test:e2e    # tarayıcı testleri, masaüstü ve telefon (çalışan uygulama ve örnek veri)
```

Çevrimdışı testi için üretim sunucusu çalışırken `$env:E2E_OFFLINE='1'` ayarla. Testler Microsoft Edge kullanır, başka tarayıcı için `PW_CHANNEL`.

## Klasörler

`src/app` sayfalar ve sunucu uçları, `src/components` arayüz, `src/lib` hesaplar ve ortak kod, `supabase/migrations` veritabanı, `scripts` yardımcılar, `tests` testler.
