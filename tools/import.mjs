// npm run import -- архив.zip [слот]
import path from 'node:path';
import { importAsset } from './pipeline.mjs';
import { guessSlot } from './slots.mjs';
const [file, slot = guessSlot(path.basename(file ?? ''))] = process.argv.slice(2);
if (!file || !slot) { console.error('Использование: npm run import -- архив.zip [слот]'); process.exit(1); }
console.log(await importAsset(file, slot, path.basename(file), (s) => console.log('·', s)));
