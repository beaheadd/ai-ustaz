/**
 * Сжатие записи в Opus — БРАУЗЕР (интерфейс — speech/opus.ts). WebCodecs AudioEncoder (Chrome/Edge 94+, Firefox 130+,
 * Safari — где есть) кодирует отсчёты в пакеты Opus 20 мс, speech/oggOpus.ts упаковывает их в Ogg. Нет AudioEncoder,
 * кодер не берёт конфигурацию, ошибка или дольше 3 с — null, и отправляется прежний WAV (speech/sled.ts, speech/check.ts).
 * Всё в памяти страницы; ничего не сохраняется.
 */
import type * as Интерфейс from './opus';
import { собратьOggOpus } from './oggOpus';

export const БИТРЕЙТ_OPUS = 24_000;
const ПРЕДЕЛ_МС = 3_000;

type Кодер = {
  configure(к: Record<string, unknown>): void;
  encode(д: unknown): void;
  flush(): Promise<void>;
  close(): void;
  state: string;
};
type КонструкторКодера = {
  new (н: { output: (кусок: { byteLength: number; copyTo(б: Uint8Array): void }, мета?: { decoderConfig?: { description?: ArrayBuffer | ArrayBufferView } }) => void; error: (е: unknown) => void }): Кодер;
  isConfigSupported?(к: Record<string, unknown>): Promise<{ supported?: boolean }>;
};
type КонструкторДанных = new (н: Record<string, unknown>) => { close(): void };

let поддержка: Promise<boolean> | null = null;

function конструкторы(): { Кодер: КонструкторКодера; Данные: КонструкторДанных } | null {
  if (typeof globalThis === 'undefined') return null;
  const г = globalThis as unknown as { AudioEncoder?: КонструкторКодера; AudioData?: КонструкторДанных };
  return г.AudioEncoder && г.AudioData ? { Кодер: г.AudioEncoder, Данные: г.AudioData } : null;
}

function конфиг(частота: number, битрейт = БИТРЕЙТ_OPUS) {
  return { codec: 'opus', sampleRate: частота, numberOfChannels: 1, bitrate: битрейт, opus: { application: 'voip', complexity: 5 } };
}

async function поддерживается(частота: number): Promise<boolean> {
  const к = конструкторы();
  if (!к) return false;
  if (!поддержка) {
    поддержка = (async () => {
      try {
        if (!к.Кодер.isConfigSupported) return true;
        return (await к.Кодер.isConfigSupported(конфиг(частота))).supported === true;
      } catch {
        return false;
      }
    })();
  }
  return поддержка;
}

async function закодировать(отсчёты: Float32Array, частота: number, битрейт: number): Promise<Blob | null> {
  const к = конструкторы();
  if (!к || отсчёты.length === 0 || !(await поддерживается(частота))) return null;
  const пакеты: Uint8Array[] = [];
  let заголовок: Uint8Array | null = null;
  let сбой = false;
  const кодер = new к.Кодер({
    output: (кусок, мета) => {
      const б = new Uint8Array(кусок.byteLength);
      кусок.copyTo(б);
      пакеты.push(б);
      const о = мета?.decoderConfig?.description;
      if (о && !заголовок) заголовок = ArrayBuffer.isView(о) ? new Uint8Array(о.buffer, о.byteOffset, о.byteLength).slice() : new Uint8Array(о).slice();
    },
    error: () => {
      сбой = true;
    },
  });
  try {
    кодер.configure(конфиг(частота, битрейт));
    const данные = new к.Данные({ format: 'f32', sampleRate: частота, numberOfFrames: отсчёты.length, numberOfChannels: 1, timestamp: 0, data: отсчёты });
    кодер.encode(данные);
    данные.close();
    await кодер.flush();
  } catch {
    сбой = true;
  } finally {
    try {
      if (кодер.state !== 'closed') кодер.close();
    } catch {
      // уже закрыт
    }
  }
  if (сбой || !пакеты.length) return null;
  const ogg = собратьOggOpus({ пакеты, частотаВхода: частота, отсчётов: отсчёты.length, заголовок });
  return new Blob([ogg as Uint8Array<ArrayBuffer>], { type: 'audio/ogg' });
}

export const сжатьВOpus: typeof Интерфейс.сжатьВOpus = async (отсчёты, частота, битрейт = БИТРЕЙТ_OPUS) => {
  let таймер: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      закодировать(отсчёты, частота, битрейт).catch(() => null),
      new Promise<null>((готово) => {
        таймер = setTimeout(() => готово(null), ПРЕДЕЛ_МС);
      }),
    ]);
  } finally {
    clearTimeout(таймер);
  }
};
