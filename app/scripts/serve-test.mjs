#!/usr/bin/env node
/**
 * Локальный сервер, повторяющий aiustaz.pro для проверки сборки (только для тестов, не прод).
 *
 * Владелец 29.11.2026: приложение — в корне https://aiustaz.pro/ (было /aiustaz/). Как nginx aiustaz.pro
 * (batr-world deploy/aiustaz-app.nginx.conf):
 *   / и /index.html     → app/dist/index.html (no-cache);
 *   /<файл>             → app/dist/<файл>, если такой ФАЙЛ есть, иначе 404;
 *   чистые адреса SEO-страниц (02.12.2026, scripts/seo-pages.mjs) — как nginx `try_files $uri $uri.html $uri/index.html
 *                         =404`: /ru/namaz/almaty → ru/namaz/almaty.html, /ru/ → ru/index.html (выключить: чистые: false
 *                         или SERVE_CLEAN_URLS=0 — как прежний `try_files $uri =404`);
 *   /aiustaz, /aiustaz/… → 301 на /… с тем же ?query (старые ссылки и установленные PWA; #hash браузер сохраняет сам);
 *   стараяПапка         — только для теста переезда (e2e-update): /aiustaz/… отдаётся из этой папки как раньше, без
 *                         редиректа (сервер.переехать() включает редирект);
 *   /__batr/…           — «страница другого сайта» (ЗАГЛУШКА_BATR) для истории до приложения (e2e-nav);
 *   /api/…, /aiustaz-audio/… (без подделки аудио) — та же заглушка с 200: служб сервера здесь нет (как было до переезда);
 *   /version.json (если в папке нет) — { commit } из метки index.html, как кладёт tools/release-batr.sh.
 * Заголовки кэша: index.html — no-cache, файлы с хэшем — immutable. ЗАГЛУШКА_BATR — «страница batr.kz» для тестов,
 * где приложение открывают на чужом хосте (page.route).
 *
 * Сжатие (замеры скорости загрузки, 29.11.2026): по умолчанию ответы без сжатия (как раньше в тестах); сжатие: 'gzip'
 * (или SERVE_COMPRESS=gzip) — как nginx aiustaz.pro сейчас (gzip, уровень 5; тексты, JSON, SVG, шрифты), 'br' — brotli
 * (уровень 5, как модуль ngx_brotli «на лету»), если браузер его принимает, иначе gzip. Сжатый файл держится в памяти.
 *
 * Запуск: npm run serve:test  (PORT=5390 по умолчанию; папка сборки — DIST или app/dist).
 * Из кода: import { запуститьСервер } from './serve-test.mjs'; const с = await запуститьСервер({ порт: 0 });
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const ТИПЫ = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', // значки PWA (pwa/, исключение 19.11.2026)
};

export const ЗАГЛУШКА_BATR = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><title>batr.kz (тестовая заглушка)</title></head>
<body><h1>batr.kz — тестовая заглушка</h1><nav><a href="https://aiustaz.pro/">AI Ustaz</a></nav></body></html>`;

/**
 * аудио(путь) → { тип, тело: Buffer } | null — необязательная подделка своего зеркала аудио /aiustaz-audio/… (как nginx
 * aiustaz.pro: файл целиком или кусок по Range — 206). Только тесты (e2e-download.mjs: тоны, НЕ Коран).
 */
/** Сжимаемые типы — как gzip_types nginx aiustaz.pro (+ text/html, его nginx сжимает всегда). */
const СЖИМАЕМЫЕ = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.ttf', '.otf', '.woff2']);

export function запуститьСервер({ порт = Number(process.env.PORT ?? 5390), папка = process.env.DIST ?? path.join(корень, 'dist'), хост = '127.0.0.1', аудио = null, стараяПапка = null, сжатие = process.env.SERVE_COMPRESS || null, чистые = process.env.SERVE_CLEAN_URLS !== '0' } = {}) {
  const база = path.resolve(папка);
  let старая = стараяПапка ? path.resolve(стараяПапка) : null;
  const сжатые = new Map();
  const сжать = (файл, вид) => {
    const ключ = вид + ':' + файл + ':' + fs.statSync(файл).mtimeMs;
    let тело = сжатые.get(ключ);
    if (!тело) {
      const сырое = fs.readFileSync(файл);
      тело = вид === 'br' ? zlib.brotliCompressSync(сырое, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }) : zlib.gzipSync(сырое, { level: 5 });
      сжатые.set(ключ, тело);
    }
    return тело;
  };
  const отдатьФайл = (ответ, корневая, отн, запрос) => {
    const файл = path.resolve(корневая, '.' + отн);
    if (!(файл.startsWith(корневая + path.sep) && fs.existsSync(файл) && fs.statSync(файл).isFile())) return false;
    const это_index = path.basename(файл) === 'index.html';
    const заголовки = {
      'Content-Type': ТИПЫ[path.extname(файл).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': это_index || path.basename(файл) === 'push-sw.js' ? 'no-cache' : 'public, max-age=31536000, immutable',
    };
    const принимает = String(запрос?.headers['accept-encoding'] ?? '');
    const вид = !сжатие || !СЖИМАЕМЫЕ.has(path.extname(файл).toLowerCase()) ? null : сжатие === 'br' && /\bbr\b/.test(принимает) ? 'br' : /\bgzip\b/.test(принимает) ? 'gzip' : null;
    if (вид) {
      const тело = сжать(файл, вид);
      ответ.writeHead(200, { ...заголовки, 'Content-Encoding': вид, 'Content-Length': тело.length, Vary: 'Accept-Encoding' });
      ответ.end(тело);
      return true;
    }
    // Запись азана media/…mp3 (экран «Азан», 02.12.2026) — как nginx: куски по Range (перемотка и продолжение с места).
    const р = /^bytes=(\d+)-(\d*)$/.exec(String(запрос?.headers.range ?? ''));
    const размер = fs.statSync(файл).size;
    if (р && Number(р[1]) < размер) {
      const н = Number(р[1]);
      const к = р[2] === '' ? размер - 1 : Math.min(Number(р[2]), размер - 1);
      ответ.writeHead(206, { ...заголовки, 'Content-Range': `bytes ${н}-${к}/${размер}`, 'Content-Length': к - н + 1, 'Accept-Ranges': 'bytes' });
      fs.createReadStream(файл, { start: н, end: к }).pipe(ответ);
      return true;
    }
    ответ.writeHead(200, { ...заголовки, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(файл).pipe(ответ);
    return true;
  };
  const сервер = http.createServer((запрос, ответ) => {
    let путь;
    try {
      путь = decodeURIComponent(new URL(запрос.url ?? '/', 'http://локально').pathname);
    } catch {
      ответ.writeHead(400).end();
      return;
    }
    if (аудио && путь.startsWith('/aiustaz-audio/')) {
      const ф = аудио(путь);
      if (!ф) {
        ответ.writeHead(404, { 'Content-Type': 'text/plain' }).end('нет');
        return;
      }
      const р = /^bytes=(\d+)-(\d*)$/.exec(запрос.headers.range ?? '');
      if (р && Number(р[1]) < ф.тело.length) {
        const н = Number(р[1]);
        const к = р[2] === '' ? ф.тело.length - 1 : Math.min(Number(р[2]), ф.тело.length - 1);
        ответ.writeHead(206, { 'Content-Type': ф.тип, 'Content-Range': `bytes ${н}-${к}/${ф.тело.length}`, 'Content-Length': к - н + 1, 'Accept-Ranges': 'bytes' });
        ответ.end(ф.тело.subarray(н, к + 1));
        return;
      }
      ответ.writeHead(200, { 'Content-Type': ф.тип, 'Content-Length': ф.тело.length, 'Accept-Ranges': 'bytes', 'Cache-Control': путь.endsWith('.json') ? 'no-cache' : 'public, max-age=31536000, immutable' });
      ответ.end(ф.тело);
      return;
    }
    if (путь === '/aiustaz' || путь.startsWith('/aiustaz/')) {
      if (старая && путь.startsWith('/aiustaz/') && отдатьФайл(ответ, старая, путь.slice('/aiustaz'.length) === '/' ? '/index.html' : путь.slice('/aiustaz'.length), запрос)) return;
      if (!старая) {
        const поиск = new URL(запрос.url ?? '/', 'http://локально').search;
        ответ.writeHead(301, { Location: (путь.slice('/aiustaz'.length) || '/') + поиск }).end();
        return;
      }
    }
    if (путь.startsWith('/__batr/') || путь.startsWith('/api/') || путь.startsWith('/aiustaz-audio/')) {
      // /api/ и /aiustaz-audio/ — на сервере свои службы; здесь, как прежде, страница-заглушка (приложение это переносит).
      // «Чужая страница» в истории до приложения (e2e-nav: двойные нажатия) — только тесты.
      ответ.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      ответ.end(ЗАГЛУШКА_BATR);
      return;
    }
    if (отдатьФайл(ответ, база, путь === '/' ? '/index.html' : путь, запрос)) return;
    // Чистые адреса SEO-страниц (02.12.2026) — как nginx try_files $uri $uri.html $uri/index.html =404.
    if (чистые && путь !== '/' && (отдатьФайл(ответ, база, путь + '.html', запрос) || отдатьФайл(ответ, база, путь.replace(/\/$/, '') + '/index.html', запрос))) return;
    if (путь === '/version.json') {
      // На сервере его кладёт tools/release-batr.sh (тот же коммит, что метка сборки) — здесь так же, из index.html.
      let коммит = null;
      try {
        коммит = /<meta name="aiustaz-commit" content="([0-9a-f]+)"/.exec(fs.readFileSync(path.join(база, 'index.html'), 'utf8'))?.[1] ?? null;
      } catch {}
      ответ.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
      ответ.end(JSON.stringify({ source: 'beaheadd/mugalim', branch: 'test', commit: коммит, note: 'serve-test' }));
      return;
    }
    if (process.env.SERVE_TEST_LOG404) console.error('serve-test 404: ' + путь);
    ответ.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404');
  });
  return new Promise((готово, ошибка) => {
    сервер.once('error', ошибка);
    сервер.listen(порт, хост, () => {
      const адрес = сервер.address();
      готово({ сервер, порт: адрес.port, адрес: `http://${хост}:${адрес.port}`, переехать: () => (старая = null), закрыть: () => new Promise((з) => сервер.close(() => з())) });
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { адрес } = await запуститьСервер();
  console.log(`Тестовый сервер: ${адрес}/  (сборка: ${process.env.DIST ?? 'app/dist'}; Ctrl+C — стоп)`);
}
