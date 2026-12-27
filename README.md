# Сайт Свято-Хрестовоздвиженського храму, Дніпро

Подання церковних записок онлайн. Статичний [Astro](https://astro.build).
Перегляд: https://codeacee.github.io/hram/

Зараз це прототип: записки нікуди не надсилаються, оплата не підключена, сторінка закрита від пошуковиків (`noindex` у `src/layouts/Base.astro`).

## Локально

```bash
npm install
npm run dev   # http://localhost:4321
```

## Що де лежить

- `src/data/treby.ts`: перелік треб, назви та описи.
- `src/components/`: шапка, перший екран, підказки (`Guide`), форма записки, поради (`Advice`), дні поминання (`Memorial`), про храм, пожертва, контакти.
- `src/scripts/rays.ts`: власний WebGL-шейдер променів.
- `src/scripts/note.ts`: логіка форми. Сюди підключатиметься надсилання.
- `src/pages/admin.astro`, `src/scripts/admin.ts`: макет кабінету храму (`/admin`) на вигаданих записках.
- `src/data/notes.ts`: дні сорокоуста, живі й спочилі. Перевірка: `npm test`.
- `src/assets/`: фото храму.

## Деплой

`.github/workflows/deploy.yml` збирає сайт з `--base /hram` і публікує на GitHub Pages після кожного push у `master`.
Якщо репозиторій називатиметься інакше, змініть `/hram` у цьому файлі.
