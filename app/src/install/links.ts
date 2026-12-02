/**
 * Внешние ссылки установки AI Ustaz — в одном месте (без импортов).
 *
 * Владелец 02.12.2026: «iPhone Safari — зачем „Домой“? Им предлагай установить приложение. У нас уже вышло приложение»;
 * «Пока предлагай андроидам установку, пока не выйдет на Play Market. А айфонам сразу приложение».
 * Ссылки — обычный переход по нажатию (<a target="_blank" rel="noopener noreferrer">), загрузок с них нет;
 * scripts/check-dist.mjs пропускает оба префикса как «ссылка-переход, не загрузка».
 *
 * Контракт:
 *   ССЫЛКА_APP_STORE — iPhone-приложение AI Ustaz в App Store (Apple ID 6840612263): на iOS откроется App Store;
 *   ССЫЛКА_GOOGLE_PLAY — карточка Android-приложения (TWA pro.aiustaz.app) в Google Play;
 *   ПЛЕЙ_ОПУБЛИКОВАН — вышло ли приложение в Google Play. Пока false: Android ставит с сайта (beforeinstallprompt или
 *     «⋮ → Установить приложение»), кнопки Google Play нет. Вышло — поставить true: кнопка Google Play станет первой
 *     (экран #/install и лист «Установить приложение», notify/PromptLayer.tsx), установка с сайта — второй.
 * Показ iPhone — components/InstallAppStore.tsx (экран «Установить» и лист на главной; условие —
 * показатьAppStore в install/platform.ts: iPhone/iPad в браузере, не внутри нашего iPhone-приложения).
 */

export const ССЫЛКА_APP_STORE = 'https://apps.apple.com/app/id6840612263';

export const ССЫЛКА_GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=pro.aiustaz.app';

/** Переключить на true, когда приложение опубликуют в Google Play (twa/play/checklist.md, «После публикации»). */
export const ПЛЕЙ_ОПУБЛИКОВАН: boolean = false;
