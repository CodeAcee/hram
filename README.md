# Сайт Свято-Хрестовоздвиженського храму, Дніпро

Подання церковних записок онлайн. Статичний [Astro](https://astro.build).
Перегляд: https://codeacee.github.io/hram/

Без ключів Supabase сайт працює як прототип: записки нікуди не надсилаються, а кабінет показує вигадані приклади. Пожертва відкриває Банку monobank, оплату в кабінеті позначають вручну. Сторінка закрита від пошуковиків (`noindex` у `src/layouts/Base.astro`).

## Локально

```bash
npm install
npm run dev   # http://localhost:4321
```

## Що де лежить

- `src/data/treby.ts`: перелік треб, назви та описи.
- `src/pages/`: головна із запискою, `treby` (таїнства й календар вінчань), `rozklad`, `svyatyni`, `hram`, `zhyttya`.
- `src/pages/rozklad.astro`: розклад на місяць. Щомісяця впишіть новий, минулі дні ховаються самі.
- `src/pages/zhyttya.astro`: «Життя храму». Новини храм публікує, приховує й видаляє сам у кабінеті, вкладка «Новини».
- `src/data/contacts.ts`: адреса, Telegram, соцмережі, Банка monobank.
- `src/components/`: меню (`Nav`), перший екран (`Hero`), вибір треби, бланк і поради (`NoteForm`), дні поминання (`Memorial`), пожертва (`Give`), коротко про храм (`Temple`), контакти (`Footer`).
- `src/scripts/note.ts`: логіка форми. Сюди підключатиметься надсилання.
- `src/pages/admin.astro`, `src/scripts/admin.ts`: кабінет храму (`/admin`) зі входом за поштою й паролем.
- `src/data/notes.ts`: дні сорокоуста, живі й спочилі. Перевірка: `npm test`.
- `src/assets/`: фото храму.

- `supabase/migrations/`: таблиці, права доступу, сховище фото й нічне видалення прочитаних записок.
- `supabase/functions/submit-note/`: приймає записку, обмежує частоту, сповіщає в Telegram (без імен).
- `supabase/functions/_shared/note.ts`: правила перевірки, спільні для форми й сервера.

## Підключення Supabase

1. Створіть проєкт на [supabase.com](https://supabase.com/dashboard), регіон у ЄС.
2. Таблиці й функція:

   ```bash
   npx supabase login
   npx supabase link --project-ref <ref проєкту>
   npx supabase db push
   npx supabase functions deploy submit-note
   ```

3. Authentication → Sign In / Providers: вимкніть **Allow new users to sign up**. Мінімальна довжина пароля: 12.
4. Telegram: створіть бота в [@BotFather](https://t.me/BotFather), додайте його в закриту групу храму. Скопіюйте `supabase/functions/.env.example` у `supabase/functions/.env.prod.local`, заповніть і виконайте:

   ```bash
   npx supabase secrets set --env-file supabase/functions/.env.prod.local
   ```

5. Працівник храму: Authentication → Users → Add user, далі в SQL Editor дайте йому доступ (без цього кабінет не відкриється):

   ```sql
   update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"staff"}' where email = '<пошта>';
   ```

6. Публічні значення для сайту (Settings → API Keys, ключ `sb_publishable_…`), потім перезапустіть деплой:

   ```bash
   gh variable set PUBLIC_SUPABASE_URL --body https://<ref>.supabase.co
   gh variable set PUBLIC_SUPABASE_KEY --body sb_publishable_...
   gh workflow run Deploy
   ```

Секретний ключ (`sb_secret_…`) і токен бота ніколи не додавайте в `PUBLIC_…`, у код чи в чат.

## Перевірки

```bash
npm test             # правила форми, дні сорокоуста
npx supabase start   # потрібен Docker
npm run test:attack  # атаки на форму, базу й вхід, лише локально
```

## Деплой

`.github/workflows/deploy.yml` збирає сайт з `--base /hram` і публікує на GitHub Pages після кожного push у `master`.
Якщо репозиторій називатиметься інакше, змініть `/hram` у цьому файлі.
