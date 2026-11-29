/** Ленивый чанк экранов (screens/lazy.ts, 29.11.2026): хадисы — разделы, раздел, хадис. */
export { Хадисы } from '../HadithScreen';
export { РазделХадисов } from '../HadithCategoryScreen';
export { Хадис } from '../HadithItemScreen';

// Загрузчики данных — для engine/prefetch.ts (модули данных остаются в этом чанке).
export { загрузитьЗаголовки } from '../../hadith/data';
export { запаснойЯзыкЗаголовков, языкЗаголовков } from '../../hadith/loader';
