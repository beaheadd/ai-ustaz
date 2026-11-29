/** Ленивый чанк экранов (screens/lazy.ts, 29.11.2026): «Как произносить буквы» (махраджи) и «Учимся намазу». */
export { Махраджи } from '../MakharijScreen';
export { БукваМахраджаЭкран } from '../MakharijLetterScreen';
export { РазделНамаза, УчимсяНамазу } from '../NamazLearnScreen';

// Загрузчик данных — для engine/prefetch.ts (модуль данных остаётся в этом чанке).
export { загрузитьНамаз } from '../../namaz/data';
