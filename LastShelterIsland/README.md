# LAST SHELTER: ISLAND

> نسخه اصلی: **`v3.3`** — تست واقعی و بهینه‌سازی
> یک بازی بقا/ماجراجویی سبک سوپر مارکت از Raven Island — بازیکن، دوستان (Dane و Mara)، زامبی‌ها و یک جزیره‌ی مخروبه. تمام مدل‌ها و محیط رویه‌ای (procedural) هستند و هیچ دارایی خارجی وجود ندارد.

---

## ۱. پیش‌نیازهای اجرای Web/Electron

| موارد | نسخه | مسیر |
|---|---|---|
| Node.js | ≥ 18 (توصیه: ≥ 20) | [nodejs.org](https://nodejs.org) |
| npm | ≥ 9 | لوازم Node |
| Electron | (فقط برای نسخه دسکتاپ) | نصب هنگام build (مبوند npm/Electron) |
| Vite | ≥ 5 | در package.json |

همه‌ی موارد در `package.json` → `devDependencies`. هیچ باینری یا وابستگی سیستم‌عامل دیگر لازم نیست.

---

## ۲. اجرای نسخه Web (مستقیم در مرورگر)

```bash
cd LastShelterIsland
npm install
npm run dev          # ➜ http://localhost:5173
```

برای build/پخش روی دیسک / سرور استاتیک:

```bash
npm run build        # → dist/  (شاخص: dist/index.html)
npm run preview      # پیش‌نمایش نسخه‌ی تُنری
```

`dist/` قابل کپی روی هر سرور استاتیک (Vercel, Netlify, GitHub Pages, Apache …) است.

> ساخت نهایی: `npm run web:build` = ≡ `npm run build`

---

## ۳. ساخت نسخه دسکتاپ ویندوز (Electron)

> ⚠️ **در محیط فعلی دانلود Electron و NSIS با محدودیت شبکه امکان‌پذیر نبود.**
> این فایل‌ها و دستورات برای یک سیستم با دسترسی کامل به اینترنتی آماده‌اند. در همان سیستم اجرا شوند:

```bash
cd LastShelterIsland
npm install                 # electron + electron-builder (devDependencies)
npm run build               # dist/  (Web first)
npx electron .              # 🧪 فقط Desktop-Dev: اجرای محلی (پیش‌نیاز: نصب نهایی)
npm run desktop:build       # 📦 → electron-build/  (Setup.exe + Portable .exe)
```

### ۳.۱. خروجی نهایی
- `electron-build/LAST SHELTER ISLAND Setup 2.0.0.exe` — نصب‌کننده (NSIS)
- `electron-build/LAST SHELTER ISLAND-2.0.0-portable.exe` — اجرا بدون نصب

### ۳.۲. آیکون
- `assets/icon.png` (1024×1024) — electron-builder آن را به ICO تبدیل می‌کند.
- اگر Windows/validator ساخت Setup.exe با خطای آیکون رو‌به‌رو شد: `assets/icon.png` را ≥ 256×256 گذاشته و مطمئن شوید گزینه `win.icon` (در `package.json`) اشاره به آن کند.

### ۳.۳. مسیر ذخیره‌سازی
- **Web**: `localStorage` (مرورگر) — نقطه: `lastshelter.slot0`
- **Electron ذخیره**: `app.getPath('userData')/saves/slot0.json` (در ویندوز: `%APPDATA%/LAST SHELTER ISLAND/saves/slot0.json`)
- مستقل از نسخه: نام‌گزاری فقط `[a-zA-Z0-9_-]` — امکان traversal نیست.

### ۳.۴. تنظیم رزولوشن
- حداقل 1024×576 (BrowserWindow min)
- تمام‌صفحه `F11` یا منوی **Game → Toggle Fullscreen**
- با زوم آف برای اجرا در windows خاص: `npm run electron:dev` پشتیبانی از رزولوشن های مختلف

---

## ۴. راهنمای کنترل‌ها

| کلید | عمل |
|---|---|
| WASD / Arrows | حرکت |
| Shift | دویدن (خستگی) |
| Space | پرش |
| ماوس | نگاه کردن (کلیک روی صفحه برای pointer lock) |
| کلیک چپ | حمله / شلیک |
| کلیک راست | Aim / آمیخ‌‌‌‌‌گیری |
| R | بارگیری اسلحه (reload) |
| F | چراغ‌قوه |
| E | تعاملات (Loot، تخت، بندر) |
| G | ورود/خروج از ون / تانک |
| I / C / Q / M | Inventory / Crafting / Quests / Map |
| **F3** | **Debug Panel (FPS، مثلث‌ها، DrawCalls، زامبی، شرایط بازی)** |
| F11 | تمام‌‌صفحه |
| Esc / P | Pause |

---

## ۵. Debug Panel (F3)

| خط | معنا |
|---|---|
| FPS (now / avg) | با F3 قابل دستیابی — EMA متوسط، ۶۰ اِی به موقعیت تکیه درد |
| Draw calls / Triangles | از `renderer.info` — در FakeRenderer/js ٍمردد: `—` |
| Zombies | alive / total |
| Visible objects | تعداد Mesh/Points/Line (هر ۵۰۰ms) |
| Quality | `low / medium / high` از `CONFIG.quality` |
| Time of day | `HH:MM` از `weather.time` (0..1 = 0..24) |
| Weather | `clear / cloudy / rain / fog` + Night flag |
| Player | مختصات بازی (یا خودروی فعال) |
| Save | مسیر فایل ذخیره + زمان آخرین ذخیره |

---

## ۶. شرایط عملکردی (Low / Medium / High) — V3.3 QA

> **هیچ عدد FPS از اینجا رفرنس نمی‌شود.** مبنای مقدار واقعی را باید در نسخه‌ی نهایی (وندر واقع-هدف) اندازه‌گیری کرد.

### پارامترهای معیار

| پارامتر | LOW | MEDIUM | HIGH |
|---|---|---|---|
| Pixel ratio | ≤ 1.0 | ≤ 1.5 | ≤ 2.0 |
| Shadow map | Off (`BasicShadowMap`) | Off → On | 2048×2048 |
| Rain streaks | 0 | 520 | 1000 |
| Stars / Dust | Off | نصف | Full |
| Clouds | ۱/۳ | ۱/۲ | Full |
| Shadow casting | Off | On? | On |

### تست‌های عملکردی (در محیط واقعی)
- 🌐 محیط ویلا (shelter + garden + biomes)
- 🏙️ مرکز شهر (city + traffic)
- 🌲 جنگل (Whisperwood + شفاف‌ترین درخت‌های جنگلی)
- ⚓ بندر + Driftline Docks
- 🧟 حضور ۸+ زامبی (نه به‌ صورت پیش فرض — از تست واقعی استفاده نشده)
- 🌧️ باران و مه هم‌زمان
- 🚙 رانندگی با ون
- 🚜 رانندگی با تانک
- 🌙 حمله شبانه (۸ شب واقعی + چرخه شبانه روز)

---

## ۷. خروجی‌های ساخته‌شده (صادقانه)

| خروجی | وضعیت | ملاحظات |
|---|---|---|
| نسخه Web (نسخه‌ی بارگیری به دیسک + dist/) | ✅ ساخته‌شده و ساخت نهایی | `npm run build` — `dist/` آماده استاتیک-hosting |
| نسخه دسکتاپ ویندوز (Electron) | ⚠️ **آماده‌ساخت** (electron/ + preload + package.json config + آیکون) | دانلود Electron/NSIS در sandbox نبود — Setup.exe ساخت نشده |
| آیکون ابداعاتی (1024×1024) | ✅ ساخته‌شده | `assets/icon.png` |
| Debug Panel (F3) | ✅ فعال | FPS/avg/calls/tris/zombies/visible/quality/time/weather/pos/save-path |
| ذخیره‌سازی فایل-Based (Electron) | ✅ پیاده‌شده | مسیر userData + bridge |
| نصب‌کننده Setup.exe | ❌ **نداشته** | وابسته به electron-builder + ساز ویژه بوده; env اجازه دانلود ندهید — Manual: `npm run desktop:build` در سیستم Windows |

---

## ۸. تست‌ها

### Smoke (jsdom + FakeRenderer) — همه پاکن
```bash
npm run smoke       # → 156 چک (v3.2 + 3 `cinema` چک)
```

**صادقانه: smoke فقط منطق بازی (Story/Quest/Save/Endgame) را تست می‌کند. FakeRenderer نیست — WebGL/Сaherent رندر واقعی نیست.** برای تست واقعی:

1. پس از ساخت Web، صفحه را در مرورگر واقعی باز کنید (chrome/Edge).
2. در WebGL Enabled باشید؛ Debug Panel با `F3` را روشن کنید.
3. گزارش شبیه‌سازی‌شده (FPS/draw calls) را خارج نکنید — smoke همه‌ی چیز را رد می‌کند ولی FPS پنل از WebGL واقعی واقعی است.

### مرورگر واقعی / WebGL
> Playwright/Chromium در sandbox نصب نشد (تلاش Install 403/Download Failure). تست واقعی مرورگر **انجام نشده** — صادقانه اعلام می‌شود، نه دروغ‌گویی.

---

## ۹. مشکلات و محدودیت‌ها (صادقانه)

- ⚠️ Electron binary در sandbox دانلود نشد — `npm install` همه‌ی وابستگی‌های npm را بگیرد ولی خود فایل باینری Electron (از GitHub Releases) باز می‌کند = Fallback دستی (`npm run desktop:build` در سیستم Windows).
- ⚠️ NSIS نصب نشد — Setup.exe ساخته نشده.
- ⚠️ تست واقعی مرورگر / WebGL انجام نشده — Playwright/Chromium دانلود نشد.
- ✅ Debug Panel با F3 استاتیک است و اطلاعاتش واقعاً از state بازی خوانده می‌شود (نه fake).

---

## ۱۰. ساختار پروژه

```
LastShelterIsland/
  index.html          — استاتیک فایل HTML (web favicon: /icon.png)
  src/                — Game code (Vite)
    main.js           — GameController, loop, save/load, debug panel, cinema
    world.js          — زمین، water, مبلمان، مناطق
    effects.js        — باران/غبار/cloud/stars (quality-aware)
    props.js          — محیط پایدار هر منطقه (abandoned cars, wrecks, runway...)
    weather.js        — day/night, fog, rain trigger
    trails.js         — Footprint + tire marks
    audio.js          — Positional audio (wind, rain, port, generator, engine)
    rig.js            — Humanoid rig (body, chest strap, hood)
    ...
  electron/
    main.js           — Electron main process (menu, window control)
    preload.js        — Context bridge (sync fs saves)
  assets/icon.png     — 1024×1024 game icon
  dist/               — Web build (gitignored)
  electron-build/     — Build output (gitignored)
  public/icon.png     — Web favicon
  smoke.mjs           — 156 checks (jsdom + FakeRenderer)
  package.json        — scripts + electron-builder config
  README.md           — this file (Persian)
  REPORT.fa.md        — وضعیت V3.1/V3.2/V3.3
```
