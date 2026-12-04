#!/usr/bin/env node
/**
 * Тест плеера чтения кари без браузера: node scripts/test-audio.mjs  (npm run test:audio — вместе с e2e-audio.mjs)
 *   данные   — content/audio-sources.json: аль-Афаси своего домена «разрешено: false»; семь чтецов AlQuran Cloud
 *              (владелец 27.11.2026) — потоком с cdn.islamic.network, по умолчанию аль-Хусари, выбор человека, batr.kz —
 *              «не на этом сайте»; адрес по глобальному номеру аята; аудиофайлов Корана в app/public и content нет;
 *   sources  — форма и правило показа: разрешено строго true + дата + условия + база на своём домене; batr.kz —
 *              «не на этом сайте»; без HTMLAudioElement — «не поддерживается»; кривые записи отбрасываются;
 *   очередь  — АЯТОВ_В_СУРЕ = индексу сур (6236), нормализация, бисмилла (не у сур 1 и 9, только с аята 1),
 *              повтор аята ×N, отрезок по кругу, «следующий»/«предыдущий», предзагрузка пропускает повторы;
 *   тексты   — ru и kk с одинаковыми ключами; подпись Media Session без арабских букв (правило 9);
 *   ядро     — с поддельным <audio> и Media Session: смена src по `ended`, blob предзагрузки, повтор без смены src,
 *              конец суры → «стоп», pause перед ended — не пауза, пауза ОС, NotAllowedError → пауза, ошибки сети/файла и
 *              «Повторить», устаревшие отказы play(), кАяту, повтор ×5 запоминается, хранилище с исключениями, сессия
 *              без части действий, setPositionState, ни одного таймера (в фоне их душат);
 *   скорость — владелец 01.12.2026 («скорость 1x, 1.25, 1.5x, 2x»): 1 → 1,25 → 1,5 → 2 → 1, сразу на текущий файл и
 *              после каждой смены src (браузер сбрасывает playbackRate), preservesPitch, Media Session с этой скоростью,
 *              помнится в хранилище (старый формат без поля — 1), форматСкорости «1,25×» / «1.25×»;
 *   переход  — владелец 30.11.2026 («уменьшить время перехода с одного аята на другой… Секунда хватит»): предзагрузка
 *              стартует на `playing` (не раньше), у короткого аята (< 5 с) — два следующих по одному, не больше трёх blob;
 *              чтец CDN через свой кэш /aiustaz-audio/cdn/…, при сбое — тот же аят прямо с CDN, новое «Слушать» — снова
 *              через кэш; без сети — «нет связи», а не запасной путь.
 * Модули — TypeScript без импортов кода (только `import type`): node ≥ 22.18 снимает типы сам.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const репо = path.resolve(корень, '..');
const ядро = await import('../src/audio/core.ts');
const источники = await import('../src/audio/sources.ts');
const тексты = await import('../src/audio/texts.ts');
const веб = await import('../src/audio/web.ts');
const {
  АЯТОВ_В_СУРЕ, аятовВСуре, нормализоватьОчередь, первыйШаг, шагПослеКонца, шагВперёд, шагНазад, следующийФайл,
  адресАята, адресШага, создатьПлеер, ошибкаПоКоду, КЛЮЧ_ХРАНИЛИЩА, ПОВТОРЫ_АЯТА, следующиеФайлы, прямойАдресCdn,
  КОРОТКИЙ_АЯТ_С, МАКС_ФАЙЛОВ_В_ПАМЯТИ, СКОРОСТИ, скоростьИз, следующаяСкорость,
} = ядро;
const { проверитьИсточникиЧтения, выбратьИсточник, можноИграть } = источники;
const { ТЕКСТЫ_ПЛЕЕРА, названиеДляСессии, ЕСТЬ_АРАБСКИЙ, форматСкорости } = тексты;

let проверок = 0;
async function тест(имя, ф) {
  await ф();
  проверок += 1;
  console.log('  ✓ ' + имя);
}
const тик = () => new Promise((р) => setImmediate(р));

// ───────────────────────── Данные ─────────────────────────
console.log('Данные (content/audio-sources.json)');
const сырые = JSON.parse(fs.readFileSync(path.join(репо, 'content', 'audio-sources.json'), 'utf8'));
const ИСТОЧНИКИ = проверитьИсточникиЧтения(сырые);

await тест('аль-Афаси (свой домен): разрешено false, база пустая, шаблон {sura3}{aya3}.mp3 — первым в данных', () => {
  const [а] = ИСТОЧНИКИ;
  assert.equal(а.id, 'alafasy');
  assert.equal(а.разрешено, false);
  assert.equal(а.база, '');
  assert.equal(а.cdn, null);
  assert.equal(а.шаблон, '{sura3}{aya3}.mp3');
  assert.equal(а.кари.ru, 'Мишари Рашид аль-Афаси');
  assert.equal(можноИграть(а), false);
  assert.ok(!JSON.stringify(сырые).includes('://'), 'полных внешних адресов в данных нет — только хост CDN');
});
await тест('AlQuran Cloud (владелец 27.11.2026): семь чтецов потоком с cdn.islamic.network, проверенные битрейты', () => {
  const cdn = ИСТОЧНИКИ.filter((и) => и.cdn);
  assert.deepEqual(
    cdn.map((и) => [и.id, и.cdn.издание, и.cdn.битрейт]),
    [
      ['husary', 'ar.husary', 128],
      ['husary-mujawwad', 'ar.husarymujawwad', 128],
      ['abdulbasit', 'ar.abdulsamad', 64],
      ['ayyub', 'ar.muhammadayyoub', 128],
      ['suwayd', 'ar.aymanswoaid', 64],
      ['shatri', 'ar.shaatree', 128],
      ['alafasy-cdn', 'ar.alafasy', 128],
    ],
  );
  for (const и of cdn) {
    assert.equal(и.cdn.хост, 'cdn.islamic.network', и.id);
    assert.ok(можноИграть(и), и.id);
    assert.equal(и.датаРазрешения, '2026-11-27', и.id);
    assert.match(и.условия, /personal and educational use/, и.id);
    for (const я of ['ru', 'kk', 'uz', 'en']) {
      assert.ok(и.кари[я].length > 0, и.id + ' ' + я);
      assert.match(и.атрибуция[я], /AlQuran Cloud/, и.id + ' ' + я);
    }
    assert.ok(и.кари.ar && !/[A-Za-z]/.test(и.кари.ar), и.id + ' ar');
  }
  assert.deepEqual([...источники.РАЗРЕШЁННЫЕ_CDN], ['cdn.islamic.network']);
});
await тест('по умолчанию — аль-Хусари; выбор человека — если играет; batr.kz — «не-на-этом-сайте»; без <audio> — «не-поддерживается»', () => {
  for (const хост of ['aiustaz.pro', '127.0.0.1', 'localhost', '']) assert.equal(выбратьИсточник(ИСТОЧНИКИ, { хост, естьЗвук: true }).источник.id, 'husary', хост);
  assert.equal(выбратьИсточник(ИСТОЧНИКИ, { хост: 'aiustaz.pro', естьЗвук: true }, 'ayyub').источник.id, 'ayyub');
  assert.equal(выбратьИсточник(ИСТОЧНИКИ, { хост: 'aiustaz.pro', естьЗвук: true }, 'alafasy').источник.id, 'husary', 'без разрешения не выбирается');
  assert.equal(выбратьИсточник(ИСТОЧНИКИ, { хост: 'aiustaz.pro', естьЗвук: true }, 'нет-такого').источник.id, 'husary');
  for (const хост of ['batr.kz', 'www.batr.kz']) {
    assert.deepEqual(выбратьИсточник(ИСТОЧНИКИ, { хост, естьЗвук: true }, 'ayyub'), { источник: null, причина: 'не-на-этом-сайте' });
    assert.deepEqual(источники.играющиеИсточники(ИСТОЧНИКИ, { хост, естьЗвук: true }), []);
  }
  assert.equal(выбратьИсточник(ИСТОЧНИКИ, { хост: 'aiustaz.pro', естьЗвук: false }).причина, 'не-поддерживается');
  assert.deepEqual(
    источники.играющиеИсточники(ИСТОЧНИКИ, { хост: 'aiustaz.pro', естьЗвук: true }).map((и) => и.id),
    ['husary', 'husary-mujawwad', 'abdulbasit', 'ayyub', 'suwayd', 'shatri', 'alafasy-cdn'],
  );
  const безРазрешений = ИСТОЧНИКИ.map((и) => ({ ...и, разрешено: false }));
  for (const хост of ['batr.kz', 'aiustaz.pro', ''])
    assert.deepEqual(выбратьИсточник(безРазрешений, { хост, естьЗвук: true }), { источник: null, причина: 'нет-разрешения' });
});
await тест('адрес CDN: глобальный номер аята (1:1 → 1, 2:255 → 262, 114:6 → 6236), бисмилла = 1:1', () => {
  const х = ИСТОЧНИКИ.find((и) => и.id === 'husary');
  assert.equal(ядро.глобальныйНомер(1, 1), 1);
  assert.equal(ядро.глобальныйНомер(2, 1), 8);
  assert.equal(ядро.глобальныйНомер(2, 255), 262);
  assert.equal(ядро.глобальныйНомер(114, 6), 6236);
  assert.equal(адресАята(х, 2, 255), 'https://cdn.islamic.network/quran/audio/128/ar.husary/262.mp3');
  const а = ИСТОЧНИКИ.find((и) => и.id === 'abdulbasit');
  assert.equal(адресАята(а, 112, 1), 'https://cdn.islamic.network/quran/audio/64/ar.abdulsamad/' + ядро.глобальныйНомер(112, 1) + '.mp3');
  assert.ok(ядро.естьБисмиллаУ(х));
  const о = нормализоватьОчередь({ сура: 2 });
  assert.equal(адресШага(х, о, первыйШаг(о, true)), 'https://cdn.islamic.network/quran/audio/128/ar.husary/1.mp3');
  // Своё зеркало (владелец 27.11.2026: «из наших серверов отдавать»): тот же номер файла, свой домен.
  const хЗ = { ...х, зеркало: '/aiustaz-audio' };
  assert.equal(адресАята(хЗ, 2, 255), '/aiustaz-audio/128/ar.husary/262.mp3');
  assert.equal(адресШага(хЗ, о, первыйШаг(о, true)), '/aiustaz-audio/128/ar.husary/1.mp3');
  assert.equal(адресАята({ ...а, зеркало: '/aiustaz-audio' }, 114, 6), '/aiustaz-audio/64/ar.abdulsamad/6236.mp3');
  assert.equal(первыйШаг(о, true).вид, 'бисмилла');
});
await тест('CDN-запись: только хост из списка, издание вида ar.xxx, битрейт из списка', () => {
  const основа = { ...сырые.источники.find((и) => и.id === 'husary') };
  for (const cdn of [
    { хост: 'evil.example', издание: 'ar.husary', битрейт: 128 },
    { хост: 'cdn.islamic.network.evil', издание: 'ar.husary', битрейт: 128 },
    { хост: 'cdn.islamic.network', издание: '../x', битрейт: 128 },
    { хост: 'cdn.islamic.network', издание: 'ar.husary', битрейт: 100 },
    { хост: 'cdn.islamic.network', издание: 'ar.husary', битрейт: '128' },
    'cdn.islamic.network',
  ])
    assert.deepEqual(проверитьИсточникиЧтения({ источники: [{ ...основа, cdn }] }), [], JSON.stringify(cdn));
  const [и] = проверитьИсточникиЧтения({ источники: [{ ...основа, база: '/aiustaz-audio/x', шаблон: '{sura3}{aya3}.mp3' }] });
  assert.equal(и.база, '', 'у CDN база всегда пустая');
});
await тест('аудиофайлов Корана в app/public, app/src и content нет', () => {
  const аудио = /\.(mp3|m4a|ogg|oga|opus|wav|flac|aac|weba|webm)$/i;
  const обойти = (п) => (fs.existsSync(п) ? fs.readdirSync(п, { withFileTypes: true }).flatMap((з) => (з.isDirectory() ? обойти(path.join(п, з.name)) : [path.join(п, з.name)])) : []);
  // Исключение — азан уведомлений и экрана «Азан» (живой муэдзин, не Коран; владелец 02.12.2026): content/sounds/adhan.*,
  // takbir.* — только записанные в content/sounds/sources.json (как tools/audio/check_audio.py звук_уведомления).
  const звуки = new Set((JSON.parse(fs.readFileSync(path.join(репо, 'content', 'sounds', 'sources.json'), 'utf8')).файлы ?? []).map((з) => path.join(репо, 'content', 'sounds', з.файл)));
  const найдено = ['app/public', 'app/src', 'content']
    .flatMap((п) => обойти(path.join(репо, п)))
    .filter((ф) => аудио.test(ф) && !(звуки.has(ф) && /\/content\/sounds\/(adhan|takbir)\.(ogg|mp3|wav|m4a)$/.test(ф)));
  assert.deepEqual(найдено, []);
});

// ───────────────────────── Источники ─────────────────────────
console.log('Источники (src/audio/sources.ts)');
const разрешённый = {
  id: 'test-qari',
  кари: { ru: 'Кари (тест)', kk: 'Қари (тест)', ar: null },
  база: '/aiustaz-audio/test',
  шаблон: '{sura3}{aya3}.mp3',
  бисмилла: 'bismillah.mp3',
  разрешено: true,
  дата_разрешения: '2026-11-19',
  условия: 'тестовая запись',
  атрибуция: { ru: 'Тест', kk: 'Тест' },
};
await тест('разрешённый источник играет на своём домене; на batr.kz и его поддоменах — «не-на-этом-сайте»; без <audio> — «не-поддерживается»', () => {
  const [и] = проверитьИсточникиЧтения({ источники: [разрешённый] });
  assert.ok(можноИграть(и));
  assert.equal(выбратьИсточник([и], { хост: 'aiustaz.kz', естьЗвук: true }).источник, и);
  for (const хост of ['batr.kz', 'www.batr.kz', 'BATR.KZ.', 'analytics.batr.kz'])
    assert.equal(выбратьИсточник([и], { хост, естьЗвук: true }).причина, 'не-на-этом-сайте', хост);
  assert.equal(выбратьИсточник([и], { хост: 'aiustaz.kz', естьЗвук: false }).причина, 'не-поддерживается');
});
await тест('кривые записи отбрасываются; разрешение — строго true с датой и условиями', () => {
  const варианты = [
    { база: 'https://cdn.example.com/a' },
    { база: '//cdn.example.com/a' },
    { база: '/aiustaz-audio/../x' },
    { база: '/aiustaz/audio' },
    { база: 'aiustaz-audio' },
    { шаблон: '{sura3}.mp3' },
    { шаблон: '{sura3}{aya3}.wav' },
    { шаблон: '../{sura3}{aya3}.mp3' },
    { бисмилла: '../b.mp3' },
    { кари: { ru: 'x', kk: '' } },
    { id: 'Плохой id' },
  ];
  for (const в of варианты) assert.deepEqual(проверитьИсточникиЧтения({ источники: [{ ...разрешённый, ...в }] }), [], JSON.stringify(в));
  for (const в of [{ разрешено: 'true' }, { разрешено: 1 }, { дата_разрешения: null }, { дата_разрешения: '19.11.2026' }, { условия: '' }, { база: '' }]) {
    const [и] = проверитьИсточникиЧтения({ источники: [{ ...разрешённый, ...в }] });
    assert.ok(и, JSON.stringify(в));
    assert.equal(можноИграть(и), false, JSON.stringify(в));
  }
  assert.deepEqual(проверитьИсточникиЧтения(null), []);
  assert.equal(проверитьИсточникиЧтения({ источники: [разрешённый, разрешённый] }).length, 1, 'повтор id отброшен');
});

// ───────────────────────── Очередь ─────────────────────────
console.log('Очередь (src/audio/core.ts)');
await тест('АЯТОВ_В_СУРЕ = индексу сур app/public/quran (114 сур, 6236 аятов)', () => {
  const ман = fs.readFileSync(path.join(корень, 'src', 'quran', 'manifest.generated.ts'), 'utf8');
  const индекс = JSON.parse(fs.readFileSync(path.join(корень, 'public', ман.match(/индекс: '([^']+)'/)[1]), 'utf8'));
  assert.equal(АЯТОВ_В_СУРЕ.length, 114);
  assert.equal(АЯТОВ_В_СУРЕ.reduce((а, б) => а + б, 0), 6236);
  assert.deepEqual([...АЯТОВ_В_СУРЕ], индекс.суры.map((с) => с.аятов));
  assert.equal(аятовВСуре(0), 0);
  assert.equal(аятовВСуре(115), 0);
  assert.equal(аятовВСуре(2.5), 0);
});
await тест('нормализоватьОчередь: по умолчанию вся сура, бисмилла только с аята 1, повтор 1…9; неверное — null', () => {
  assert.deepEqual(нормализоватьОчередь({ сура: 2 }), { сура: 2, сАята: 1, поАят: 286, повторАята: 1, повторОтрезка: false, бисмиллаПеред: true });
  assert.deepEqual(нормализоватьОчередь({ сура: 2, сАята: 255 }, 3), { сура: 2, сАята: 255, поАят: 286, повторАята: 3, повторОтрезка: false, бисмиллаПеред: false });
  assert.equal(нормализоватьОчередь({ сура: 1, повторАята: 50 }).повторАята, 9);
  assert.equal(нормализоватьОчередь({ сура: 1, повторАята: 0 }).повторАята, 1);
  for (const з of [{ сура: 0 }, { сура: 115 }, { сура: 1, сАята: 8 }, { сура: 1, сАята: 0 }, { сура: 2, сАята: 5, поАят: 4 }, { сура: 2, поАят: 287 }, { сура: 2, сАята: 1.5 }])
    assert.equal(нормализоватьОчередь(з), null, JSON.stringify(з));
});
function пройти(о, бисмилла, предел = 50) {
  const путь = [];
  let ш = первыйШаг(о, бисмилла);
  while (ш && путь.length < предел) {
    путь.push(ш.вид === 'бисмилла' ? 'б' : `${ш.аят}.${ш.повтор}`);
    ш = шагПослеКонца(о, ш);
  }
  return путь.join(' ');
}
await тест('порядок: бисмилла → аяты → конец суры; не у сур 1 и 9 и не с середины', () => {
  assert.equal(пройти(нормализоватьОчередь({ сура: 114 }), true), 'б 1.1 2.1 3.1 4.1 5.1 6.1');
  assert.equal(пройти(нормализоватьОчередь({ сура: 114 }), false), '1.1 2.1 3.1 4.1 5.1 6.1', 'у источника бисмилла не отдельно');
  assert.equal(пройти(нормализоватьОчередь({ сура: 1 }), true), '1.1 2.1 3.1 4.1 5.1 6.1 7.1', 'у суры 1 бисмилла — аят 1:1');
  assert.equal(пройти(нормализоватьОчередь({ сура: 9, поАят: 3 }), true), '1.1 2.1 3.1');
  assert.equal(пройти(нормализоватьОчередь({ сура: 114, сАята: 4 }), true), '4.1 5.1 6.1');
  assert.equal(пройти(нормализоватьОчередь({ сура: 114, бисмиллаПеред: false }), true), '1.1 2.1 3.1 4.1 5.1 6.1');
});
await тест('повтор аята ×3 и отрезок по кругу (для заучивания)', () => {
  assert.equal(пройти(нормализоватьОчередь({ сура: 112, сАята: 1, поАят: 2, повторАята: 3 }), false), '1.1 1.2 1.3 2.1 2.2 2.3');
  assert.equal(пройти(нормализоватьОчередь({ сура: 112, сАята: 2, поАят: 3, повторОтрезка: true }), false, 7), '2.1 3.1 2.1 3.1 2.1 3.1 2.1');
  assert.equal(пройти(нормализоватьОчередь({ сура: 112, сАята: 2, поАят: 2, повторОтрезка: true, повторАята: 2 }), false, 5), '2.1 2.2 2.1 2.2 2.1');
});
await тест('«следующий»/«предыдущий»; предзагрузка — ближайший ДРУГОЙ файл', () => {
  const о = нормализоватьОчередь({ сура: 2, сАята: 5, поАят: 7, повторАята: 3 });
  assert.deepEqual(шагВперёд(о, { вид: 'аят', аят: 5, повтор: 2 }), { вид: 'аят', аят: 6, повтор: 1 });
  assert.equal(шагВперёд(о, { вид: 'аят', аят: 7, повтор: 1 }), null, 'в конце отрезка без круга — дальше нет');
  assert.deepEqual(шагВперёд({ ...о, повторОтрезка: true }, { вид: 'аят', аят: 7, повтор: 1 }), { вид: 'аят', аят: 5, повтор: 1 });
  assert.deepEqual(шагНазад(о, { вид: 'аят', аят: 6, повтор: 3 }), { вид: 'аят', аят: 5, повтор: 1 });
  assert.deepEqual(шагНазад(о, { вид: 'аят', аят: 5, повтор: 3 }), { вид: 'аят', аят: 5, повтор: 1 }, 'на первом — этот же сначала');
  assert.deepEqual(следующийФайл(о, { вид: 'аят', аят: 5, повтор: 1 }), { вид: 'аят', аят: 6, повтор: 1 }, 'повторы того же файла пропущены');
  assert.equal(следующийФайл(о, { вид: 'аят', аят: 7, повтор: 1 }), null);
  assert.equal(следующийФайл({ ...о, поАят: 5, повторОтрезка: true }, { вид: 'аят', аят: 5, повтор: 1 }), null, 'отрезок из одного аята');
});
await тест('следующиеФайлы: до N разных файлов вперёд, без повторов и без круга за текущий', () => {
  const о = нормализоватьОчередь({ сура: 2, сАята: 5, поАят: 8, повторАята: 3 });
  const аяты = (м) => м.map((ш) => (ш.вид === 'аят' ? ш.аят : 'б')).join(' ');
  assert.equal(аяты(следующиеФайлы(о, { вид: 'аят', аят: 5, повтор: 2 }, 2)), '6 7');
  assert.equal(аяты(следующиеФайлы(о, { вид: 'аят', аят: 7, повтор: 1 }, 2)), '8', 'конец отрезка');
  assert.equal(аяты(следующиеФайлы({ ...о, повторОтрезка: true }, { вид: 'аят', аят: 8, повтор: 1 }, 2)), '5 6', 'по кругу — с начала');
  assert.equal(аяты(следующиеФайлы({ ...о, сАята: 7, поАят: 8, повторОтрезка: true }, { вид: 'аят', аят: 7, повтор: 1 }, 2)), '8', 'круг из двух — текущий не качаем');
  assert.equal(аяты(следующиеФайлы(нормализоватьОчередь({ сура: 2 }), { вид: 'бисмилла' }, 2)), '1 2');
  assert.equal(КОРОТКИЙ_АЯТ_С, 5);
  assert.equal(МАКС_ФАЙЛОВ_В_ПАМЯТИ, 3);
});
await тест('свой кэш CDN (30.11.2026): адрес через /aiustaz-audio/cdn/…, запасной — прямой адрес CDN', () => {
  const cdn = { хост: 'cdn.islamic.network', издание: 'ar.alafasy', битрейт: 128 };
  const и = { id: 'alafasy-cdn', база: '', шаблон: '', бисмилла: null, cdn, прокси: '/aiustaz-audio/cdn' };
  assert.equal(адресАята(и, 2, 255), '/aiustaz-audio/cdn/quran/audio/128/ar.alafasy/262.mp3');
  assert.equal(прямойАдресCdn(и, '/aiustaz-audio/cdn/quran/audio/128/ar.alafasy/262.mp3'), 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/262.mp3');
  assert.equal(прямойАдресCdn(и, 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/262.mp3'), null);
  assert.equal(прямойАдресCdn({ ...и, прокси: null }, '/aiustaz-audio/cdn/quran/audio/128/ar.alafasy/262.mp3'), null);
  assert.equal(адресАята({ ...и, зеркало: '/aiustaz-audio' }, 2, 255), '/aiustaz-audio/128/ar.alafasy/262.mp3', 'зеркало важнее кэша');
  assert.equal(прямойАдресCdn({ ...и, зеркало: '/aiustaz-audio' }, '/aiustaz-audio/128/ar.alafasy/262.mp3'), null, 'у зеркала запасного CDN нет');
  assert.equal(адресАята({ ...и, прокси: null }, 2, 255), 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/262.mp3');
});
await тест('адресАята: база + шаблон {sura3}{aya3}; бисмилла — свой файл', () => {
  assert.equal(адресАята({ база: '/aiustaz-audio/alafasy', шаблон: '{sura3}{aya3}.mp3' }, 2, 255), '/aiustaz-audio/alafasy/002255.mp3');
  assert.equal(адресАята({ база: '/a', шаблон: 's{sura3}a{aya3}.m4a' }, 114, 6), '/a/s114a006.m4a');
  const и = { база: '/a', шаблон: '{sura3}{aya3}.mp3', бисмилла: 'bismillah.mp3' };
  assert.equal(адресШага(и, нормализоватьОчередь({ сура: 2 }), { вид: 'бисмилла' }), '/a/bismillah.mp3');
});

// ───────────────────────── Тексты ─────────────────────────
console.log('Тексты (src/audio/texts.ts)');
await тест('ru и kk — одинаковые ключи, непустые; причина без разрешения — «Аудио появится после разрешения кари»', () => {
  assert.deepEqual(Object.keys(ТЕКСТЫ_ПЛЕЕРА.kk).sort(), Object.keys(ТЕКСТЫ_ПЛЕЕРА.ru).sort());
  for (const я of ['ru', 'kk']) for (const [к, в] of Object.entries(ТЕКСТЫ_ПЛЕЕРА[я])) assert.ok(в.trim(), `${я}.${к}`);
  assert.equal(ТЕКСТЫ_ПЛЕЕРА.ru['причина.нет-разрешения'], 'Аудио появится после разрешения кари');
  for (const я of ['ru', 'kk']) for (const в of Object.values(ТЕКСТЫ_ПЛЕЕРА[я])) assert.ok(!ЕСТЬ_АРАБСКИЙ.test(в));
});
await тест('подпись Media Session: сура и аят, транслит или номер, повтор; арабских букв нет никогда (правило 9)', () => {
  const б = { сура: 2, аят: 255, транслит: 'аль-Бакара', бисмилла: false, повтор: 1, из: 1 };
  assert.equal(названиеДляСессии({ ...б, язык: 'ru' }), 'Сура аль-Бакара · аят 255');
  assert.equal(названиеДляСессии({ ...б, язык: 'ru', транслит: null }), 'Сура 2 · аят 255');
  assert.equal(названиеДляСессии({ ...б, язык: 'ru', повтор: 2, из: 3 }), 'Сура аль-Бакара · аят 255 (повтор 2 из 3)');
  assert.equal(названиеДляСессии({ ...б, язык: 'kk', транслит: null }), '2-сүре · 255-аят');
  assert.equal(названиеДляСессии({ ...б, язык: 'ru', бисмилла: true, аят: 1 }), 'Сура аль-Бакара · бисмилла');
  assert.equal(названиеДляСессии({ ...б, язык: 'ru', транслит: 'البقرة' }), 'Сура 2 · аят 255', 'арабское имя не берём');
  for (let с = 1; с <= 114; с++) assert.ok(!ЕСТЬ_АРАБСКИЙ.test(названиеДляСессии({ ...б, сура: с, аят: 1, язык: 'kk', транслит: null })));
});

// ───────────────────────── Ядро с подделками ─────────────────────────
console.log('Ядро плеера (поддельный <audio> и Media Session)');

class ПоддельныйЗвук {
  constructor() {
    Object.assign(this, { src: '', currentTime: 0, duration: NaN, paused: true, ended: false, playbackRate: 1, preload: '', error: null, readyState: 0 });
    this.слушатели = new Map();
    this.журнал = [];
    this.отказ = null; // имя ошибки следующего play()
  }
  addEventListener(т, ф) {
    if (!this.слушатели.has(т)) this.слушатели.set(т, []);
    this.слушатели.get(т).push(ф);
  }
  событие(т) {
    for (const ф of this.слушатели.get(т) ?? []) ф();
  }
  play() {
    this.журнал.push('play ' + this.src);
    if (this.отказ) {
      const имя = this.отказ;
      this.отказ = null;
      return Promise.reject(Object.assign(new Error(имя), { name: имя }));
    }
    this.paused = false;
    this.ended = false;
    return Promise.resolve();
  }
  pause() {
    this.журнал.push('pause');
    this.paused = true;
  }
  load() {
    this.журнал.push('load');
  }
  removeAttribute(и) {
    if (и === 'src') this.src = '';
  }
  /** Браузер: метаданные пришли и звук пошёл. */
  пошло(длительность = 4.2) {
    this.duration = длительность;
    this.readyState = 1;
    this.событие('loadedmetadata');
    this.событие('playing');
  }
  /** Браузер: файл доигран — pause (ended уже true), потом ended. */
  доиграно() {
    this.currentTime = this.duration;
    this.paused = true;
    this.ended = true;
    this.событие('pause');
    this.событие('ended');
  }
}

class ПоддельнаяСессия {
  constructor({ безДействий = [] } = {}) {
    this.metadata = null;
    this.playbackState = 'none';
    this.обработчики = new Map();
    this.позиции = [];
    this.безДействий = new Set(безДействий);
  }
  setActionHandler(д, ф) {
    if (this.безДействий.has(д)) throw new TypeError(`The provided value '${д}' is not a valid enum value`);
    this.обработчики.set(д, ф);
  }
  setPositionState(с) {
    if (с.position > с.duration) throw new TypeError('position > duration');
    this.позиции.push(с);
  }
}

function создать({ источник = { id: 'test-qari', база: '/aiustaz-audio/test', шаблон: '{sura3}{aya3}.mp3', бисмилла: 'bismillah.mp3', кари: { ru: 'Кари (тест)' } }, сессия = new ПоддельнаяСессия(), хранилище = new Map(), вСети = true, элемент = true, Звук = ПоддельныйЗвук } = {}) {
  const звук = элемент ? new Звук() : null;
  const загрузки = [];
  const освобождено = [];
  const хр = хранилище instanceof Map ? { прочитать: (к) => хранилище.get(к) ?? null, записать: (к, з) => хранилище.set(к, з) } : хранилище;
  const п = создатьПлеер({
    источник: () => источник,
    создатьЭлемент: () => звук,
    сессия: () => сессия,
    метаданные: (д) => ({ ...д }),
    подписи: (сура, ш, из) => ({
      название: названиеДляСессии({ язык: 'ru', сура, аят: ш.вид === 'аят' ? ш.аят : 1, транслит: сура === 2 ? 'аль-Бакара' : null, бисмилла: ш.вид === 'бисмилла', повтор: ш.вид === 'аят' ? ш.повтор : 1, из }),
      исполнитель: источник?.кари?.ru ?? '',
      альбом: 'AI Ustaz',
    }),
    хранилище: хр,
    предзагрузить: (адрес) =>
      new Promise((готово) => {
        загрузки.push({ адрес, готово });
      }),
    освободить: (url) => освобождено.push(url),
    вСети: () => вСети,
  });
  return { п, звук, сессия, хранилище, загрузки, освобождено };
}

// Таймеры в фоне душат: ядро не должно их заводить. На время тестов ядра setTimeout/setInterval — ловушка.
const настоящие = { setTimeout: globalThis.setTimeout, setInterval: globalThis.setInterval };
let таймеров = 0;
globalThis.setTimeout = (...а) => {
  таймеров += 1;
  return настоящие.setTimeout(...а);
};
globalThis.setInterval = (...а) => {
  таймеров += 1;
  return настоящие.setInterval(...а);
};

await тест('нет источника → «нет-источника»; нет <audio> → «не-поддерживается»; ничего не играет', () => {
  const а = создать({ источник: null });
  assert.equal(а.п.играть({ сура: 1 }), false);
  assert.equal(а.п.снимок().состояние, 'ошибка');
  assert.equal(а.п.снимок().ошибка, 'нет-источника');
  assert.equal(а.п.снимок().текущий, null);
  assert.deepEqual(а.звук.журнал, []);
  а.п.стоп();
  assert.equal(а.п.снимок().состояние, 'стоп');
  const б = создать({ элемент: false });
  assert.equal(б.п.играть({ сура: 1 }), false);
  assert.equal(б.п.снимок().ошибка, 'не-поддерживается');
});

await тест('играть: бисмилла → аят 1 по `ended` (blob предзагрузки), play() синхронно из нажатия, Media Session', async () => {
  const { п, звук, сессия, загрузки } = создать();
  const снимки = [];
  п.подписаться(() => снимки.push(п.снимок()));
  assert.equal(п.играть({ сура: 2, поАят: 3 }), true);
  assert.equal(звук.src, '/aiustaz-audio/test/bismillah.mp3');
  assert.deepEqual(звук.журнал, ['play /aiustaz-audio/test/bismillah.mp3'], 'play() — в том же вызове (жест)');
  assert.equal(звук.preload, 'auto');
  assert.equal(п.снимок().состояние, 'загрузка');
  assert.deepEqual(п.снимок().текущий, { сура: 2, аят: 1, повтор: 1, из: 1, бисмилла: true });
  assert.deepEqual([...сессия.обработчики.keys()].sort(), ['nexttrack', 'pause', 'play', 'previoustrack', 'seekto', 'stop']);
  assert.deepEqual(сессия.metadata, { title: 'Сура аль-Бакара · бисмилла', artist: 'Кари (тест)', album: 'AI Ustaz' });
  assert.equal(сессия.playbackState, 'playing');
  звук.пошло(3);
  assert.equal(п.снимок().состояние, 'играет');
  assert.deepEqual(сессия.позиции.at(-1), { duration: 3, playbackRate: 1, position: 0 });
  assert.deepEqual(загрузки.map((з) => з.адрес), ['/aiustaz-audio/test/002001.mp3'], 'предзагрузка следующего файла');
  загрузки[0].готово('blob:аят-1');
  await тик();
  звук.доиграно();
  assert.equal(п.снимок().состояние, 'загрузка', 'pause перед ended — не пауза');
  assert.equal(звук.src, 'blob:аят-1', 'следующий аят — из предзагрузки, без ожидания сети');
  assert.equal(звук.журнал.at(-1), 'play blob:аят-1');
  assert.deepEqual(п.снимок().текущий, { сура: 2, аят: 1, повтор: 1, из: 1, бисмилла: false });
  assert.equal(сессия.metadata.title, 'Сура аль-Бакара · аят 1');
  assert.ok(снимки.length >= 3);
  assert.ok(!снимки.some((с) => с.состояние === 'пауза'));
});

await тест('предзагрузка не успела → прямой адрес; ответ 404 (null) → прямой адрес; держим не больше двух blob', async () => {
  const { п, звук, загрузки, освобождено } = создать();
  п.играть({ сура: 2, сАята: 10, поАят: 13 });
  звук.пошло();
  звук.доиграно(); // предзагрузка 2:11 ещё в пути
  assert.equal(звук.src, '/aiustaz-audio/test/002011.mp3');
  загрузки[0].готово('blob:поздно-11'); // пришла поздно, но файл тот же — пригодится? нет: уже играет прямой адрес
  await тик();
  звук.пошло();
  assert.equal(загрузки.at(-1).адрес, '/aiustaz-audio/test/002012.mp3');
  загрузки.at(-1).готово(null); // 404 / не audio/*
  await тик();
  звук.доиграно();
  assert.equal(звук.src, '/aiustaz-audio/test/002012.mp3');
  assert.ok(освобождено.includes('blob:поздно-11'), 'ненужный blob освобождён');
  звук.пошло();
  загрузки.at(-1).готово('blob:13');
  await тик();
  звук.доиграно();
  assert.equal(звук.src, 'blob:13');
  звук.пошло();
  звук.доиграно(); // конец отрезка
  assert.equal(п.снимок().состояние, 'стоп');
  assert.ok(освобождено.includes('blob:13'), 'после остановки blob освобождён');
});

await тест('«Кари читает отсюда» (сМс): первый аят с места слова; Safari — ещё раз по метаданным; бисмилла и следующий аят — сначала', () => {
  const { п, звук } = создать();
  assert.equal(п.играть({ сура: 2, сАята: 255, сМс: 4300 }), true);
  assert.equal(звук.src, '/aiustaz-audio/test/002255.mp3');
  assert.equal(звук.currentTime, 4.3, 'позиция до загрузки');
  // Safari: позиция до загрузки потерялась — ставится на loadedmetadata
  звук.currentTime = 0;
  звук.пошло(20);
  assert.equal(звук.currentTime, 4.3);
  звук.доиграно();
  assert.equal(звук.src, '/aiustaz-audio/test/002256.mp3');
  звук.currentTime = 0; // браузер: новый src — с нуля
  звук.readyState = 0;
  звук.пошло(20);
  assert.equal(звук.currentTime, 0, 'следующий аят — сначала (метаданные не перематывают)');
  // Первый шаг — бисмилла: сМс не применяется
  const б = создать();
  б.п.играть({ сура: 3, сАята: 1, сМс: 2000 });
  assert.equal(б.звук.src, '/aiustaz-audio/test/bismillah.mp3');
  assert.equal(б.звук.currentTime, 0);
  // Мусор — сначала
  const м = создать();
  м.п.играть({ сура: 1, сАята: 2, сМс: Number.NaN });
  assert.equal(м.звук.currentTime, 0);
});

await тест('повтор аята ×3: тот же файл сначала без смены src; подпись «повтор 2 из 3»; конец суры → стоп', async () => {
  const { п, звук, сессия, хранилище } = создать();
  п.играть({ сура: 114, сАята: 5, повторАята: 3 });
  const src = звук.src;
  assert.equal(src, '/aiustaz-audio/test/114005.mp3');
  звук.пошло();
  звук.доиграно();
  assert.equal(звук.src, src);
  assert.equal(звук.currentTime, 0);
  assert.deepEqual(п.снимок().текущий, { сура: 114, аят: 5, повтор: 2, из: 3, бисмилла: false });
  assert.equal(сессия.metadata.title, 'Сура 114 · аят 5 (повтор 2 из 3)');
  звук.пошло();
  звук.доиграно();
  звук.пошло();
  звук.доиграно();
  assert.equal(звук.src, '/aiustaz-audio/test/114006.mp3');
  for (let i = 0; i < 3; i++) {
    звук.пошло();
    звук.доиграно();
  }
  const с = п.снимок();
  assert.equal(с.состояние, 'стоп', 'после последнего аята суры — остановка, следующая сура не начинается');
  assert.equal(с.текущий, null);
  assert.equal(сессия.metadata, null);
  assert.equal(сессия.playbackState, 'none');
  assert.equal(звук.src, '');
  assert.deepEqual(п.последнийАят(), { сура: 114, аят: 6 });
  assert.deepEqual(
    JSON.parse(хранилище.get(КЛЮЧ_ХРАНИЛИЩА)),
    { версия: 1, сура: 114, аят: 6, повторАята: 1 },
    'разовый ×3 из запроса не становится выбором по умолчанию',
  );
});

await тест('разовый повтор (×5 у аята, ×1 «Сравнить с кари») не меняет выбор по умолчанию и хранилище', () => {
  const { п, звук, хранилище } = создать();
  п.установитьПовтор(3);
  const сохранено = хранилище.get(КЛЮЧ_ХРАНИЛИЩА);
  п.играть({ сура: 2, сАята: 255, поАят: 255, повторАята: 5 });
  звук.пошло();
  assert.equal(п.снимок().повторАята, 5, 'чип показывает повтор очереди');
  assert.equal(п.снимок().повторПоУмолчанию, 3);
  п.стоп();
  assert.equal(п.снимок().повторАята, 3);
  п.играть({ сура: 2 });
  assert.equal(п.снимок().очередь.повторАята, 3, '«Слушать суру» — по выбору человека, не ×5');
  п.играть({ сура: 2, сАята: 7, поАят: 7, повторАята: 1 });
  assert.equal(п.снимок().повторПоУмолчанию, 3, '«Сравнить с кари» не сбрасывает ×3');
  assert.equal(JSON.parse(хранилище.get(КЛЮЧ_ХРАНИЛИЩА)).повторАята, JSON.parse(сохранено).повторАята);
});

await тест('пауза ОС (звонок, наушники) → «пауза»; Media Session play/pause/next/prev/seekto/stop', () => {
  const { п, звук, сессия } = создать();
  п.играть({ сура: 2, сАята: 254, поАят: 256 });
  звук.пошло(10);
  звук.paused = true;
  звук.событие('pause');
  assert.equal(п.снимок().состояние, 'пауза');
  assert.equal(сессия.playbackState, 'paused');
  сессия.обработчики.get('play')({ action: 'play' });
  assert.equal(звук.журнал.at(-1), 'play /aiustaz-audio/test/002254.mp3');
  звук.пошло(10);
  assert.equal(п.снимок().состояние, 'играет');
  сессия.обработчики.get('pause')({ action: 'pause' });
  assert.equal(п.снимок().состояние, 'пауза');
  assert.equal(звук.журнал.at(-1), 'pause');
  сессия.обработчики.get('nexttrack')({ action: 'nexttrack' });
  assert.equal(п.снимок().текущий.аят, 255);
  assert.equal(п.снимок().состояние, 'пауза', 'на паузе «следующий» не включает звук');
  сессия.обработчики.get('play')({});
  звук.пошло(12);
  сессия.обработчики.get('previoustrack')({});
  assert.equal(п.снимок().текущий.аят, 254);
  assert.equal(звук.журнал.at(-1), 'play /aiustaz-audio/test/002254.mp3');
  звук.пошло(12);
  сессия.обработчики.get('seekto')({ seekTime: 5 });
  assert.equal(звук.currentTime, 5);
  assert.deepEqual(сессия.позиции.at(-1), { duration: 12, playbackRate: 1, position: 5 });
  сессия.обработчики.get('seekto')({ seekTime: 99 });
  assert.equal(звук.currentTime, 12, 'перемотка не дальше конца');
  сессия.обработчики.get('stop')({});
  assert.equal(п.снимок().состояние, 'стоп');
  for (const д of ['play', 'pause', 'stop', 'previoustrack', 'nexttrack', 'seekto']) {
    assert.equal(сессия.обработчики.get(д), null, `после «стоп» обработчик ${д} снят`);
  }
  assert.equal(сессия.metadata, null);
  assert.equal(сессия.playbackState, 'none');
  п.играть({ сура: 2, сАята: 254 });
  assert.equal(typeof сессия.обработчики.get('play'), 'function', 'новое играть() ставит обработчики заново');
});

await тест('NotAllowedError (браузер не дал играть без жеста) → «пауза», не ошибка; AbortError старого файла не трогает новый', async () => {
  const { п, звук } = создать();
  звук.отказ = 'NotAllowedError';
  п.играть({ сура: 1 });
  await тик();
  assert.equal(п.снимок().состояние, 'пауза');
  assert.equal(п.снимок().ошибка, undefined);
  п.продолжить();
  звук.пошло();
  assert.equal(п.снимок().состояние, 'играет');
  звук.отказ = 'AbortError';
  п.следующий();
  await тик();
  assert.equal(п.снимок().состояние, 'загрузка');
  звук.пошло();
  assert.equal(п.снимок().состояние, 'играет');
});

await тест('ошибки: код 4 в сети — «нет-файла», офлайн — «нет-связи», код 2 — «нет-связи», 3 — «не-поддерживается»; «Повторить» — тот же аят заново', () => {
  assert.equal(ошибкаПоКоду(4, true), 'нет-файла');
  assert.equal(ошибкаПоКоду(4, false), 'нет-связи');
  assert.equal(ошибкаПоКоду(2, true), 'нет-связи');
  assert.equal(ошибкаПоКоду(3, true), 'не-поддерживается');
  assert.equal(ошибкаПоКоду(1, true), null);
  const { п, звук } = создать({ вСети: false });
  п.играть({ сура: 2, сАята: 7, поАят: 8 });
  звук.error = { code: 4 };
  звук.событие('error');
  assert.equal(п.снимок().состояние, 'ошибка');
  assert.equal(п.снимок().ошибка, 'нет-связи');
  assert.deepEqual(п.снимок().текущий.аят, 7, 'аят на месте — можно повторить');
  звук.error = null;
  п.продолжить();
  assert.equal(звук.журнал.at(-1), 'play /aiustaz-audio/test/002007.mp3');
  assert.equal(п.снимок().состояние, 'загрузка');
  звук.пошло();
  assert.equal(п.снимок().состояние, 'играет');
  // Устаревшая ошибка: событие старого файла пришло после «Следующего» (у элемента ошибки уже нет).
  п.следующий();
  звук.error = null;
  звук.событие('error');
  assert.equal(п.снимок().состояние, 'загрузка', 'устаревшее событие error не трогает новый файл');
  звук.пошло();
  assert.equal(п.снимок().состояние, 'играет');
});

await тест('кАяту вне отрезка расширяет отрезок; «следующий» в конце без круга — нет; с кругом — к началу', () => {
  const { п, звук } = создать();
  п.играть({ сура: 2, сАята: 10, поАят: 12 });
  звук.пошло();
  assert.equal(п.кАяту(5), true);
  assert.equal(п.снимок().очередь.сАята, 5);
  assert.equal(звук.src, '/aiustaz-audio/test/002005.mp3');
  assert.equal(п.кАяту(287), false);
  assert.equal(п.кАяту(12), true);
  звук.пошло();
  assert.equal(п.снимок().можноВперёд, false);
  assert.equal(п.следующий(), false);
  п.установитьПовторОтрезка(true);
  assert.equal(п.снимок().можноВперёд, true);
  assert.equal(п.следующий(), true);
  assert.equal(п.снимок().текущий.аят, 5);
  assert.equal(п.предыдущий(), true);
  assert.equal(п.снимок().текущий.аят, 5, 'на первом аяте — сначала');
  п.стоп();
  assert.equal(п.кАяту(3), false, 'без очереди — нечего');
});

await тест('повтор ×1/×3/×5 запоминается на устройстве (новый плеер читает его и последний аят)', () => {
  assert.deepEqual([...ПОВТОРЫ_АЯТА], [1, 3, 5]);
  const хранилище = new Map();
  const а = создать({ хранилище });
  а.п.играть({ сура: 36, сАята: 9 });
  а.звук.пошло();
  а.п.установитьПовтор(5);
  assert.equal(а.п.снимок().текущий.из, 5);
  assert.equal(а.п.снимок().повторАята, 5);
  const б = создать({ хранилище });
  assert.equal(б.п.снимок().повторАята, 5);
  assert.deepEqual(б.п.последнийАят(), { сура: 36, аят: 9 });
  б.п.играть({ сура: 1 });
  assert.equal(б.п.снимок().очередь.повторАята, 5, 'повтор берётся из выбора человека');
  хранилище.set(КЛЮЧ_ХРАНИЛИЩА, '{испорчено');
  assert.equal(создать({ хранилище }).п.последнийАят(), null);
  хранилище.set(КЛЮЧ_ХРАНИЛИЩА, JSON.stringify({ версия: 1, сура: 1, аят: 99, повторАята: 'x' }));
  assert.equal(создать({ хранилище }).п.последнийАят(), null);
});

/** Как Safari: новый src возвращает playbackRate к 1 (а не к defaultPlaybackRate) — скорость надо ставить после смены src. */
class ЗвукСоСбросом extends ПоддельныйЗвук {
  get src() {
    return this._src ?? '';
  }
  set src(з) {
    this._src = з;
    this.playbackRate = 1;
  }
}

await тест('скорость (владелец 01.12.2026): 1 → 1,25 → 1,5 → 2 → 1; после смены src и метаданных; preservesPitch; Media Session', () => {
  assert.deepEqual([...СКОРОСТИ], [1, 1.25, 1.5, 2]);
  assert.deepEqual([1, 1.25, 1.5, 2].map(следующаяСкорость), [1.25, 1.5, 2, 1]);
  assert.deepEqual([3, NaN, '1.5', null, 0.5].map(скоростьИз), [1, 1, 1, 1, 1], 'чужое значение — 1');
  assert.equal(следующаяСкорость(7), 1.25, 'неизвестная скорость считается 1');
  const хранилище = new Map();
  const { п, звук, сессия } = создать({ хранилище, Звук: ЗвукСоСбросом });
  assert.equal(п.снимок().скорость, 1);
  п.установитьСкорость(1.25); // до первого «Слушать» — элемента ещё нет
  assert.equal(п.снимок().скорость, 1.25);
  п.играть({ сура: 2, сАята: 1, поАят: 3, бисмиллаПеред: false, повторАята: 2 });
  assert.equal(звук.src, '/aiustaz-audio/test/002001.mp3');
  assert.equal(звук.playbackRate, 1.25, 'первый файл — уже с выбранной скоростью (после смены src)');
  assert.equal(звук.preservesPitch, true, 'голос кари той же высоты');
  assert.equal(звук.webkitPreservesPitch, true);
  звук.пошло(3);
  assert.equal(сессия.позиции.at(-1).playbackRate, 1.25);
  п.установитьСкорость(1.5);
  assert.equal(звук.playbackRate, 1.5, 'текущий аят — сразу');
  assert.equal(звук.defaultPlaybackRate, 1.5);
  assert.equal(п.снимок().скорость, 1.5);
  assert.deepEqual(сессия.позиции.at(-1), { duration: 3, playbackRate: 1.5, position: 0 });
  звук.доиграно(); // повтор того же файла
  assert.equal(звук.playbackRate, 1.5);
  звук.пошло(3);
  звук.доиграно(); // следующий аят — новый src (сброс к 1)
  assert.equal(звук.src, '/aiustaz-audio/test/002002.mp3');
  assert.equal(звук.playbackRate, 1.5, 'следующий файл — с той же скоростью');
  звук.playbackRate = 1; // Safari: сброс при загрузке метаданных
  звук.пошло(4);
  assert.equal(звук.playbackRate, 1.5, 'loadedmetadata — скорость возвращена');
  assert.equal(сессия.позиции.at(-1).playbackRate, 1.5);
  assert.equal(п.кАяту(3), true);
  assert.equal(звук.playbackRate, 1.5, '«Следующий»/кАяту — тоже');
  п.установитьСкорость(3);
  assert.equal(п.снимок().скорость, 1, 'недопустимая — 1');
  assert.equal(звук.playbackRate, 1);
});

await тест('скорость помнится на устройстве; 1 — старый формат без поля; старая запись читается как 1', () => {
  const хранилище = new Map();
  const а = создать({ хранилище });
  а.п.играть({ сура: 36, сАята: 9 });
  а.п.установитьСкорость(2);
  assert.equal(JSON.parse(хранилище.get(КЛЮЧ_ХРАНИЛИЩА)).скорость, 2);
  const б = создать({ хранилище, Звук: ЗвукСоСбросом });
  assert.equal(б.п.снимок().скорость, 2, 'после перезагрузки — та же скорость');
  б.п.играть({ сура: 1 });
  assert.equal(б.звук.playbackRate, 2);
  б.п.установитьСкорость(1);
  assert.deepEqual(Object.keys(JSON.parse(хранилище.get(КЛЮЧ_ХРАНИЛИЩА))).sort(), ['аят', 'версия', 'повторАята', 'сура'], 'скорость 1 — формат как раньше');
  хранилище.set(КЛЮЧ_ХРАНИЛИЩА, JSON.stringify({ версия: 1, сура: 1, аят: 2, повторАята: 3 }));
  const в = создать({ хранилище });
  assert.equal(в.п.снимок().скорость, 1);
  assert.equal(в.п.снимок().повторАята, 3);
  assert.deepEqual(в.п.последнийАят(), { сура: 1, аят: 2 });
  хранилище.set(КЛЮЧ_ХРАНИЛИЩА, JSON.stringify({ версия: 1, сура: 1, аят: 2, повторАята: 1, скорость: 16 }));
  assert.equal(создать({ хранилище }).п.снимок().скорость, 1, 'испорченная скорость — 1');
  assert.deepEqual(
    [1, 1.25, 1.5, 2].map((x) => форматСкорости(x, 'ru')),
    ['1×', '1,25×', '1,5×', '2×'],
  );
  assert.equal(форматСкорости(1.25, 'en'), '1.25×');
  assert.equal(форматСкорости(1.5, 'kk'), '1,5×');
  for (const я of Object.keys(ТЕКСТЫ_ПЛЕЕРА)) assert.match(ТЕКСТЫ_ПЛЕЕРА[я]['скорость'], /\{x\}/, я);
});

await тест('хранилище бросает исключения (приватный режим) — плеер работает, просто не помнит', () => {
  const плохое = { прочитать() { throw new Error('SecurityError'); }, записать() { throw new Error('QuotaExceededError'); } };
  const { п, звук } = создать({ хранилище: плохое });
  assert.equal(п.играть({ сура: 1 }), true);
  звук.пошло();
  звук.доиграно();
  assert.equal(п.снимок().текущий.аят, 2);
  assert.deepEqual(п.последнийАят(), { сура: 1, аят: 2 }, 'в памяти страницы помним');
});

await тест('Media Session: нет вовсе — играет; часть действий неизвестна браузеру — остальные заданы; неверная позиция не роняет', () => {
  const а = создать({ сессия: null });
  assert.equal(а.п.играть({ сура: 1 }), true);
  а.звук.пошло();
  assert.equal(а.п.снимок().состояние, 'играет');
  const сессия = new ПоддельнаяСессия({ безДействий: ['stop', 'seekto'] });
  const б = создать({ сессия });
  б.п.играть({ сура: 1 });
  assert.deepEqual([...сессия.обработчики.keys()].sort(), ['nexttrack', 'pause', 'play', 'previoustrack']);
  б.звук.duration = NaN;
  б.звук.событие('durationchange');
  assert.equal(сессия.позиции.length, 0, 'без длительности позиция не задаётся');
  б.звук.duration = 2;
  б.звук.currentTime = 3;
  б.звук.событие('seeked');
  assert.deepEqual(сессия.позиции.at(-1), { duration: 2, playbackRate: 1, position: 2 }, 'позиция прижата к длительности');
});

await тест('снимок стабилен между изменениями (useSyncExternalStore); отписка работает', () => {
  const { п, звук } = создать();
  const с1 = п.снимок();
  assert.equal(п.снимок(), с1);
  let вызовов = 0;
  const отписаться = п.подписаться(() => (вызовов += 1));
  п.играть({ сура: 1 });
  assert.ok(вызовов > 0);
  assert.notEqual(п.снимок(), с1);
  const с2 = п.снимок();
  assert.equal(п.снимок(), с2);
  отписаться();
  const было = вызовов;
  звук.пошло();
  assert.equal(вызовов, было);
});

// ── Переход между аятами (владелец 30.11.2026: «Нужно уменьшить время перехода с одного аята на другой… Секунда хватит») ──
const ИСТ_CDN = {
  id: 'alafasy-cdn', база: '', шаблон: '', бисмилла: null, кари: { ru: 'Кари (тест)' },
  cdn: { хост: 'cdn.islamic.network', издание: 'ar.alafasy', битрейт: 128 }, прокси: '/aiustaz-audio/cdn',
};
const К = (н) => '/aiustaz-audio/cdn/quran/audio/128/ar.alafasy/' + н + '.mp3';
const ПРЯМО = (н) => 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/' + н + '.mp3';

await тест('предзагрузка стартует на `playing` (не при play() — первый файл получает всю сеть); длинный аят — один следующий', async () => {
  const { п, звук, загрузки } = создать();
  п.играть({ сура: 2, сАята: 10 });
  assert.equal(загрузки.length, 0, 'до `playing` ничего не качаем');
  звук.пошло(12);
  assert.deepEqual(загрузки.map((з) => з.адрес), ['/aiustaz-audio/test/002011.mp3'], 'заиграл — сразу следующий');
  загрузки[0].готово('blob:11');
  await тик();
  assert.equal(загрузки.length, 1, 'аят 12 с — второй следующий не нужен');
  звук.событие('playing'); // после «Продолжить» — не качаем заново
  assert.equal(загрузки.length, 1);
});

await тест('короткий аят (< 5 с) — два следующих, по одному; durationchange позже — докачивает второй', async () => {
  const { п, звук, загрузки } = создать();
  п.играть({ сура: 2, сАята: 10 });
  звук.пошло(3);
  assert.deepEqual(загрузки.map((з) => з.адрес), ['/aiustaz-audio/test/002011.mp3'], 'второй ждёт, пока скачается первый');
  загрузки[0].готово('blob:11');
  await тик();
  assert.deepEqual(загрузки.map((з) => з.адрес), ['/aiustaz-audio/test/002011.mp3', '/aiustaz-audio/test/002012.mp3']);
  const б = создать();
  б.п.играть({ сура: 2, сАята: 20 });
  б.звук.duration = Infinity; // поток: длительность ещё неизвестна
  б.звук.событие('playing');
  б.загрузки[0].готово('blob:21');
  await тик();
  assert.equal(б.загрузки.length, 1);
  б.звук.duration = 2.5;
  б.звук.событие('durationchange');
  assert.deepEqual(б.загрузки.map((з) => з.адрес), ['/aiustaz-audio/test/002021.mp3', '/aiustaz-audio/test/002022.mp3'], 'стала известна — 2,5 с');
});

await тест('короткие аяты подряд: переход — из blob без сети, blob в памяти не больше трёх; переход к другому аяту освобождает', async () => {
  const { п, звук, загрузки, освобождено } = создать();
  const выдано = new Set();
  let макс = 0;
  const живых = () => [...выдано].filter((u) => !освобождено.includes(u)).length;
  п.играть({ сура: 2, сАята: 1, поАят: 30, бисмиллаПеред: false });
  for (let аят = 1; аят < 30; аят += 1) {
    звук.пошло(2);
    for (let i = 0; i < 4; i += 1) {
      for (const з of загрузки) if (!з.выдан) {
        з.выдан = true;
        const u = 'blob:' + з.адрес;
        выдано.add(u);
        з.готово(u);
      }
      await тик();
    }
    макс = Math.max(макс, живых());
    звук.доиграно();
    if (аят > 1) assert.equal(звук.src, 'blob:/aiustaz-audio/test/002' + String(аят + 1).padStart(3, '0') + '.mp3', `аят ${аят + 1} — из blob`);
  }
  assert.ok(макс <= МАКС_ФАЙЛОВ_В_ПАМЯТИ, `blob в памяти: ${макс} ≤ 3`);
  const до = освобождено.length;
  п.кАяту(200);
  assert.ok(освобождено.length > до, 'прыжок к другому аяту — заранее скачанные освобождены');
  п.стоп();
  assert.equal(живых(), 0, 'после «Стоп» — ни одного blob');
});

await тест('чтец CDN через свой кэш: адреса /aiustaz-audio/cdn/…, предзагрузка — тоже через кэш', async () => {
  const { п, звук, загрузки } = создать({ источник: ИСТ_CDN });
  п.играть({ сура: 2, сАята: 255 });
  assert.equal(звук.src, К(262));
  звук.пошло(8);
  assert.deepEqual(загрузки.map((з) => з.адрес), [К(263)]);
  загрузки[0].готово('blob:263');
  await тик();
  звук.доиграно();
  assert.equal(звук.src, 'blob:263', 'следующий аят чтеца CDN — из blob');
});

await тест('сбой своего кэша CDN (ошибка <audio>) → тот же аят прямо с CDN; дальше прямые; новое «Слушать» — снова через кэш', async () => {
  const { п, звук, загрузки } = создать({ источник: ИСТ_CDN });
  п.играть({ сура: 2, сАята: 255 });
  звук.error = { code: 4 }; // 502 прокси — «формат не поддерживается»
  звук.событие('error');
  assert.equal(звук.src, ПРЯМО(262), 'тот же аят — с прямого адреса');
  assert.equal(звук.журнал.at(-1), 'play ' + ПРЯМО(262));
  assert.equal(п.снимок().состояние, 'загрузка', 'ошибки человек не видит');
  звук.error = null;
  звук.пошло(8);
  assert.deepEqual(загрузки.map((з) => з.адрес), [ПРЯМО(263)], 'дальше — прямые адреса (их web.ts не качает)');
  загрузки[0].готово(null);
  await тик();
  звук.доиграно();
  assert.equal(звук.src, ПРЯМО(263));
  звук.error = { code: 4 };
  звук.событие('error');
  assert.equal(п.снимок().ошибка, 'нет-файла', 'прямой адрес тоже не ответил — ошибка, без петли');
  п.играть({ сура: 2, сАята: 1 });
  assert.equal(звук.src, К(1), 'новое «Слушать» — снова через свой кэш (бисмилла = 1:1)');
});

await тест('сбой кэша CDN: отказ play() (NotSupportedError) — тоже запасной путь; без сети — «нет связи», не запасной', async () => {
  const а = создать({ источник: ИСТ_CDN });
  а.звук.отказ = 'NotSupportedError';
  а.п.играть({ сура: 2, сАята: 255 });
  await тик();
  assert.equal(а.звук.src, ПРЯМО(262));
  assert.notEqual(а.п.снимок().состояние, 'ошибка');
  const б = создать({ источник: ИСТ_CDN, вСети: false });
  б.п.играть({ сура: 2, сАята: 255 });
  б.звук.error = { code: 2 };
  б.звук.событие('error');
  assert.equal(б.звук.src, К(262));
  assert.equal(б.п.снимок().ошибка, 'нет-связи');
  const в = создать(); // свой домен без кэша CDN (зеркало, своя база) — запасного пути нет
  в.п.играть({ сура: 2, сАята: 5 });
  в.звук.error = { code: 4 };
  в.звук.событие('error');
  assert.equal(в.п.снимок().ошибка, 'нет-файла');
});

await тест('ядро не заводит ни одного таймера (в фоне их душат — всё по событиям <audio>)', () => {
  assert.equal(таймеров, 0);
});
globalThis.setTimeout = настоящие.setTimeout;
globalThis.setInterval = настоящие.setInterval;

// ───────────────────────── Веб-зависимости ─────────────────────────
console.log('Веб-зависимости (src/audio/web.ts) в node');
await тест('без window: нет <audio>, нет Media Session; предзагрузка берёт только audio/*', async () => {
  const з = веб.зависимостиВеба();
  assert.equal(веб.естьЗвукВеба(), false);
  assert.equal(з.создатьЭлемент(), null);
  assert.equal(з.хранилище.прочитать('x'), null);
  const настоящийFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html' } });
    assert.equal(await веб.предзагрузитьФайл('/aiustaz-audio/x/001001.mp3'), null, 'index.html сайта вместо файла не играем');
    globalThis.fetch = async () => new Response('нет', { status: 404, headers: { 'content-type': 'audio/mpeg' } });
    assert.equal(await веб.предзагрузитьФайл('/a'), null);
    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    assert.equal(await веб.предзагрузитьФайл('/a'), null);
    let запрос;
    globalThis.fetch = async (u, о) => {
      запрос = { u, о };
      return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } });
    };
    const url = await веб.предзагрузитьФайл('/aiustaz-audio/x/001001.mp3');
    assert.match(url, /^blob:/);
    assert.deepEqual(запрос.о, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    з.освободить(url);
    запрос = undefined;
    assert.equal(await веб.предзагрузитьФайл('https://cdn.islamic.network/quran/audio/128/ar.husary/262.mp3'), null, 'CDN не предзагружаем');
    assert.equal(запрос, undefined, 'fetch на чужой адрес не вызывается (CSP connect-src self)');
  } finally {
    globalThis.fetch = настоящийFetch;
  }
});

// ───────────────────────── Произношение зикров: клип и поле «аудио» ─────────────────────────
console.log('Произношение зикров (audio/clips.ts, dhikr/audioField.ts; владелец 30.11.2026)');
const клипы = await import('../src/audio/clips.ts');
const поле = await import('../src/dhikr/audioField.ts');

function поддельныеТаймеры() {
  let сейчас = 1000;
  let н = 0;
  const ждут = new Map();
  return {
    поставить(ф, мс) {
      н += 1;
      ждут.set(н, { ф, когда: сейчас + мс, мс });
      return н;
    },
    снять(id) {
      ждут.delete(id);
    },
    сейчас: () => сейчас,
    ждут,
    /** Время идёт: сработать всё, что подошло. */
    вперёд(мс) {
      сейчас += мс;
      for (const [id, т] of [...ждут]) if (т.когда <= сейчас) {
        ждут.delete(id);
        т.ф();
      }
    },
  };
}

function клипСПодделкой() {
  const звук = new ПоддельныйЗвук();
  const сессия = new ПоддельнаяСессия();
  const таймеры = поддельныеТаймеры();
  const заиграли = [];
  let передИгрой = 0;
  const к = клипы.создатьКлип({
    создатьЭлемент: () => звук,
    сессия: () => сессия,
    метаданные: (д) => ({ ...д }),
    таймеры,
    заиграл: (а) => заиграли.push(а),
    передИгрой: () => (передИгрой += 1),
  });
  return { к, звук, сессия, таймеры, заиграли, перед: () => передИгрой };
}
const подписи = { название: 'Дуа при выходе из дома', исполнитель: 'hisnmuslim.com' };

await тест('паузаПовтора ≈ длине записи, 1,5…90 с', () => {
  assert.equal(клипы.паузаПовтора(4200), 4200);
  assert.equal(клипы.паузаПовтора(300), клипы.ПАУЗА_МИН);
  assert.equal(клипы.паузаПовтора(NaN), клипы.ПАУЗА_МИН);
  assert.equal(клипы.паузаПовтора(500000), клипы.ПАУЗА_МАКС);
  assert.deepEqual([...клипы.ПОВТОРЫ_КЛИПА], [1, 3, 5, 7]);
});

await тест('«Слушать»: один файл «Хисн» один раз → стоп, завершён; Media Session без арабского и снята после', async () => {
  const { к, звук, сессия, заиграли, перед } = клипСПодделкой();
  assert.equal(к.играть({ ключ: 'зикр:leaving-home', отрезки: [{ адрес: '/aiustaz-audio/hisn/16.mp3' }], повторов: 1, сПаузой: false, подписи }), true);
  assert.equal(перед(), 1, 'плеер Корана останавливается перед клипом');
  assert.equal(звук.src, '/aiustaz-audio/hisn/16.mp3');
  assert.equal(к.снимок().фаза, 'загрузка');
  assert.equal(сессия.metadata.title, подписи.название);
  assert.ok(!ЕСТЬ_АРАБСКИЙ.test(JSON.stringify(сессия.metadata)), 'в Media Session нет арабского текста (правило 9)');
  assert.ok(сессия.обработчики.get('play') && сессия.обработчики.get('stop'));
  звук.пошло(2.5);
  assert.equal(к.снимок().фаза, 'играет');
  assert.deepEqual(заиграли, ['/aiustaz-audio/hisn/16.mp3'], 'звучавший файл — в кэш «без сети»');
  звук.доиграно();
  await тик();
  const с = к.снимок();
  assert.equal(с.фаза, 'стоп');
  assert.equal(с.ключ, null);
  assert.equal(с.завершён, true);
  assert.equal(сессия.обработчики.get('play'), null, 'обработчики сняты');
  assert.equal(сессия.metadata, null);
});

await тест('«Слушать и повторять» ×3: запись → «Ваша очередь» (пауза = длине записи) → снова; «Дальше» — сразу', async () => {
  const { к, звук, таймеры } = клипСПодделкой();
  к.играть({ ключ: 'k', отрезки: [{ адрес: '/aiustaz-audio/hisn/105.mp3' }], повторов: 3, сПаузой: true, подписи });
  звук.пошло(3.2);
  assert.equal(к.снимок().круг, 1);
  assert.equal(к.снимок().из, 3);
  звук.доиграно();
  let с = к.снимок();
  assert.equal(с.фаза, 'очередь');
  assert.equal(с.паузаМс, 3200, 'пауза ≈ длине записи');
  assert.equal(с.паузаС, 1000);
  const playДо = звук.журнал.filter((з) => з.startsWith('play')).length;
  таймеры.вперёд(3100);
  assert.equal(к.снимок().фаза, 'очередь', 'пауза ещё идёт');
  таймеры.вперёд(200);
  с = к.снимок();
  assert.equal(с.круг, 2);
  assert.equal(с.фаза, 'загрузка');
  assert.equal(звук.currentTime, 0, 'тот же файл — сначала, без смены src');
  assert.equal(звук.журнал.filter((з) => з.startsWith('play')).length, playДо + 1);
  звук.пошло(3.2);
  звук.доиграно();
  assert.equal(к.снимок().фаза, 'очередь');
  к.дальше();
  assert.equal(к.снимок().круг, 3);
  assert.equal(таймеры.ждут.size, 0, 'таймер паузы снят');
  звук.пошло(3.2);
  звук.доиграно();
  assert.equal(к.снимок().фаза, 'стоп', 'после N-го круга — конец, без паузы');
  assert.equal(к.снимок().завершён, true);
});

await тест('часть аята по разметке: старт #t=, конец по таймеру/timeupdate — наша pause() не «пауза человека»', async () => {
  const { к, звук, таймеры } = клипСПодделкой();
  к.играть({ ключ: 'k', отрезки: [{ адрес: '/aiustaz-audio/128/ar.husary/158.mp3', сМс: 1200, поМс: 3400 }], повторов: 2, сПаузой: true, подписи });
  assert.equal(звук.src, '/aiustaz-audio/128/ar.husary/158.mp3#t=1.20');
  звук.duration = 9;
  звук.событие('loadedmetadata');
  assert.equal(звук.currentTime, 1.2, 'не перемотал по #t= — перемотка по метаданным');
  звук.событие('playing');
  assert.equal(к.снимок().фаза, 'играет');
  assert.equal(таймеры.ждут.size, 1, 'таймер конца отрезка');
  звук.currentTime = 2.0;
  звук.событие('timeupdate');
  assert.equal(к.снимок().фаза, 'играет');
  звук.currentTime = 3.39;
  таймеры.вперёд(5000);
  assert.ok(звук.paused, 'остановлен на конце последнего слова');
  звук.событие('pause'); // браузер присылает pause позже
  const с = к.снимок();
  assert.equal(с.фаза, 'очередь', 'это конец отрезка, а не пауза ОС');
  assert.equal(с.паузаМс, 2200, 'пауза = длина отрезка (3,4 − 1,2 с)');
  таймеры.вперёд(2200);
  assert.equal(звук.currentTime, 1.2, 'второй круг — снова с начала первого слова');
  звук.событие('playing');
  звук.currentTime = 3.5;
  звук.событие('timeupdate');
  звук.событие('pause');
  assert.equal(к.снимок().фаза, 'стоп');
});

await тест('несколько аятов: по ended — следующий файл; пауза ОС → «пауза», продолжить; ошибка сети → «нет-связи», повтор', async () => {
  const { к, звук } = клипСПодделкой();
  const отрезки = [1, 2, 3].map((н) => ({ адрес: `/aiustaz-audio/128/ar.husary/${6221 + н}.mp3` }));
  к.играть({ ключ: 'k', отрезки, повторов: 1, сПаузой: false, подписи });
  звук.пошло(2);
  звук.доиграно();
  assert.equal(звук.src, отрезки[1].адрес);
  звук.пошло(2);
  звук.paused = true;
  звук.событие('pause');
  assert.equal(к.снимок().фаза, 'пауза');
  к.продолжить();
  assert.equal(к.снимок().фаза, 'загрузка');
  звук.пошло(2);
  звук.error = { code: 2 };
  звук.событие('error');
  assert.equal(к.снимок().фаза, 'ошибка');
  assert.equal(к.снимок().ошибка, 'нет-связи');
  звук.error = null;
  к.продолжить();
  assert.equal(к.снимок().фаза, 'загрузка');
  assert.equal(звук.src, отрезки[1].адрес, 'повтор того же отрезка');
  к.стоп();
  assert.equal(к.снимок().фаза, 'стоп');
  assert.equal(к.снимок().завершён, false);
});

await тест('другая карточка (владелец 02.12.2026: «вот второй Ихляс… не играет»): с пустого элемента; отрезок и время; AbortError — ещё play()', async () => {
  const { к, звук } = клипСПодделкой();
  const сура = (с, н) => Array.from({ length: н }, (_, i) => ({ адрес: `/aiustaz-audio/128/ar.husary/${с + i}.mp3` }));
  к.играть({ ключ: 'умра:kafirun', отрезки: сура(6208, 6), повторов: 1, сПаузой: false, подписи });
  звук.пошло(5);
  звук.доиграно();
  assert.equal(к.снимок().отрезок, 1, 'снимок: номер звучащего отрезка (аят)');
  звук.пошло(5);
  звук.currentTime = 1.5;
  assert.equal(к.времяМс(), 1500);
  звук.журнал.length = 0;
  к.играть({ ключ: 'умра:ikhlas', отрезки: сура(6222, 4), повторов: 1, сПаузой: false, подписи });
  assert.deepEqual(звук.журнал, ['pause', 'load', 'play /aiustaz-audio/128/ar.husary/6222.mp3'], 'прошлый файл снят (src, load), потом новый src и play()');
  assert.equal(к.снимок().ключ, 'умра:ikhlas');
  assert.equal(к.снимок().отрезок, 0);
  звук.событие('pause'); // устаревшее pause прошлого файла: элемент уже снова играет
  assert.equal(к.снимок().фаза, 'загрузка', 'устаревшее pause — не пауза человека');
  звук.пошло(5);
  assert.equal(к.снимок().фаза, 'играет');
  // Браузер оборвал play() текущего отрезка (AbortError), элемент стоит: ещё раз play(); второй обрыв — «Продолжить».
  звук.доиграно();
  звук.paused = true;
  звук.отказ = 'AbortError';
  к.стоп();
  к.играть({ ключ: 'умра:ikhlas', отрезки: сура(6222, 4), повторов: 1, сПаузой: false, подписи });
  звук.paused = true;
  await тик();
  assert.equal(звук.журнал.filter((з) => з === 'play /aiustaz-audio/128/ar.husary/6222.mp3').length, 3, 'после AbortError — повтор play()');
  assert.equal(к.снимок().фаза, 'загрузка');
  к.стоп();
  звук.отказ = 'AbortError';
  к.играть({ ключ: 'умра:ikhlas', отрезки: сура(6222, 4), повторов: 1, сПаузой: false, подписи });
  звук.paused = true;
  звук.play = ((исходный) => function () {
    this.отказ = 'AbortError';
    return исходный.call(this);
  })(звук.play);
  await тик();
  await тик();
  assert.equal(к.снимок().фаза, 'пауза', 'второй обрыв — «пауза», а не «Пауза» в тишине');
  assert.equal(к.времяМс() === null, false);
  к.стоп();
  assert.equal(к.времяМс(), null, 'без клипа — времени нет');
});

await тест('стоп(безСессии) — Media Session не трогаем (её уже занял плеер Корана); NotAllowedError → пауза', async () => {
  const { к, звук, сессия } = клипСПодделкой();
  к.играть({ ключ: 'k', отрезки: [{ адрес: '/a.mp3' }], повторов: 1, сПаузой: false, подписи });
  const чужой = () => 'плеер Корана';
  сессия.обработчики.set('play', чужой);
  к.стоп(true);
  assert.equal(сессия.обработчики.get('play'), чужой);
  звук.отказ = 'NotAllowedError';
  к.играть({ ключ: 'k', отрезки: [{ адрес: '/b.mp3' }], повторов: 1, сПаузой: false, подписи });
  await тик();
  assert.equal(к.снимок().фаза, 'пауза');
  assert.equal(к.играть({ ключ: 'k', отрезки: [], повторов: 1, сПаузой: false, подписи }), false, 'пустой клип не играет');
});

await тест('поле «аудио»: «Хисн» и Коран проверяются строго, кривое — без аудио; список сервера', () => {
  const sha = 'a'.repeat(64);
  assert.deepEqual(поле.проверитьАудиоЗикра({ вид: 'хисн', хисн: 16, файл: 'hisn/16.mp3' }), { вид: 'хисн', хисн: 16, файл: 'hisn/16.mp3' });
  assert.equal(поле.проверитьАудиоЗикра({ вид: 'хисн', хисн: 16, файл: 'hisn/17.mp3' }), null);
  assert.equal(поле.проверитьАудиоЗикра({ вид: 'хисн', хисн: 16, файл: 'hisn/16.mp3', sha256: 'x' }), null);
  assert.equal(поле.проверитьАудиоЗикра({ вид: 'хисн', хисн: 16, файл: 'hisn/16.mp3', sha256: sha, байт: 4000 }).sha256, sha);
  assert.deepEqual(поле.проверитьАудиоЗикра({ вид: 'коран', части: [{ сура: 112, аят: 1 }, { сура: 112, аят: 2 }] }).части.length, 2);
  const часть = { сура: 2, аят: 201, слова: [4, 14], слов: 14, издания: ['ar.husary'] };
  assert.deepEqual(поле.проверитьАудиоЗикра({ вид: 'коран', части: [часть] }).части[0].слова, [4, 14]);
  assert.equal(поле.проверитьАудиоЗикра({ вид: 'коран', части: [часть, { сура: 2, аят: 202 }] }), null, 'часть аята — одна');
  assert.equal(поле.проверитьАудиоЗикра({ вид: 'коран', части: [{ ...часть, слова: [5, 15] }] }), null);
  assert.equal(поле.проверитьАудиоЗикра({ вид: 'коран', части: [{ ...часть, издания: [] }] }), null);
  assert.equal(поле.проверитьАудиоЗикра({ вид: 'tts' }), null, 'синтеза нет');
  const и = поле.разобратьИндексХисн({ version: 1, files: [{ id: 16, bytes: 40000, sha256: sha }, { id: 'x', bytes: 1, sha256: sha }, { id: 17, bytes: 5, sha256: sha }] });
  assert.deepEqual([...и.keys()], [16]);
  assert.equal(поле.разобратьИндексХисн('<html>').size, 0);
});

await тест('сборка: у зикров и дуа умры поле «аудио» проходит проверку; «Хисн» — 11 зикров и тальбия/№ 234', () => {
  const манифест = fs.readFileSync(path.join(корень, 'src', 'dhikr', 'manifest.generated.ts'), 'utf8');
  const файл = манифест.match(/файл: '([^']+)'/)[1];
  const набор = JSON.parse(fs.readFileSync(path.join(корень, 'public', файл), 'utf8'));
  const сАудио = набор.зикры.filter((з) => з.аудио);
  for (const з of сАудио) assert.ok(поле.проверитьАудиоЗикра(з.аудио), з.id);
  assert.equal(сАудио.filter((з) => з.аудио.вид === 'хисн').length, 11);
  assert.equal(сАудио.filter((з) => з.аудио.вид === 'коран').length, 9);
  const умра = fs.readFileSync(path.join(корень, 'src', 'umra', 'manifest.generated.ts'), 'utf8').match(/файл: '([^']+)'/)[1];
  const дуа = JSON.parse(fs.readFileSync(path.join(корень, 'public', умра), 'utf8')).дуа;
  assert.deepEqual(дуа.filter((д) => д.аудио?.вид === 'хисн').map((д) => д.аудио.хисн), [233, 234]);
  for (const д of дуа) if (д.аудио) assert.ok(поле.проверитьАудиоЗикра(д.аудио), д.id);
});

console.log(`\nOK: ${проверок} проверок`);
