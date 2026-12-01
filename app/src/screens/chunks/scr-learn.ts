/** Ленивый чанк экранов (screens/lazy.ts, 29.11.2026): «Как произносить буквы» (махраджи) и «Учимся намазу». */
export { Махраджи } from '../MakharijScreen';
export { БукваМахраджаЭкран } from '../MakharijLetterScreen';
export { РазделНамаза, УчимсяНамазу } from '../NamazLearnScreen';
// «40 парыз» (владелец 01.12.2026: «Вместо Хадиса подключи 40 парыз»).
export { Парыз } from '../FarzScreen';

// Загрузчик данных — для engine/prefetch.ts (модуль данных остаётся в этом чанке).
export { загрузитьНамаз } from '../../namaz/data';
// Схема махраджа «откуда звук» для «Әліппе» и тренажёра (владелец 01.12.2026) — грузится из alifba/parts.tsx лениво.
export { СхемаЗвука } from '../../alifba/scheme';
