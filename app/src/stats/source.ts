/**
 * Как открыли AI Ustaz — для своей статистики (чистая функция, без импортов; тест — scripts/test-install.mjs).
 *
 * Владелец 30.11.2026 (закрытое тестирование Google Play): «сколько скачали приложение с сайта, сколько пользуются…».
 *   'twa' — приложение из Google Play (pro.aiustaz.app): start_url /?source=twa (twa/twa-manifest.json) или реферер
 *           android-app://pro.aiustaz.app (так TWA открывает страницу); верим и без display-mode (запасной режим TWA —
 *           Custom Tab, он не «standalone»);
 *   'pwa' — установлено с сайта на экран «Домой»: открыто как приложение (display-mode standalone / navigator.standalone)
 *           и start_url /?source=pwa (app/scripts/pwa.mjs) — или просто как приложение без метки (тогда — запомненное);
 *   'ios' — iPhone-приложение AI Ustaz (оболочка ios-app/): метка AIUstazIOS в userAgent (оболочкаIOS) — ставит сама
 *           оболочка всегда; ?source=ios без метки (ссылку открыли в Safari) — сайт. Для статистики метки достаточно
 *           (нативные функции по ней не включаются — native/iosShell.ts);
 *   'web' — обычная вкладка браузера.
 * Явная метка запоминается: на устройстве (localStorage aiustaz:source.v1 — для запусков как приложение без ?source,
 * например после перезагрузки с другого адреса) и во вкладке (sessionStorage) — это делает stats.ts.
 *
 * Контракт: источникЗапуска({ поиск, реферер, автономно, оболочкаIOS?, запомнено, вкладка }) → { источник, явный }
 *   поиск — location.search; реферер — document.referrer; автономно — открыто как приложение; оболочкаIOS — в userAgent
 *   метка iPhone-приложения;
 *   запомнено — значение из localStorage; вкладка — из sessionStorage; явный — что запомнить ('pwa' | 'twa' | null).
 */
export type ИсточникЗапуска = 'web' | 'pwa' | 'twa' | 'ios';
export const ПАКЕТ_TWA = 'pro.aiustaz.app';

export function источникЗапуска(вход: {
  поиск: string;
  реферер: string;
  автономно: boolean;
  оболочкаIOS?: boolean;
  запомнено?: string | null;
  вкладка?: string | null;
}): { источник: ИсточникЗапуска; явный: 'pwa' | 'twa' | null } {
  let метка: string | null = null;
  try {
    метка = new URLSearchParams(вход.поиск || '').get('source');
  } catch {
    метка = null;
  }
  // iPhone-приложение — только по метке userAgent оболочки (ссылка с ?source=ios, открытая в Safari, — это сайт).
  if (вход.оболочкаIOS) return { источник: 'ios', явный: null };
  const изPlay = метка === 'twa' || String(вход.реферер || '').toLowerCase().startsWith('android-app://' + ПАКЕТ_TWA);
  if (изPlay || вход.вкладка === 'twa') return { источник: 'twa', явный: 'twa' };
  if (вход.автономно) {
    if (метка === 'pwa' || вход.вкладка === 'pwa') return { источник: 'pwa', явный: 'pwa' };
    return { источник: вход.запомнено === 'twa' ? 'twa' : 'pwa', явный: null };
  }
  return { источник: 'web', явный: null };
}
