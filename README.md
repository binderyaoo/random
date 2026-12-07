# Миний санхүү

Монгол хэл дээрх хувийн санхүүгийн бүртгэлийн апп. Frontend нь React + Tailwind CSS, backend нь Node.js + Express, бүртгэл болон нэвтрэлт нь Supabase Auth + PostgreSQL ашиглана. Гүйлгээ бүр нэвтэрсэн хэрэглэгчийн данстай холбогдож, өгөгдлийн сангийн Row Level Security (RLS)-ээр хамгаалагдана.

## Хөгжүүлэлтийн төлөвлөгөө

1. **Бүртгэлийн MVP** — нэвтрэх/бүртгүүлэх, орлого ба зарлага нэмэх/устгах, үлдэгдлийн тойм.
2. **Өгөгдөл ба хамгаалалт** — Supabase-д хадгалах, Node API дээр оролт шалгах, хэрэглэгчийн мөрүүдийг RLS-ээр тусгаарлах.
3. **Дараагийн боломжууд** — сар/төрлөөр шүүх, төсвийн зорилт, график тайлан, CSV экспорт.
4. **Нийтлэх** — Node backend-ийг ажиллуулдаг hosting сонгож frontend болон API-г нэг домэйнд байрлуулах, эсвэл frontend болон backend-ийг тус тусад нь байрлуулах.

Эхний хоёр алхмын үндсэн хувилбар хэрэгжсэн. Төсөв, тайлан, экспорт нь дараагийн ажлууд.

## Локал хөгжүүлэлтийн тохиргоо

### 1. Шаардлагатай зүйлс

- Node.js 22 буюу түүнээс шинэ хувилбар
- Supabase account болон шинэ project

### 2. Supabase өгөгдлийн санг бэлдэх

1. Supabase project үүсгээд **Project URL** болон **publishable key** (эсвэл хуучин `anon` key)-г авна.
2. Dashboard-ийн **SQL Editor** хэсэгт [migration SQL](./supabase/migrations/20261201090000_create_transactions.sql)-ийг нээгээд агуулгыг ажиллуулна. Энэ нь гүйлгээний хүснэгт, индекс болон хэрэглэгч тус бүрийн RLS бодлогыг үүсгэнэ.
3. Authentication-ийн **URL Configuration** хэсэгт локал callback URL-ийг зөвшөөрнө: `http://127.0.0.1:5173`.

### 3. Орчноо тохируулах

Төслийн үндсэн хавтсанд терминал нээгээд:

```sh
cp .env.example .env
```

`.env` файл дахь `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` утгууд одоогоор `.env.example`-д бөглөгдсөн Supabase project-ийг зааж байна. Өөр project хэрэглэж байгаа бол өөрийн project-ийн URL болон publishable/хуучин `anon` key-ээр дөрвүүлэнг нь шинэчилнэ. `SUPABASE_*` нь Node серверт, `VITE_SUPABASE_*` нь browser дахь нэвтрэх хэсэгт хэрэглэгддэг тул хоёуланд нь ижил URL/key оруулна.

> **Нууц түлхүүрийн дүрэм:** `service_role` эсвэл secret key-г `.env`-ийн ямар ч `VITE_` тохиргоонд бүү хий. `VITE_` утга browser-д харагддаг. Бодит банкны нэвтрэх мэдээлэл болон бодит гүйлгээ оруулахгүй; эхлээд зохиомол жишээ өгөгдлөөр турш.

### 4. Суулгаж ажиллуулах

`npm: command not found` гэж гарвал таны компьютерт Node.js/npm хараахан суусангүй эсвэл VS Code терминал шинэчлэгдээгүй байна. macOS-д [Node.js 22 LTS installer](https://nodejs.org/en/download/) татаж суулгаад VS Code-ийг бүрэн хааж нээнэ. Дараа нь шинэ терминалд:

```sh
node --version
npm --version
```

Хоёул хувилбарын дугаар харуулсны дараа төслийн хавтсандаа:

```sh
npm ci
npm run dev
```

- Frontend: <http://127.0.0.1:5173>
- Node API шалгах: <http://127.0.0.1:3000/api/health>

`npm run dev` нь frontend хөгжүүлэлтийн сервер болон Node API-г зэрэг асаана. `Ctrl+C` дарж зогсооно. Signup хийхэд Supabase имэйл баталгаажуулалт шаардаж байвал имэйл дэх холбоосоор баталгаажуулаад нэвтэрнэ.

Signup дээр `email rate limit exceeded` гарвал Supabase-ийн имэйл илгээх хязгаарт хүрсэн гэсэн үг. Түр хүлээгээд Inbox/Spam-аа шалга; бүртгэл өмнө нь үүссэн бол дахин бүртгүүлэхийн оронд **Нэвтрэх**-ийг сонго. Хөгжүүлэлтийн үеийн имэйлийн хязгаарыг нэмэхийн тулд Supabase Dashboard → **Authentication → Emails → SMTP Settings** хэсэгт өөрийн SMTP үйлчилгээ тохируулна. Кодын зүгээс үйлчилгээний rate limit-ийг тойрч гарах боломжгүй.

Production build шалгах:

```sh
npm run build
```

Node сервер production горимд `dist/` frontend болон `/api` endpoint-уудыг нэг серверээс өгнө. Сервер байрлуулах орчинд `NODE_ENV=production`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` болон frontend build хийх үед `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` утгуудыг тохируулна. Frontend-ийг тусдаа домэйнд байрлуулах бол backend дээр `CLIENT_ORIGIN`-ийг зөв frontend URL болгон тохируулна.

## GitHub Pages-д нийтлэх

`.github/workflows/pages.yml` `main` салбарын push бүрт React frontend-ийг build хийгээд GitHub Pages-д нийтэлнэ. Repository **Settings → Pages → Build and deployment → Source** хэсэгт **GitHub Actions** сонгосон байх шаардлагатай.

Frontend build хийхдээ workflow `.env.example`-ээс Supabase-ийн public project URL болон publishable key-г уншина. Publishable key нь browser-д нийтэд харагддаг бөгөөд service role key биш эсэхийг нягтал. Backend-ээ тусад нь байршуулсан бол API серверийн URL-ийг repository-ийн **Settings → Secrets and variables → Actions → Variables** хэсэгт `VITE_API_URL` нэрээр (`/api` төгсгөлтэй) оруул.

**GitHub Pages зөвхөн статик frontend байршуулдаг. Node/Express серверийг асаахгүй.** Иймээс GitHub Pages дээр сайт харагдаж болох боловч гүйлгээ нэмэх/унших/устгахын тулд Node API-г тусдаа hosting дээр ажиллуулж, API серверийн `CLIENT_ORIGIN`-д `https://binderyaoo.github.io`-г зөвшөөрөх хэрэгтэй. Backend URL байхгүй бол frontend API хүсэлт амжилтгүй болох нь хэвийн.

Нийтлэх хаяг: https://binderyaoo.github.io/random/

## Binderya-тай хамт сурах нь

Кодыг жижиг хэсгээр, ойлгосны дараа өөрчлөөрэй. Эхлээд ямар файлтай ажиллах гэж байгаагаа хэлээд, нэг удаад нэг жижиг даалгавар өгч, дараа нь хэрхэн шалгахыг асуу.

Жишээ нь:

1. **Эхлээд ойлгох:** “`src/app.jsx` юу хийдгийг хүүхдэд ойлгомжтойгоор тайлбарла. Одоохондоо код бүү өөрчил.”
2. **Жижиг даалгавар өгөх:** “Гүйлгээний жагсаалтын дээр сарын шүүлтүүр нэм. Ямар файлыг өөрчлөхөө эхлээд хэл.”
3. **Шалгах:** “Өөрчлөлтөө тайлбарлаад, би browser дээр ямар алхмаар туршихыг жагсаа.”
4. **Алдаагаа олох:** “Дараах алдааг авлаа. Нууц мэдээлэлгүй хэсгийг нь шалгаад, шалтгааныг тайлбарла.”

Нууц үг, Supabase түлхүүр, банкны мэдээлэл, хувийн имэйл/утасны дугаарыг чатад бүү явуул. Алдаа хуваалцахдаа нууц утгуудыг эхлээд арилга. GitHub болон Supabase-ийн тохиргоо, нууц түлхүүрийг том хүн хариуцаж, хүүхэд зөвхөн зохиомол өгөгдлөөр турших нь зөв.
