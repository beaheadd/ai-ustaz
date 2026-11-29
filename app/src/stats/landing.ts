/**
 * Снимок «откуда пришли» при загрузке страницы — один раз, до приложения (импортируется в index.ts сразу после
 * game/firstRun.ts). Решение владельца 29.11.2026: вместо Google Analytics — своя статистика «Откуда пришли» и
 * «Кампании (UTM)» (server/stats.py; чистые функции — stats/referrer.ts).
 *
 * Что делает: document.referrer → только группа источника (google, instagram, … — на устройстве, полный адрес никуда не
 * идёт); из адреса — utm_source / utm_medium / utm_campaign; затем убирает utm_* и кликовые метки рекламы (fbclid, gclid…)
 * из адресной строки history.replaceState — ссылку дальше пересылают уже без них. ?r= (его раньше снимает firstRun.ts),
 * ?source= и hash-маршрут (#/…) не трогает. Убирает даже при выключенной статистике (метки нигде не нужны); сами
 * группа и метки уходят на сервер только если статистика разрешена (stats.ts можноСчитать), в первом пакете.
 *
 * Контракт: снимокВхода() → { группа: string; utm: МеткиUTM } — один раз за загрузку страницы;
 *   взятьСнимокВхода() → то же, но только при первом вызове (дальше — { группа: 'direct', utm: {} }): для первого сеанса.
 */
import { определитьСреду } from '../install/platform';
import { адресБезМеток, группаРеферера, меткиUTM, type МеткиUTM } from './referrer';

type Снимок = { группа: string; utm: МеткиUTM };

function снять(): Снимок {
  if (typeof window === 'undefined' || typeof location === 'undefined' || typeof document === 'undefined') return { группа: 'direct', utm: {} };
  let группа = 'direct';
  let utm: МеткиUTM = {};
  try {
    const встроенный = определитьСреду({ ua: navigator.userAgent || '', хост: location.hostname }).встроенный;
    группа = группаРеферера(document.referrer || '', встроенный);
  } catch {
    группа = 'direct';
  }
  try {
    utm = меткиUTM(location.search);
    const новый = адресБезМеток(location.pathname, location.search, location.hash);
    if (новый !== null) history.replaceState(history.state, '', новый);
  } catch {
    // без истории — адрес остаётся как был
  }
  return { группа, utm };
}

const СНИМОК = снять();
let взят = false;

export function снимокВхода(): Снимок {
  return СНИМОК;
}

export function взятьСнимокВхода(): Снимок {
  if (взят) return { группа: 'direct', utm: {} };
  взят = true;
  return СНИМОК;
}
