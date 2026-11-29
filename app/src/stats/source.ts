/**
 * Как открыли AI Ustaz — для своей статистики (чистая функция, без импортов; тест — scripts/test-install.mjs).
 *
 * Владелец 30.11.2026 (закрытое тестирование Google Play): «сколько скачали приложение с сайта, сколько пользуются…».
 *   'twa' — приложение из Google Play (pro.aiustaz.app): start_url /?source=twa (twa/twa-manifest.json) или реферер
 *           android-app://pro.aiustaz.app (так TWA открывает страницу); верим и без display-mode (запасной режим TWA —
 *           Custom Tab, он не «standalone»);
 *   'pwa' — установлено с сайта на экран «Домой»: открыто как приложение (display-mode standalone / navigator.standalone)
 *           и start_url /?source=pwa (app/scripts/pwa.mjs) — или просто как приложение без метки (тогда — запомненное);
 *   'web' — обычная вкладка браузера.
 * Явная метка запоминается: на устройстве (localStorage aiustaz:source.v1 — для запусков как приложение без ?source,
 * например после перезагрузки с другого адреса) и во вкладке (sessionStorage) — это делает stats.ts.
 *
 * Контракт: источникЗапуска({ поиск, реферер, автономно, запомнено, вкладка }) → { источник, явный }
 *   поиск — location.search; реферер — document.referrer; автономно — открыто как приложение;
 *   запомнено — значение из localStorage; вкладка — из sessionStorage; явный — что запомнить ('pwa' | 'twa' | null).
 */
export type ИсточникЗапуска = 'web' | 'pwa' | 'twa';
export const ПАКЕТ_TWA = 'pro.aiustaz.app';

export function источникЗапуска(вход: {
  поиск: string;
  реферер: string;
  автономно: boolean;
  запомнено?: string | null;
  вкладка?: string | null;
}): { источник: ИсточникЗапуска; явный: 'pwa' | 'twa' | null } {
  let метка: string | null = null;
  try {
    метка = new URLSearchParams(вход.поиск || '').get('source');
  } catch {
    метка = null;
  }
  const изPlay = метка === 'twa' || String(вход.реферер || '').toLowerCase().startsWith('android-app://' + ПАКЕТ_TWA);
  if (изPlay || вход.вкладка === 'twa') return { источник: 'twa', явный: 'twa' };
  if (вход.автономно) {
    if (метка === 'pwa' || вход.вкладка === 'pwa') return { источник: 'pwa', явный: 'pwa' };
    return { источник: вход.запомнено === 'twa' ? 'twa' : 'pwa', явный: null };
  }
  return { источник: 'web', явный: null };
}
