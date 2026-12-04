/**
 * Ogg Opus — ЧИСТЫЕ функции (без браузера и без импортов: их проверяет scripts/test-speech.mjs в node).
 * Владелец 04.12.2026: «Можешь сжимать перед отправкой. Это важно» — запись для речевого сервиса уходит не WAV
 * (16 кГц × 16 бит = 32 КБ/с), а Opus ≈ 24 кбит/с (≈ 3 КБ/с, в ~10 раз меньше) — на слабой мобильной связи быстрее.
 * Кодирует браузер (WebCodecs AudioEncoder, speech/opus.web.ts); здесь — только упаковка пакетов Opus в контейнер Ogg
 * (RFC 3533 + RFC 7845), который сервер читает тем же soundfile/libsndfile, что и WAV (speech/aiustaz_speech/audio.py).
 *
 * Контракт:
 *   заголовокOpus(частотаВхода, предпропуск) → Uint8Array — «OpusHead» (19 байт, 1 канал, семейство 0);
 *   собратьOggOpus({ пакеты, заголовок, частотаВхода, отсчётов }) → Uint8Array — страницы: OpusHead (BOS), OpusTags,
 *     звук; гранула — в отсчётах 48 кГц (RFC 7845 §4), на последней странице (EOS) = предпропуск + отсчётов × 48000/частота,
 *     так декодер отрезает добивку кодера в конце; пакеты — по 20 мс (960 при 48 кГц), длительность берётся из TOC пакета;
 *   crcOgg(байты) → number — CRC-32 Ogg (полином 0x04C11DB7, без отражения, начальное 0).
 * Приватность: только байты в памяти страницы; ничего не сохраняется.
 */

const ТАБЛИЦА_CRC = (() => {
  const т = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let r = i << 24;
    for (let j = 0; j < 8; j += 1) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    т[i] = r >>> 0;
  }
  return т;
})();

export function crcOgg(байты: Uint8Array): number {
  let crc = 0;
  for (let i = 0; i < байты.length; i += 1) crc = ((crc << 8) ^ ТАБЛИЦА_CRC[((crc >>> 24) ^ байты[i]) & 0xff]) >>> 0;
  return crc >>> 0;
}

/** Длительность пакета Opus в отсчётах 48 кГц по байту TOC (RFC 6716 §3.1). */
export function длительностьПакета48(пакет: Uint8Array): number {
  if (пакет.length === 0) return 0;
  const toc = пакет[0];
  const конфиг = toc >> 3;
  let кадр: number; // в отсчётах 48 кГц
  if (конфиг < 12) кадр = [480, 960, 1920, 2880][конфиг & 3]; // SILK: 10/20/40/60 мс
  else if (конфиг < 16) кадр = [480, 960][конфиг & 1]; // гибрид: 10/20 мс
  else кадр = [120, 240, 480, 960][конфиг & 3]; // CELT: 2,5/5/10/20 мс
  const код = toc & 3;
  let кадров = 1;
  if (код === 1 || код === 2) кадров = 2;
  else if (код === 3) кадров = пакет.length > 1 ? пакет[1] & 0x3f : 0;
  return кадр * кадров;
}

export function заголовокOpus(частотаВхода: number, предпропуск = 312): Uint8Array {
  const б = new Uint8Array(19);
  const д = new DataView(б.buffer);
  б.set([0x4f, 0x70, 0x75, 0x73, 0x48, 0x65, 0x61, 0x64], 0); // OpusHead
  б[8] = 1; // версия
  б[9] = 1; // каналов
  д.setUint16(10, предпропуск, true);
  д.setUint32(12, частотаВхода, true);
  д.setInt16(16, 0, true); // усиление
  б[18] = 0; // семейство раскладки
  return б;
}

/** Предпропуск из готового OpusHead (если кодер отдал свой), иначе null. */
export function предпропускИз(заголовок: Uint8Array | null | undefined): number | null {
  if (!заголовок || заголовок.length < 19) return null;
  const подпись = String.fromCharCode(...заголовок.subarray(0, 8));
  if (подпись !== 'OpusHead') return null;
  return заголовок[10] | (заголовок[11] << 8);
}

function тегиOpus(): Uint8Array {
  const производитель = [0x41, 0x49, 0x55, 0x73, 0x74, 0x61, 0x7a]; // «AIUstaz»
  const б = new Uint8Array(8 + 4 + производитель.length + 4);
  б.set([0x4f, 0x70, 0x75, 0x73, 0x54, 0x61, 0x67, 0x73], 0); // OpusTags
  const д = new DataView(б.buffer);
  д.setUint32(8, производитель.length, true);
  б.set(производитель, 12);
  д.setUint32(12 + производитель.length, 0, true); // тегов нет
  return б;
}

function страница(пакеты: Uint8Array[], гранула: number, серия: number, номер: number, флаги: number): Uint8Array {
  const сегменты: number[] = [];
  for (const п of пакеты) {
    let n = п.length;
    while (n >= 255) {
      сегменты.push(255);
      n -= 255;
    }
    сегменты.push(n);
  }
  const тело = пакеты.reduce((с, п) => с + п.length, 0);
  const б = new Uint8Array(27 + сегменты.length + тело);
  const д = new DataView(б.buffer);
  б.set([0x4f, 0x67, 0x67, 0x53], 0); // OggS
  б[4] = 0;
  б[5] = флаги;
  // гранула — 64 бита; у нас < 2^53
  д.setUint32(6, гранула % 0x100000000, true);
  д.setUint32(10, Math.floor(гранула / 0x100000000), true);
  д.setUint32(14, серия, true);
  д.setUint32(18, номер, true);
  д.setUint32(22, 0, true);
  б[26] = сегменты.length;
  б.set(сегменты, 27);
  let м = 27 + сегменты.length;
  for (const п of пакеты) {
    б.set(п, м);
    м += п.length;
  }
  д.setUint32(22, crcOgg(б), true);
  return б;
}

export type ВходOgg = {
  пакеты: Uint8Array[];
  частотаВхода: number;
  отсчётов: number; // сколько отсчётов в частотаВхода было подано кодеру
  заголовок?: Uint8Array | null; // OpusHead от кодера (decoderConfig.description), если есть
  серия?: number;
};

export function собратьOggOpus(вход: ВходOgg): Uint8Array<ArrayBuffer> {
  const { пакеты, частотаВхода, отсчётов } = вход;
  const серия = (вход.серия ?? 0x41495553) >>> 0;
  const предпропуск = предпропускИз(вход.заголовок) ?? 312;
  const заголовок = предпропускИз(вход.заголовок) !== null ? (вход.заголовок as Uint8Array) : заголовокOpus(частотаВхода, предпропуск);
  const конец = предпропуск + Math.round((отсчётов * 48000) / частотаВхода);
  const страницы: Uint8Array[] = [страница([заголовок], 0, серия, 0, 0x02), страница([тегиOpus()], 0, серия, 1, 0)];
  let гранула = 0;
  let номер = 2;
  let набор: Uint8Array[] = [];
  let сегментов = 0;
  const сброс = (последняя: boolean) => {
    if (!набор.length && !последняя) return;
    страницы.push(страница(набор, последняя ? Math.min(гранула, конец) : гранула, серия, номер, последняя ? 0x04 : 0));
    номер += 1;
    набор = [];
    сегментов = 0;
  };
  for (let i = 0; i < пакеты.length; i += 1) {
    const п = пакеты[i];
    const нужно = Math.floor(п.length / 255) + 1;
    if (сегментов + нужно > 255 || набор.length >= 50) сброс(false);
    набор.push(п);
    сегментов += нужно;
    гранула += длительностьПакета48(п);
  }
  сброс(true);
  const всего = страницы.reduce((с, с2) => с + с2.length, 0);
  const итог = new Uint8Array(всего);
  let м = 0;
  for (const с of страницы) {
    итог.set(с, м);
    м += с.length;
  }
  return итог;
}
