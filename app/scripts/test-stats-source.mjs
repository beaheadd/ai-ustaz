#!/usr/bin/env node
/**
 * Тест «откуда пришли» (без браузера): node scripts/test-stats-source.mjs  (npm run test:stats)
 *   stats/referrer.ts — группа источника из document.referrer (google, yandex, bing, соцсети, мессенджеры, batr.kz,
 *     другой сайт — домен второго уровня, свой домен и пусто — прямой заход, android-app:// — по пакету, встроенный
 *     браузер без реферера), UTM-метки (нижний регистр, [a-z0-9_.-], ≤ 64), адрес после history.replaceState: без utm_* и
 *     кликовых меток, с сохранением #/… маршрута, ?r= и ?source=;
 *   stats/source.ts — iPhone-приложение (метка userAgent) → ios.
 * Решение владельца 29.11.2026: Google Analytics не ставим, «Ок делай 3 пункта» — своя статистика «Откуда пришли».
 * Те же группы — на сервере (server/stats.py группа_источника, test_stats_referrer.py): проверяем совпадение на общем списке.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { группаХоста, группаРеферера, меткаUTM, меткиUTM, адресБезМеток } = await import('../src/stats/referrer.ts');
const { источникЗапуска } = await import('../src/stats/source.ts');

let проверок = 0;
function тест(имя, ф) {
  ф();
  проверок += 1;
  console.log('  ✓ ' + имя);
}

const ХОСТЫ = [
  ['', 'direct'], ['aiustaz.pro', 'direct'], ['www.aiustaz.pro', 'direct'], ['google.com', 'google'], ['www.google.kz', 'google'],
  ['news.google.co.uk', 'google'], ['yandex.ru', 'yandex'], ['ya.ru', 'yandex'], ['yandex.com.tr', 'yandex'], ['bing.com', 'bing'],
  ['l.instagram.com', 'instagram'], ['l.facebook.com', 'facebook'], ['m.facebook.com', 'facebook'], ['wa.me', 'whatsapp'],
  ['web.whatsapp.com', 'whatsapp'], ['t.me', 'telegram'], ['vm.tiktok.com', 'tiktok'], ['youtu.be', 'youtube'], ['m.vk.com', 'vk'],
  ['batr.kz', 'batr.kz'], ['shop.batr.kz', 'batr.kz'], ['news.example.com', 'example.com'], ['kaspi.com.kz', 'kaspi.com.kz'],
  ['www.bbc.co.uk', 'bbc.co.uk'], ['nur.kz', 'nur.kz'], ['192.168.0.1', 'other'], ['localhost', 'other'], ['notgoogle.com', 'notgoogle.com'],
  ['google.com.evil.io', 'evil.io'],
];

тест('группаХоста: поисковики, соцсети, мессенджеры, batr.kz, другой сайт — домен второго уровня', () => {
  for (const [хост, группа] of ХОСТЫ) assert.equal(группаХоста(хост), группа, хост);
});

тест('группы клиента = группы сервера (server/stats.py группа_источника)', () => {
  let py;
  try {
    py = execFileSync('python3', ['-I', '-c', 'import json,sys; sys.path.insert(0, sys.argv[1]); import stats; print(json.dumps([stats.группа_источника(х) for х in json.loads(sys.argv[2])]))',
      path.join(корень, '..', 'server'), JSON.stringify(ХОСТЫ.map(([х]) => х))], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (е) {
    console.log('    (python3 с fastapi нет — сверка с сервером пропущена: ' + String(е.message).split('\n')[0] + ')');
    return;
  }
  assert.deepEqual(JSON.parse(py), ХОСТЫ.map(([х]) => группаХоста(х)));
});

тест('группаРеферера: только группа, без пути и параметров поиска', () => {
  assert.equal(группаРеферера('https://www.google.com/search?q=%D1%81%D0%B5%D0%BA%D1%80%D0%B5%D1%82'), 'google');
  assert.equal(группаРеферера('https://l.instagram.com/?u=https%3A%2F%2Faiustaz.pro%2F&e=AT0'), 'instagram');
  assert.equal(группаРеферера('https://aiustaz.pro/#/quran'), 'direct');
  assert.equal(группаРеферера('https://batr.kz/aiustaz/'), 'batr.kz');
  assert.equal(группаРеферера('https://blog.example.org/post/1?id=5'), 'example.org');
  assert.equal(группаРеферера(''), 'direct');
  assert.equal(группаРеферера('не адрес'), 'other');
  assert.equal(группаРеферера('file:///home/x.html'), 'other');
});

тест('android-app:// — по пакету приложения (Telegram, WhatsApp, Google), своё TWA — прямой заход', () => {
  assert.equal(группаРеферера('android-app://org.telegram.messenger/'), 'telegram');
  assert.equal(группаРеферера('android-app://com.whatsapp'), 'whatsapp');
  assert.equal(группаРеферера('android-app://com.google.android.googlequicksearchbox/https/www.google.com'), 'google');
  assert.equal(группаРеферера('android-app://pro.aiustaz.app'), 'direct');
  assert.equal(группаРеферера('android-app://com.example.notes'), 'app');
});

тест('без реферера во встроенном браузере соцсети — её группа', () => {
  assert.equal(группаРеферера('', 'Instagram'), 'instagram');
  assert.equal(группаРеферера('', 'WhatsApp'), 'whatsapp');
  assert.equal(группаРеферера('', 'Telegram'), 'telegram');
  assert.equal(группаРеферера('', 'WebView'), 'direct');
  assert.equal(группаРеферера('https://t.me/', 'Instagram'), 'telegram');
});

тест('меткаUTM: нижний регистр, пробелы → _, только [a-z0-9_.-], ≤ 64', () => {
  assert.equal(меткаUTM('Instagram'), 'instagram');
  assert.equal(меткаUTM('  Black Friday 2026! '), 'black_friday_2026');
  assert.equal(меткаUTM('рамадан-2027'), '-2027');
  assert.equal(меткаUTM('a'.repeat(100)), 'a'.repeat(64));
  assert.equal(меткаUTM(5), '');
});

тест('меткиUTM: только utm_source / utm_medium / utm_campaign и только непустые', () => {
  assert.deepEqual(меткиUTM('?utm_source=Instagram&utm_medium=social&utm_campaign=test&utm_term=x&q=1'), { s: 'instagram', m: 'social', c: 'test' });
  assert.deepEqual(меткиUTM('?utm_source=instagram&utm_campaign=test'), { s: 'instagram', c: 'test' });
  assert.deepEqual(меткиUTM('?utm_source=%D1%84%D0%BE%D1%82%D0%BE'), {});
  assert.deepEqual(меткиUTM(''), {});
});

тест('адресБезМеток: убирает utm_* и кликовые метки, сохраняет #/… маршрут, ?r= и ?source=', () => {
  assert.equal(адресБезМеток('/', '?utm_source=instagram&utm_campaign=test', '#/quran/sura?n=2'), '/#/quran/sura?n=2');
  assert.equal(адресБезМеток('/', '?r=abc234&utm_source=instagram&utm_campaign=test', '#/invite'), '/?r=abc234#/invite');
  assert.equal(адресБезМеток('/index.html', '?source=twa&utm_medium=x&fbclid=IwAR1', ''), '/index.html?source=twa');
  assert.equal(адресБезМеток('/', '?gclid=1&yclid=2&igshid=3&ttclid=4&UTM_SOURCE=5', '#/'), '/#/');
  assert.equal(адресБезМеток('/', '?r=abc234&source=pwa', '#/'), null, 'убирать нечего — адрес не трогаем');
  assert.equal(адресБезМеток('/', '', '#/quran'), null);
});

тест('source.ts: iPhone-приложение (метка userAgent) — ios; ?source=ios без метки — сайт', () => {
  assert.equal(источникЗапуска({ поиск: '?source=ios', реферер: '', автономно: false, оболочкаIOS: true }).источник, 'ios');
  assert.equal(источникЗапуска({ поиск: '', реферер: '', автономно: false, оболочкаIOS: true }).источник, 'ios');
  assert.equal(источникЗапуска({ поиск: '?source=ios', реферер: '', автономно: false }).источник, 'web');
  assert.equal(источникЗапуска({ поиск: '?source=twa', реферер: '', автономно: false }).источник, 'twa');
});

console.log(`OK: откуда пришли — ${проверок} проверок`);
