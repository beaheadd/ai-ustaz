/**
 * Первое открытие AI Ustaz на устройстве по ссылке-приглашению (?r=<код>) — запоминается ДО того, как приложение
 * запишет что-либо своё (импортируется первым в index.ts, раньше App.tsx).
 *
 * Решение владельца 29.11.2026: «у каждого будет своя ссылка, и по этой ссылке, если перейдут люди, он автоматом
 * участвует»; приглашённый засчитывается, если это НОВОЕ устройство, впервые открывшее AI Ustaz по ссылке, и
 * вернувшееся на другой день (по Алматы). «Новое» = в localStorage ещё нет ни одного ключа «aiustaz:…» (ни прогресса,
 * ни настроек, ни id статистики). Код из адреса убираем (history.replaceState), чтобы дальше ссылку не пересылали с ним.
 *
 * Контракт: снимокПервогоОткрытия() → { код: string | null; новое: boolean } — один раз за загрузку страницы;
 *   код — только [a-z2-9]{6,10} из ?r= (иначе null). Ничего не отправляет (это делает game/referral.ts).
 */
const КОД = /^[a-z2-9]{6,10}$/;

function снять(): { код: string | null; новое: boolean } {
  if (typeof window === 'undefined' || typeof location === 'undefined') return { код: null, новое: false };
  let код: string | null = null;
  try {
    const п = new URLSearchParams(location.search);
    const r = (п.get('r') ?? '').trim().toLowerCase();
    if (r) {
      код = КОД.test(r) ? r : null;
      п.delete('r');
      const поиск = п.toString();
      history.replaceState(history.state, '', location.pathname + (поиск ? '?' + поиск : '') + location.hash);
    }
  } catch {
    код = null;
  }
  let новое = false;
  try {
    const х = window.localStorage;
    новое = true;
    for (let i = 0; i < х.length; i += 1) {
      if ((х.key(i) ?? '').startsWith('aiustaz:')) {
        новое = false;
        break;
      }
    }
  } catch {
    новое = false; // нет хранилища — не узнать, новое ли устройство: не считаем
  }
  return { код, новое };
}

const СНИМОК = снять();

export function снимокПервогоОткрытия(): { код: string | null; новое: boolean } {
  return СНИМОК;
}
