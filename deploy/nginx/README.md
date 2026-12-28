# Panel himoya sarlavhalari (nginx) — qo'llash tartibi

`issiqlik.yaxshihayot.uz` (panel, statik SPA) javoblariga himoya
sarlavhalarini qo'shish: `X-Content-Type-Options`, `X-Frame-Options`,
`Strict-Transport-Security`, `Referrer-Policy` va Content Security Policy.

| Fayl | Nima |
|---|---|
| `snippets/issiqlik-web-security.conf` | Sarlavhalarning **yagona manbasi** (har biri nima uchun — fayl ichida) |
| `issiqlik-web.conf` | Server bloki **namunasi**: `include` qayerlarga qo'yilishi |

**ESP32 qurilmalariga ta'siri yo'q.** Qurilmalar faqat
`issiqlik-api.yaxshihayot.uz` ga ulanadi; bu o'zgarish faqat panel
blokiga tegadi. API'da bu sarlavhalarni allaqachon backend (helmet) beradi.

**Qayerga:** production server — `84.54.117.152` (DNS shu yerga
ko'rsatadi; zanjir `brauzer → Caddy (TLS) → nginx → dist/`).
⚠️ `161.97.96.229` (Main VPS paneli) — production EMAS: undagi
`issiqlik-web` nginx fayli eski nusxa, uni o'zgartirish hech narsa bermaydi.

---

## 1-bosqich: sarlavhalar + CSP faqat kuzatuvda (Report-Only)

Bu bosqichda CSP **hech narsani bloklamaydi** — brauzer faqat konsolga
yozadi. Panel buzilishi mumkin emas.

```bash
# 1) Panel blokini toping va zaxira nusxa oling
grep -rl "issiqlik.yaxshihayot.uz" /etc/nginx/
F=/etc/nginx/sites-enabled/<topilgan-fayl>       # ⚠️ o'zingiznikini qo'ying
sudo cp -a "$F" "/root/$(basename "$F").bak-$(date +%F)"

# 2) Snippet'ni joyiga qo'ying (repodan)
sudo install -m 644 deploy/nginx/snippets/issiqlik-web-security.conf \
     /etc/nginx/snippets/issiqlik-web-security.conf

# 3) O'z add_header'i bor location'larni toping
grep -n "location\|add_header" "$F"
```

4) `$F` ichida `include` qo'shing (namuna — `issiqlik-web.conf`):

```nginx
include /etc/nginx/snippets/issiqlik-web-security.conf;
```

* `server { … }` ichiga — bir marta;
* **va** o'z `add_header`'i bor **har bir** `location { … }` ichiga
  (odatda `location = /index.html` va `location /assets/`).

> ⚠️ Eng ko'p uchraydigan xato. nginx'da `location` ichida bitta
> `add_header` bo'lsa ham, `server{}` dagi BARCHA `add_header`lar o'sha
> location uchun yo'qoladi. Faqat `server{}` ga yozilsa, `index.html` va
> SPA yo'llari (`/boilers/…`, `/map`) sarlavhasiz qoladi. Mahalliy
> sinovda shu holat aynan takrorlangan: `include`lar location'lardan olib
> tashlanganda 5 ta sarlavhadan 0 tasi qoldi.

`listen`, `server_name`, `root` va certbot / deploy menejeri qo'shgan
qatorlarga tegmang.

Blok statikni o'zi bermay, `proxy_pass` bilan Node jarayoniga uzatsa
(masalan, `npm run start:prod` → `serve -s dist`) — tartib AYNAN shu:
`proxy_pass` qoladi, `include` server{} ga va o'z `add_header`'i bor
location'larga qo'shiladi. `add_header` proxy javobiga ham qo'llanadi.

```bash
# 5) Tekshirish va qo'llash — RESTART EMAS, reload (ulanishlar uzilmaydi)
sudo nginx -t && sudo systemctl reload nginx
```

### Tekshirish

```bash
H=https://issiqlik.yaxshihayot.uz
A=$(curl -s "$H/" | grep -oE '/assets/[^"]+\.js' | head -1)
for p in / /boilers/tekshiruv /map /index.html "$A" /assets/yoq-fayl.js; do
  echo "== $p"
  curl -sI "$H$p" | grep -iE '^(http/|x-content-type|x-frame|strict-transport|referrer-policy|content-security|cache-control)'
done
```

Kutilgan natija — **har bir** yo'lda (404 ham) shu 5 sarlavha, har biri
**bir marta**:

```
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
strict-transport-security: max-age=31536000; includeSubDomains
referrer-policy: strict-origin-when-cross-origin
content-security-policy-report-only: default-src 'self'; …
```

* Biror sarlavha **ikki marta** chiqsa — uni yana kimdir qo'shyapti
  (Caddyfile'dagi `header` yoki nginx orqasidagi ilova). Bitta joyda
  qoldiring: ikkita CSP bo'lsa brauzer ikkalasini birga qo'llaydi.
* `/assets/yoq-fayl.js` (404) da `cache-control` **bo'lmasligi** kerak —
  ataylab: 404 bir yilga keshlanib qolmasin.

---

## 2-bosqich: CSP'ni majburiy qilish

**Qachon:** 1-bosqichdan keyin kamida bir necha kun, quyidagilar
bajarilgach:

1. Panel admin va tuman mas'uli bilan ochilgan: Umumiy ko'rinish,
   Xarita (tuman tanlash, qozonxona popup'i, 3D), Kotyol tafsiloti,
   ESP32 modullari, Muassasalar, XAVF, Ogohlantirishlar, Proshivka
   (fayl yuklash), Excel eksport, Sozlamalar.
2. Brauzer konsolida (F12 → Console, filtr: `Refused`)
   **`[Report Only] Refused to …`** degan yozuv yo'q.

Mahalliy sinovda (2026-12-28) siyosat **majburiy** rejimda 19 sahifada
tekshirilgan: birorta buzilish yo'q, xarita (MapLibre `blob:` worker,
OpenFreeMap taylari) ishlaydi.

**Qanday:** snippet'da faqat sarlavha nomi o'zgaradi, siyosat matni
o'sha-o'sha:

```bash
S=/etc/nginx/snippets/issiqlik-web-security.conf
sudo cp -a "$S" "/root/issiqlik-web-security.conf.bak-$(date +%F)"
sudo sed -i 's/add_header Content-Security-Policy-Report-Only /add_header Content-Security-Policy /' "$S"
sudo nginx -t && sudo systemctl reload nginx
curl -sI https://issiqlik.yaxshihayot.uz/ | grep -i '^content-security-policy:'
```

Keyin panelni yana ochib, konsolda `Refused to` yo'qligini tekshiring.

⚠️ API manzili yoki xarita manbasi o'zgarsa (`.env.production`:
`VITE_API_URL`, `VITE_SOCKET_URL`, `VITE_BASEMAP_URL`,
`VITE_MAP_TILES_URL`, `VITE_MAP_GLYPHS_URL`), yangi domen CSP'dagi
`connect-src` ga **o'sha relizda** qo'shiladi — aks holda 2-bosqichda
panel ma'lumotsiz yoki xarita fonsiz qoladi.

---

## Orqaga qaytarish

```bash
# Hammasini — zaxira nusxadan
sudo cp -a "/root/<fayl>.bak-<sana>" "$F"
sudo nginx -t && sudo systemctl reload nginx

# Faqat CSP — snippet'da CSP qatorini izohga oling (# bilan), keyin reload
```

⚠️ **HSTS orqaga qaytmaydi**: sarlavhani olib tashlash brauzerlarni
"unutishga" majburlamaydi, ular 1 yil davomida faqat HTTPS bilan ulanadi.
Panel baribir faqat HTTPS'da ishlaydi (Caddy), shuning uchun bu xavfsiz.
`includeSubDomains` faqat `*.issiqlik.yaxshihayot.uz` ga tegishli —
`issiqlik-api.yaxshihayot.uz` va `yaxshihayot.uz` ga ta'sir qilmaydi.

---

## Saqlangan XSS: qurilma matni panelda

Qurilma yuborgan matnlar (`institution_name`, `district`, `object_type`)
server tomonda **rad etilmaydi** — qurilma ishlayveradi. Himoya
**chiqishda**:

* React matnni o'zi escape qiladi — oddiy `{qiymat}` xavfsiz.
* Xarita kartalari HTML satr sifatida quriladi — u yerda **har bir**
  qiymat `esc()` dan o'tadi (`src/features/map/engine/geometry.ts`,
  `markers.ts`).
* Server ma'lumotini `dangerouslySetInnerHTML` / `innerHTML` ga
  **bermang**. HTML satr yig'ish shart bo'lsa — har qiymatni `esc()` ga
  o'rang (son bo'lsa ham).
* CSP (`script-src 'self'`, `script-src-attr 'none'`) — ikkinchi qavat:
  escape biror joyda tushib qolsa ham, kiritilgan `<script>` /
  `onerror=` ishlamaydi (2-bosqichdan keyin).

**Sinov:** sinov qurilmasi nomini `<b>test</b>` qiling — panelda qalin
"test" emas, aynan `<b>test</b>` matni ko'rinishi kerak (ro'yxatlar,
kotyol sahifasi, xarita popup'i). Mahalliy sinovda
`<b>test</b><img src=x onerror=alert(1)>` qurilma orqali yuborilgan:
hamma joyda oddiy matn, `alert` ishlamagan.
