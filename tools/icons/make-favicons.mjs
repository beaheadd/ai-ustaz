#!/usr/bin/env node
/**
 * Значок сайта aiustaz.pro для поисковиков и вкладки браузера (favicon) — постоянные файлы в корне сайта.
 *
 * Владелец 02.12.2026 (через ведущего): в выдаче Google у aiustaz.pro — серый глобус вместо нашего значка. Причина: в
 * index.html был только значок data:image/svg+xml (Google его не берёт), а /favicon.ico, /favicon.png, /favicon.svg — 404.
 * Требования Google: файл доступен роботу, сторона кратна 48 px, адрес постоянный.
 *
 * Рисунок — тот же, что значки приложения (tools/icons/make-icons.mjs svgЗначка, вариант «А» владельца 20.11.2026: мечеть,
 * полумесяц и звезда на изумрудной плитке), а не прежняя книжка из data:-значка. Без лиц и надписей.
 *
 * Контракт: node tools/icons/make-favicons.mjs [папка=app/public]
 *   → favicon.ico            — ICO с тремя PNG внутри: 16, 32, 48 px (вид 'any' — скруглённая плитка, прозрачные углы);
 *     favicon.svg            — тот же рисунок вектором (id градиентов латиницей «f-…»);
 *     favicon-48x48.png, favicon-96x96.png, favicon-192x192.png — вид 'any';
 *     apple-touch-icon.png   — 180 × 180, вид 'apple' (непрозрачный квадрат; iOS сама скругляет; ищет его в корне).
 *   Имена БЕЗ хэша — постоянные адреса (check-dist п. 1а: ровно эти файлы, размеры, предел байт). PNG сжимаются pngquant,
 *   как значки PWA. Повторный запуск на той же машине даёт те же байты.
 *   export ФАВИКОНЫ — список файлов и размеров (его же читает app/scripts/check-dist.mjs).
 * Ссылки в app/public/index.html: <link rel="icon" href="/favicon.ico" sizes="48x48">, svg, png 192.
 * Выкладка через batr-world: его .gitignore отбрасывает *.png и *.ico — нужны исключения (см. check-dist п. 5).
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { svgЗначка, сжать, вPNG } from './make-icons.mjs';

const здесь = path.dirname(fileURLToPath(import.meta.url));
const корень = path.resolve(здесь, '..', '..');

/** Файлы значка сайта: имя → размеры (ICO — несколько) и вид рисунка svgЗначка. */
export const ФАВИКОНЫ = [
  { имя: 'favicon.ico', размеры: [16, 32, 48], вид: 'any' },
  { имя: 'favicon.svg', размеры: [512], вид: 'any' },
  { имя: 'favicon-48x48.png', размеры: [48], вид: 'any' },
  { имя: 'favicon-96x96.png', размеры: [96], вид: 'any' },
  { имя: 'favicon-192x192.png', размеры: [192], вид: 'any' },
  { имя: 'apple-touch-icon.png', размеры: [180], вид: 'apple' },
];

/** ICO из PNG-кадров (формат Vista+: PNG внутри ICO понимают все браузеры и Google). кадры: [{ размер, png }]. */
export function собратьICO(кадры) {
  const шапка = Buffer.alloc(6 + 16 * кадры.length);
  шапка.writeUInt16LE(0, 0); // резерв
  шапка.writeUInt16LE(1, 2); // тип: значок
  шапка.writeUInt16LE(кадры.length, 4);
  let смещение = шапка.length;
  кадры.forEach(({ размер, png }, i) => {
    const о = 6 + 16 * i;
    шапка.writeUInt8(размер >= 256 ? 0 : размер, о);
    шапка.writeUInt8(размер >= 256 ? 0 : размер, о + 1);
    шапка.writeUInt8(0, о + 2); // цветов в палитре — нет
    шапка.writeUInt8(0, о + 3);
    шапка.writeUInt16LE(1, о + 4); // плоскости
    шапка.writeUInt16LE(32, о + 6); // бит на точку
    шапка.writeUInt32LE(png.length, о + 8);
    шапка.writeUInt32LE(смещение, о + 12);
    смещение += png.length;
  });
  return Buffer.concat([шапка, ...кадры.map((к) => к.png)]);
}

/** Разбор ICO: [{ ширина, высота, png: Buffer }] или null, если это не ICO из PNG-кадров (для check-dist). */
export function разобратьICO(байты) {
  if (байты.length < 6 || байты.readUInt16LE(0) !== 0 || байты.readUInt16LE(2) !== 1) return null;
  const число = байты.readUInt16LE(4);
  const кадры = [];
  for (let i = 0; i < число; i++) {
    const о = 6 + 16 * i;
    if (о + 16 > байты.length) return null;
    const длина = байты.readUInt32LE(о + 8);
    const начало = байты.readUInt32LE(о + 12);
    if (начало + длина > байты.length) return null;
    const png = байты.subarray(начало, начало + длина);
    if (!png.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return null;
    кадры.push({ ширина: png.readUInt32BE(16), высота: png.readUInt32BE(20), png });
  }
  return кадры;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const папка = path.resolve(process.argv[2] ?? path.join(корень, 'app/public'));
  fs.mkdirSync(папка, { recursive: true });
  const { chromium } = createRequire(import.meta.url)('playwright');
  const браузер = await chromium.launch();
  try {
    for (const ф of ФАВИКОНЫ) {
      let байты;
      if (ф.имя.endsWith('.svg')) {
        байты = Buffer.from(svgЗначка(ф.размеры[0], ф.вид, undefined, 'f') + '\n', 'utf8');
      } else {
        const кадры = [];
        for (const р of ф.размеры) кадры.push({ размер: р, png: сжать(await вPNG(браузер, svgЗначка(р, ф.вид, undefined, 'f'), р)) });
        байты = ф.имя.endsWith('.ico') ? собратьICO(кадры) : кадры[0].png;
      }
      fs.writeFileSync(path.join(папка, ф.имя), байты);
      console.log(`${ф.имя}  ${ф.размеры.join('+')} px  ${(байты.length / 1024).toFixed(1)} КБ`);
    }
  } finally {
    await браузер.close();
  }
}
