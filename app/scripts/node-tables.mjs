/**
 * Для тестов в node: кладёт «таблицы» ленивых чанков языков (src/i18n/locales/lang-<язык>.json) в i18n/tables.ts — как
 * это делает приложение после загрузки чанка (i18n/index.tsx загрузитьЛокаль). Названия намазов, месяцев, дней недели и
 * ведомств ar, tr, id, ur, bn, ky, tt, az, zh живут в чанках (02.12.2026, бенгальский: главный чанк не растёт; 03.12.2026 —
 * ky, tt, az, zh так же, НОВЫЕ_ЯЗЫКИ); без этого в node — en.
 * import { установитьТаблицыЯзыков } from './node-tables.mjs'; await установитьТаблицыЯзыков();
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ПАПКА = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'i18n', 'locales');

export async function установитьТаблицыЯзыков() {
  const { установитьТаблицы } = await import('../src/i18n/tables.ts');
  const { НОВЫЕ_ЯЗЫКИ } = await import('../src/i18n/languages.ts');
  for (const я of НОВЫЕ_ЯЗЫКИ) установитьТаблицы(я, JSON.parse(fs.readFileSync(path.join(ПАПКА, `lang-${я}.json`), 'utf8')).таблицы);
}
