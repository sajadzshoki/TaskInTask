# تسک‌های من

یک برنامه‌ی ساده برای مدیریت تسک‌ها و CRM مارکتینگ، با رابط فارسی (RTL).

## امکانات

- **حساب کاربری**: ثبت‌نام و ورود با شماره موبایل + رمز + نام. بازیابی رمز با OTP کاوه‌نگار. هر کاربر فقط داده‌ی خودش را می‌بیند.
- **تسک‌ها**: ایجاد، ویرایش، حذف؛ عنوان، توضیحات، اولویت (زیاد / متوسط / کم).
- **وضعیت**: هر تسک یکی از این وضعیت‌ها را دارد: شروع نشده، پرامپت ارائه شده، پرامپت ارائه نشده، تکمیل شده، تست شده.
- **پرامپت**: برای هر تسک یک پرامپت طولانی بنویس و ذخیره کن (`Ctrl + Enter` برای ذخیره).
- **دسته‌ها (پروژه‌ها)**: دسته بساز، نام‌شان را عوض کن، رنگشان را تغییر بده یا حذف‌شان کن. هر دسته رنگ تصادفی و متمایز دارد. با انتخاب دسته، فقط تسک‌های همان دسته دیده می‌شوند؛ «همه» یعنی تمام تسک‌ها.
- **زیرتسک**: یک سطح؛ افزودن، ویرایش، حذف، انجام / انجام‌نشده.
- **پیشرفت**: برای هر تسک و کل برنامه. تسک بدون زیرتسک بر اساس وضعیت «تکمیل شده» یا «تست شده» حساب می‌شود.
- **جستجو**: در عنوان تسک، توضیحات و عنوان زیرتسک‌ها.
- **مارکتینگ**: CRM جدا برای اپ‌ها و مخاطبین، با فیلتر و خروجی Excel/JSON.
- **تم روشن / تاریک**: در اولین بازدید از تنظیمات سیستم پیروی می‌کند و انتخاب شما ذخیره می‌شود.

## پشته فنی

- **رابط**: React 19 + TypeScript + Vite
- **API**: سه Vercel Function در `api/` برای تمام مسیرهای `/api` (یکی برای عمق ۱، یکی برای ۲ و یکی برای ۳ بخش مسیر؛ هر سه همان handler را اجرا می‌کنند)
- **پایگاه داده**: Turso (libSQL، سازگار با SQLite) از طریق کلاینت سبک `@libsql/client`
- **فونت**: Vazirmatn (داخل پروژه بسته‌بندی شده)

## اجرای محلی

```bash
npm install
cp .env.example .env.local     # مقادیر SESSION_SECRET و در صورت نیاز KAVEHNEGAR_* / TURSO_* را وارد کن
npm run dev                    # http://localhost:5173  (رابط + API در یک فرایند)
```

> `npm run dev` با `DEV=true` از SQLite محلی (`local.db`) استفاده می‌کند. کوکی ورود روی `http://localhost` در Chrome و Firefox پذیرفته می‌شود.

## استقرار روی Vercel

همه‌چیز (رابط و API) روی Vercel اجرا می‌شود. داده‌ها در Turso ذخیره می‌شوند؛ هیچ فایل دیتابیسی روی Vercel نوشته نمی‌شود.

۱. **ساخت دیتابیس Turso** (با CLI یا از داشبورد Turso):

```bash
turso db create task-manager
turso db show --url task-manager          # مقدار TURSO_DATABASE_URL
turso db tokens create task-manager       # مقدار TURSO_AUTH_TOKEN
```

۲. **ایمپورت پروژه در Vercel**: مخزن GitHub را در Vercel انتخاب کن. فریم‌ورک به‌صورت خودکار Vite تشخیص داده می‌شود و دستور build همان `npm run build` است.

۳. **متغیرهای محیطی**: در Project Settings → Environment Variables این متغیرها را برای Production (و در صورت نیاز Preview) اضافه کن:

| متغیر | مقدار |
|---|---|
| `TURSO_DATABASE_URL` | آدرس دیتابیس، مثل `libsql://task-manager-your-org.turso.io` |
| `TURSO_AUTH_TOKEN` | توکن دسترسی دیتابیس |
| `SESSION_SECRET` | رشته‌ی تصادفی حداقل ۳۲ کاراکتری برای امضای کوکی ورود؛ مثلاً با `openssl rand -base64 32` بساز |
| `KAVEHNEGAR_API_KEY` | کلید API کاوه‌نگار (برای بازیابی رمز) |
| `KAVEHNEGAR_OTP_TEMPLATE` | نام الگوی `verify/lookup` در پنل کاوه‌نگار (شامل `%token`) |

اگر `SESSION_SECRET` کوتاه‌تر از ۳۲ کاراکتر باشد، درخواست‌های احراز هویت با خطای سرور رد می‌شوند.

۴. **Deploy**. جدول‌ها در اولین درخواست به‌صورت خودکار ساخته می‌شوند. اگر بعد از Deploy متغیرها را تغییر دادی، یک بار دیگر Redeploy کن.

## داده‌ها

- تمام داده‌ها (تسک‌ها، زیرتسک‌ها، پرامپت‌ها، دسته‌ها، مارکتینگ) در Turso ذخیره می‌شوند و برای هر کاربر جدا هستند.
- تم روشن / تاریک تنها چیزی است که در `localStorage` همان مرورگر ذخیره می‌شود.

> **امنیت:** هر کاربر با شماره و رمز خودش وارد می‌شود. همه‌ی مسیرهای `/api` (به‌جز `/api/auth/*`) بدون کوکی ورود معتبر، پاسخ `401` می‌دهند. نشست‌ها روی سرور ذخیره نمی‌شوند؛ برای باطل‌کردن همه‌ی نشست‌ها `SESSION_SECRET` را عوض کن.

## API

همه‌ی پاسخ‌ها JSON هستند. خطاها به شکل `{ "error": "کد" }` برمی‌گردند. به‌جز `/api/auth/*`، همه‌ی مسیرها به کوکی ورود نیاز دارند و بدون آن `401` با کد `unauthorized` برمی‌گردند.

| روش | مسیر | کار |
|---|---|---|
| GET | `/api/auth/session` | وضعیت ورود و کاربر فعلی |
| POST | `/api/auth/register` | ثبت‌نام با `{ phone, password, name }` |
| POST | `/api/auth/login` | ورود با `{ phone, password }` |
| POST | `/api/auth/logout` | خروج و پاک‌کردن کوکی |
| POST | `/api/auth/forgot` | درخواست OTP بازیابی رمز |
| POST | `/api/auth/reset` | تنظیم رمز جدید با `{ phone, code, password }` |
| GET | `/api/state` | دریافت همه‌ی دسته‌ها و تسک‌ها |
| POST | `/api/categories` | ساخت دسته (`name`, `color`) |
| PATCH | `/api/categories/:id` | تغییر نام یا رنگ |
| DELETE | `/api/categories/:id` | حذف دسته (تسک‌ها بدون دسته می‌شوند) |
| POST | `/api/tasks` | ساخت تسک (`scheduledAt` اختیاری؛ پیش‌فرض: زمان فعلی) |
| PATCH | `/api/tasks/:id` | ویرایش تسک (از جمله `status`، `categoryId`، `scheduledAt` و `favorite`) |
| DELETE | `/api/tasks/:id` | حذف تسک و زیرتسک‌هایش |
| POST | `/api/tasks/:id/subtasks` | افزودن زیرتسک |
| PATCH | `/api/subtasks/:id` | تغییر عنوان یا وضعیت انجام |
| DELETE | `/api/subtasks/:id` | حذف زیرتسک |
| POST | `/api/tasks/:id/prompts` | افزودن پرامپت به تسک (`title` اختیاری، `content`) |
| PATCH | `/api/prompts/:id` | ویرایش عنوان یا متن پرامپت |
| DELETE | `/api/prompts/:id` | حذف پرامپت |

## ساختار پروژه

```
api/           Vercel Functions: نقطه‌ی ورود مسیرهای /api (سه فایل برای عمق‌های ۱، ۲ و ۳ بخش)
server/        منطق API: مسیریابی (handler.ts)، نشست (session.ts)، کاربران (userRepository.ts)، Turso (db.ts)، کاوه‌نگار (kavenegar.ts)
shared/        مدل داده‌ی مشترک بین رابط و سرور
src/           رابط React
  hooks/       useWorkspace (وضعیت مرکزی)، useTheme
  components/  اجزای رابط؛ SessionGate و AuthScreen برای ورود
  api.ts       کلاینت API
```
