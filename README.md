# spacetube3

## Загрузка ассетов

```
npm install
npm run uploader
```

Страница откроется на порту 8080 (другой порт: `PORT=...`). Архивы распаковываются в `assets-raw/unpacked/`,
отдельные файлы попадают в `assets-raw/files/`. Папка `assets-raw/` не хранится в Git.

## Игра

### Запуск без установки

- **В браузере:** https://damian5965.github.io/spacetube3/ (GitHub Pages).
- **Архив:** [SPACETUBE.zip](docs/SPACETUBE.zip) (15 МБ). Распакуй и открой `SPACETUBE.html` двойным щелчком, интернет не нужен.

Обе сборки лежат в `docs/`, обновить: `npm run release`.

Шутер от третьего лица внутри космической станции-трубы, вдохновлён Betty Bad. Three.js + Vite.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # готовая статика в dist/
```

| Клавиша | Действие |
| --- | --- |
| WASD | бег по полу, стенам и потолку |
| Мышь | взгляд и прицел |
| ЛКМ / F | огонь |
| ПКМ / R | щит, отражает выстрелы |
| Space | прыжок; второй раз в воздухе: перелёт на противоположную стенку |
| Shift | спринт |
| Q / E | рывок |
| 1 / 2 / 3 | бластер, плазма-дробь, ракеты |
| C | режим камеры |
| Esc / P | пауза и настройки |

Код: `src/path.js` (координаты трубы), `src/level.js` (отсеки, ловушки), `src/player.js`, `src/enemies.js` (враги и расстановка `SPAWNS`), `src/main.js` (правила).
Модели в `public/assets` собираются из `assets-raw` командой `npm run assets`.

### Права на ассеты

Анимации: Quaternius Universal Animation Library (CC0). Права на модели Sketchfab нужно проверить до публикации, особенно монстра (автор указывает права работодателя) и робота (пометка NoAI).
