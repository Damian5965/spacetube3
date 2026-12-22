// Слоты ассетов игры. match — автоопределение по имени файла.
export const SLOTS = [
  { id: 'hero', title: 'Главный герой', match: /costume|hero|astronaut|character|player/i, tris: 60000, tex: 2048, desc: 'Sci_Fi_Costume. Без скелета игра сделает риг сама' },
  { id: 'hero_anims', title: 'Герой с анимациями (Action Forge)', match: /action.?forge|anim|rigged/i, tris: 60000, tex: 2048, desc: 'GLB с клипами idle / run / jump / shoot. Заменяет слот «Главный герой»' },
  { id: 'monster', title: 'Монстр', match: /monster|peekaboo/i, tris: 25000, tex: 1024, desc: 'Peekaboo_Monster' },
  { id: 'robot', title: 'Робот-противник', match: /robot/i, tris: 25000, tex: 1024, desc: 'Robot_V8_0' },
  { id: 'spheres', title: 'Металлы (сферы)', match: /sphere/i, tris: 20000, tex: 1024, desc: 'Sci-Fi Sphere Collection: материалы обшивки' },
  { id: 'nightclub', title: 'Ночной клуб', match: /night.?club|pub/i, tris: 250000, tex: 1024, desc: 'NightClub: отсек-клуб, космос и планета, если они есть в сцене' },
  { id: 'station', title: 'Модули станции', match: /station/i, tris: 60000, tex: 1024, desc: 'Space_Station_Modular_Assets' },
  { id: 'props', title: 'Сай-фай пропсы', match: /props/i, tris: 20000, tex: 1024, desc: 'Sci-Fi Props Collection' },
  { id: 'tube', title: 'Труба-коридор', match: /hallway|tube/i, tris: 70000, tex: 2048, desc: 'Sci-fi Hallway Tube' },
];
// «герой» проверяется последним: в именах других архивов тоже встречается anim или character
const ORDER = [...SLOTS.filter((s) => !s.id.startsWith('hero')), SLOTS.find((s) => s.id === 'hero_anims'), SLOTS.find((s) => s.id === 'hero')];
export const guessSlot = (name) => ORDER.find((s) => s.match.test(name))?.id ?? null;
