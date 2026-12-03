/**
 * Непрерывный микрофон — Android/iOS. ЗАГЛУШКА: на телефоне AI Ustaz открывается сайтом (TWA, оболочка iPhone) —
 * там работает speech/stream.web.ts. Интерфейс — speech/stream.ts.
 */
import type * as Интерфейс from './stream';
import { ОшибкаПотока } from './sledCore';

export const потокПоддерживается: typeof Интерфейс.потокПоддерживается = () => false;

export const открытьПоток: typeof Интерфейс.открытьПоток = async () => {
  throw new ОшибкаПотока('не-поддерживается');
};
