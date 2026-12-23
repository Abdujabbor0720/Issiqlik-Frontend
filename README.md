# Issiqlik — frontend

Qozonxonalarni real vaqtda monitoring qilish tizimining veb-interfeysi.

**Stek:** React 19 · Vite · TypeScript · Tailwind CSS v4 · Zustand ·
TanStack Query · MapLibre GL · Recharts · Socket.IO

Backend alohida papkada: `../Issiqlik`

---

## 1. Ishga tushirish

```bash
npm install
cp .env.example .env     # VITE_API_URL ni tekshiring
npm run dev              # http://localhost:5173
```

⚠️ Port **5173** qat'iy (`strictPort`): backend CORS ro'yxatida aynan
shu manzil bor. Port band bo'lsa Vite boshqasiga o'tib ketsa, har so'rov
brauzerda bloklanardi va server jurnalida hech narsa ko'rinmasdi.

---

## 2. Dizayn tizimi

Barcha ranglar, o'lchamlar va soyalar — `src/index.css` dagi tokenlar.
Komponentlarda hex qiymat **yozilmaydi**.

### Ranglar

| Oila | Vazifa |
|---|---|
| `brand` (to'q ko'k) | logotip, asosiy tugma, faol tab, fokus halqasi |
| `ok` (yashil) | **Faol ishlayotgan** — ≥ 50 °C |
| `warn` (sariq) | **O'rta ishlayotgan** — 40–50 °C |
| `danger` (qizil) | **Ishlamayotgan** — 20–40 °C |
| `idle` (kulrang) | **Aloqa yo'q** — betaraf, «avariya» emas |

⚠️ Brend ko'k, holat ranglari esa yashil/sariq/qizil — ular **hech
qachon chalkashmaydi**. Agar brend ham yashil bo'lsa, «faol menyu» bilan
«faol kotyol» bir xil rangda bo'lib qolardi.

⚠️ Holat ranglarining hex qiymatlari `src/shared/constants/status.ts` da
ham bor va CSS tokenlari bilan **mos turishi shart**: MapLibre (marker va qatlam ranglari —
HTML satr va ifodalar) va Recharts (SVG `fill`) CSS o'zgaruvchisini o'qiy olmaydi.

### Tartib

**Yuqori gorizontal nav** (yon panel emas) — sabab: asosiy ekran
**xarita** va u iloji boricha keng bo'lishi kerak. 240 px lik yon panel
noutbuk ekranida xaritaning oltidan birini yeb qo'yardi.

Faol tab — to'ldirilgan **yumaloq** (pill), tagidagi chiziq emas: chiziq
och fonda zaif ko'rinadi.

---

## 3. Tuzilma

```
src/
├── app/            # router (lazy sahifalar), providers
├── layouts/        # AppLayout + TopNav, DistrictFilter, Logo
├── shared/
│   ├── api/        # axios mijoz (token yangilash), endpointlar, tiplar
│   ├── constants/  # holat meta'si, menyu
│   ├── hooks/      # useRealtime (WebSocket), useLiveRefresh (5 s), useDebounce
│   ├── ui/         # Card, StatCard, Button, Field, Table, Modal…
│   └── utils/      # cn, sana (o'zbekcha), son formati
├── store/          # auth, filters (tanlangan tumanlar), ui (mavzu), liveRefresh
└── features/
    ├── auth        dashboard     map
    ├── boilers     devices       alerts
    ├── catalogs    responsibles  users      settings
```

### Tuman mas'ullari (`features/responsibles`)

Har bir tuman uchun alohida hisob yaratish ekrani.

⚠️ Ro'yxat **TUMANLARDAN** boshlanadi, foydalanuvchilardan emas — va
mas'ulsiz tumanlar **ro'yxat boshida**, ajratib ko'rsatiladi.
Foydalanuvchilar ro'yxati bo'lsa, mas'uli yo'q tuman umuman
ko'rinmasdi; holbuki ekranning butun maqsadi aynan shu bo'shliqni
ko'rsatish.

⚠️ Parol `crypto.getRandomValues` bilan generatsiya qilinadi
(`Math.random()` EMAS — u bashorat qilinadi), alifboda chalkashadigan
belgilar yo'q (`0/O`, `1/l/I`) — parol qog'ozga yozib topshiriladi.

⚠️ Yaratilgandan keyin login+parol **bir marta** ko'rsatiladi
(`CredentialsModal`): serverda faqat hash bor, oyna yopilgach parolni
qayta olib bo'lmaydi — faqat yangisini generatsiya qilish mumkin.

### Muhim qarorlar

| Qaror | Sabab |
|---|---|
| Tuman filtri **umumiy** (`filters.store`) | Xaritada Jalaquduqni tanlab, ro'yxatga o'tgan odam butun viloyatni ko'rsa, buni xato deb o'qiydi |
| Xarita **har doim hamma tumanni** so'raydi | Tanlov rang bilan ko'rsatiladi; tanlanganlarnigina so'rasak, qolgan tumanlar yo'qolib, tanlovni bekor qilib bo'lmasdi |
| WebSocket hodisasi **keshni bekor qiladi**, qo'lda yozmaydi | Agregatlarni mijozda hisoblash server hisobidan asta-sekin ajralib ketardi |
| Token yangilash — **bitta va'da** | Dashboard 8 ta parallel so'rov yuboradi; har biri alohida `refresh` yuborsa, rotatsiya tufayli 7 tasi tizimdan chiqarib yuborardi |
| Sahifalar va xarita **lazy** | MapLibre (~285 KB gzip) faqat xarita chizilganda yuklanadi; login sahifasi va dashboard raqamlari uni kutmaydi |
| Viloyatda kotyollar — **WebGL nuqta**, tumanda — HTML pin | 2000 ta DOM marker xaritani qotirardi; WebGL'da bu bitta chizish buyrug'i |
| Fon yangilanishi — **bitta taymer** (`useLiveRefresh`), har so'rovda `refetchInterval` emas | TanStack taymerini «forma to'ldirilyapti» holatida to'xtatib bo'lmaydi — forma ochiq turganda ham ma'lumot almashib, yozilgani o'chib ketardi |

### Fon yangilanishi (`useLiveRefresh`)

Ekrandagi har bir so'rov **har 5 soniyada** jimgina qayta so'raladi:
eski ma'lumot javob kelguncha qoladi, «yuklanmoqda» chiqmaydi.

**To'xtaydi** (tahrir tugagach darhol yetishib olinadi):

- **`Modal` ochiq** — sukut bo'yicha har bir oyna (forma). Ko'rish
  oynasi (grafik, jarayon) — `<Modal liveRefresh>`;
- **matn maydoni fokusda** — `input` (matn, son, parol…), `textarea`.
  Qidiruv (`type="search"`), `select`, sana — filtr, ular to'xtatmaydi;
- **sahifadagi saqlanmagan forma** — `useLiveRefreshHold(dirty)`
  (Sozlamalar, Eskalatsiya qoidalari);
- vkladka yashirin, internet yo'q, ma'lumot yozilmoqda (mutatsiya).

Shu paytda kelgan WebSocket hodisasi ham so'rov yubormaydi — kesh
«eskirgan» deb belgilanadi (`invalidateLive`). Yon paneldagi holat
bloki «yangilanish to'xtatilgan» deb ko'rsatadi.

**So'rov sozlamasi** — `useQuery({ meta: { liveRefresh } })`:

| Qiymat | Ma'nosi |
|---|---|
| berilmagan | har 5 s; `staleTime` ≥ 60 s bo'lsa — ma'lumotnoma, yangilanmaydi |
| `LIVE_REFRESH_HISTORY_MS` (60 s) | tarix grafiklari — og'ir `GROUP BY`, oxirgi bo'lak 5 s da o'zgarmaydi |
| son (ms) | o'z oralig'i (xonalar — 60 s, xona tarixi — 5 daqiqa) |
| `false` | fonda yangilanmaydi |

⚠️ Server panel so'rovlarini **har foydalanuvchiga, har endpoint uchun
alohida** daqiqasiga 300 ta bilan cheklaydi (`THROTTLE_LIMIT`,
backend `UserThrottlerGuard`; kirmagan so'rov — IP bo'yicha). 5 soniyalik
yangilanish bitta vkladkada bir endpointga ≈ 12/daqiqa beradi, ya'ni
bir ofisdan (bitta IP) bir necha operator kirsa ham chegaraga yetmaydi.
429 kelsa oraliq `Retry-After` bo'yicha ortadi, server javob bermasa —
ikki baravardan 60 soniyagacha.

---

## 4. Sana formati (qat'iy)

| Nima | Ko'rinishi |
|---|---|
| Kun | `21-may, 2025` |
| Kun + vaqt | `21-may, 2025 14:30` |
| Oy | `Yanvar, 2026` |
| Bo'sh qiymat | `—` |

⚠️ `toLocaleDateString('uz-UZ')` **taqiqlanadi**: natija kod ishlayotgan
muhitga bog'liq va bitta jadvalda ikki xil format paydo bo'lardi. Faqat
`src/shared/utils/date.ts`.

---

## 5. Buyruqlar

```bash
npm run dev          # dev server (5173)
npm run build        # tsc -b && vite build
npm run typecheck    # tiplarni tekshirish
npm run preview      # build natijasini ko'rish
```

---

## 6. Xarita va fon (basemap)

Xarita — **[MapLibre GL JS](https://maplibre.org/)** (WebGL, vektor).
Kod: `src/features/map/` — `MapCanvas.tsx` (komponent), `engine/style.ts`
(fon uslubi), `engine/layers.ts` (tumanlar, kotyollar, termal, 3D),
`engine/markers.ts` (tuman belgilari, kotyol pinlari, ko'rsatmalar).

- **Fon — vektor, o'zimizning uslub.** Sokin «nazorat markazi» ranglari
  (yorug' va haqiqiy to'q rejim), hamma yozuvlar **lotinda** (`name:latin`).
  Viloyat tashqarisi xiralashtiriladi, kontur yorug' chiziq bilan ajratiladi.
- **Sukut bo'yicha — OpenFreeMap:** bepul, API kalit va ro'yxatdan o'tish
  kerak emas. ⚠️ Fon yetib kelmasa ham (internet yo'q) ma'lumot qatlamlari
  chiziladi: ular `style.load` da qo'shiladi, tayllarni kutmaydi.
- **Rejimlar:** «Holat» (kotyol toifasi ranglari) va «Harorat» (termal
  shkala — `shared/constants/thermal.ts`, dashboard bilan AYNI).
  **3D** — qiya kamera va issiqlik ustunlari (balandligi va rangi — harorat).
- **Oqim (`engine/flow.ts`):** har kotyoldan tuman markaziga ingichka «kabel»
  va unda markazga doimiy oqadigan, dumi so'nadigan yorug' chiziq-impulslar
  («optik tola» uslubi, nuqta/munchoqsiz). Tezligi holatga bog'liq (faol —
  tez, ishlamayotgan — sekin), aloqasi yo'q kotyolda oqim YO'Q (uzuq chiziq).
  Yengil canvas: xarita kadri bilan sinxron, ko'rinmasa to'xtaydi.
- **Boshqa animatsiyalar:** «ishlamayapti» kotyolda sonar, holati shu
  daqiqada o'zgargan kotyolda bir martalik to'lqin, kamera parvozi (CSS).
- **Kotyol belgisi** — `shared/ui/BoilerIcon.tsx`. Xarita pini, KPI va
  kotyollar sahifasida — **haqiqiy 3D model render'i**: `design/boiler-3d/scene.html`
  (three.js, PBR, ~100 ming uchburchak) va `design/boiler-3d/boiler.glb` (Blender
  va boshqa 3D dasturlarda ochiladi). Devoriy gaz qozoni: koaksial mo'ri, katta
  oynada qatlamli alanga, «65°C» LCD, manometr, qizil/sariq/ko'k quvurlar va
  jo'mraklar → `src/assets/map/boiler-3d-{46,60,92,120,138,180}.webp` (srcset, 1x/2x/3x, juft en).
  Menyuda — bir rangli siluet (Energy Icons `boiler-48-bold`, MIT). Pin —
  to'q ko'k plitka, holat — ramka rangida.

⚠️ **Atributsiya olib tashlanmaydi** (ODbL): MapLibre uni TileJSON'dan
oladi va burchakda ko'rsatadi; tor ekranda «i» tugmasi ortida.

### O'z serveringiz yoki boshqa xizmat

```ini
# Vektor (OpenMapTiles sxemasi) — tavsiya etiladi:
VITE_MAP_TILES_URL=https://tiles.example.uz/planet
VITE_MAP_GLYPHS_URL=https://tiles.example.uz/fonts/{fontstack}/{range}.pbf

# Yoki eski rastr usul (to'ldirilsa, vektordan ustun):
VITE_BASEMAP_URL=https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=KALIT
VITE_BASEMAP_ATTRIBUTION=&copy; MapTiler &copy; OpenStreetMap hissadorlari
```

## 7. Muhit o'zgaruvchilari

```ini
VITE_API_URL=http://localhost:3000/api/v1   # oxirida / QO'YILMAYDI
VITE_SOCKET_URL=http://localhost:3000
VITE_BASEMAP_URL=                            # bo'sh = OpenStreetMap
VITE_BASEMAP_ATTRIBUTION=
```

⚠️ Xato manzil qo'yilsa, tayl serveri xato **matnini** rasm sifatida
qaytarib, xaritani suv belgilari bilan to'ldiradi — manzilni brauzerda
bir marta ochib tekshiring.
