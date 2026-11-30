/**
 * Внешние ссылки установки AI Ustaz — в одном месте (без импортов).
 *
 * Владелец 30.11.2026: «Apple одобрила внешнее тестирование… Нужно, чтобы с сайта iPhone-пользователи могли скачать
 * приложение AI Ustaz». Ссылки — обычный переход по нажатию (<a target="_blank" rel="noopener noreferrer">), загрузок
 * с них нет; scripts/check-dist.mjs пропускает оба префикса как «ссылка-переход, не загрузка».
 *
 * Контракт:
 *   ССЫЛКА_TESTFLIGHT — публичная ссылка бета-теста iPhone-приложения;
 *   ССЫЛКА_TESTFLIGHT_APP_STORE — приложение TestFlight от Apple в App Store (нужно поставить до открытия ссылки).
 * Показ — components/InstallTestFlight.tsx (экран «Установить» и баннер на главной; условие — показатьTestFlight
 * в install/platform.ts: iPhone/iPad в браузере, не внутри нашего iPhone-приложения).
 */

/** Бета через TestFlight до выхода в App Store; после выхода заменить на ссылку App Store. */
export const ССЫЛКА_TESTFLIGHT = 'https://testflight.apple.com/join/SWDbPsHk';

/** Приложение TestFlight (Apple) в App Store — шаг 1 перед ссылкой беты. */
export const ССЫЛКА_TESTFLIGHT_APP_STORE = 'https://apps.apple.com/app/testflight/id899247664';
