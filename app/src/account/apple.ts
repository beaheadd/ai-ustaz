/**
 * «Войти через Apple» — Sign in with Apple JS, скрипт грузится ТОЛЬКО по нажатию (владелец 03.12.2026: «Через Apple,
 * через Google, через почту»; как у Google: без нажатия Apple не видит посещение — ни скрипта, ни запросов).
 *
 * Как: нажали «Войти через Apple» → nonce с сервера (POST /api/account/apple/nonce, одноразовый) → <script
 * src=АДРЕС_APPLE_JS> → AppleID.auth.init({ clientId: Services ID из /api/account/config, scope: 'email', redirectURI,
 * nonce, usePopup: true }) → AppleID.auth.signIn() — окно Apple; ответ приходит сообщением в эту страницу
 * (authorization.id_token) → server/account.py проверяет подпись по ключам Apple, iss, aud, exp, nonce (выданный и
 * одноразовый) и берёт только почту и sub. Имя (user) Apple присылает лишь в первый раз — его не берём и не храним.
 * Окно открывается только из нажатия: если браузер заблокировал его (скрипт грузился дольше, чем браузер считает
 * нажатие «свежим»), — 'нужно-нажатие': экран просит нажать ещё раз, и второе нажатие сразу вызывает signIn()
 * (скрипт и nonce уже готовы).
 * CSP (scripts/after-export.mjs): script-src …/appleauth/static/jsapi/appleid/1/, frame-src и connect-src
 * https://appleid.apple.com/ — только эти адреса.
 * iPhone-приложение (WKWebView, ios-app/): окно appleid.apple.com там не открывается (limitsNavigationsToAppBoundDomains,
 * allowNavigation — только aiustaz.pro) — вместо Apple JS нативный вход (владелец 03.12.2026: «Можно заходить именно в
 * приложение айфона?»): AiUstaz.appleSignIn({ nonce }) (ios-app/ios/App/App/AiUstazPlugin.swift, с 1.0.3) — системный
 * лист Sign in with Apple (ASAuthorizationAppleIDProvider, scope email); в запрос Apple уходит sha256 hex от nonce
 * сервера, ответ — identityToken (aud = bundle ID pro.aiustaz.app) → /api/account/apple с native: true. Скрипт Apple
 * при этом не грузится. Старая сборка без appleSignIn — кнопки нет (естьМетод).
 *
 * Контракт:
 *   подготовитьApple({ clientId, redirectURI, nonce }) → Promise<'ок' | 'нет-сети' | 'ошибка'> — скрипт и init;
 *   войтиЧерезApple() → Promise<{ ок: true, idToken } | { ок: false, причина: 'отмена' | 'нужно-нажатие' | 'ошибка' }> —
 *     вызывать прямо из обработчика нажатия (после подготовитьApple).
 *   нативныйAppleЕсть() → boolean — iPhone-приложение и в его сборке есть AiUstaz.appleSignIn;
 *   войтиЧерезAppleВПриложении(nonce) → Promise<{ ок: true, idToken } | { ок: false, причина: 'отмена' | 'ошибка' }> —
 *     нативный лист Apple; отказ с кодом 'canceled' (человек закрыл лист) — 'отмена', без ошибки на экране.
 */
import { вызвать, естьМетод } from '../native/iosShell';

export const АДРЕС_APPLE_JS = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';

type ОтветApple = { authorization?: { id_token?: string; code?: string; state?: string } };
type AppleID = {
  auth: {
    init: (н: Record<string, unknown>) => void;
    signIn: () => Promise<ОтветApple>;
  };
};

let загрузка: Promise<AppleID> | null = null;
let готов = false;

function загрузить(): Promise<AppleID> {
  const а = (globalThis as { AppleID?: AppleID }).AppleID;
  if (а?.auth?.init) return Promise.resolve(а);
  if (!загрузка) {
    загрузка = new Promise<AppleID>((готово, отказ) => {
      const с = document.createElement('script');
      с.src = АДРЕС_APPLE_JS;
      с.async = true;
      с.onload = () => {
        const a = (globalThis as { AppleID?: AppleID }).AppleID;
        if (a?.auth?.init) готово(a);
        else отказ(new Error('apple'));
      };
      с.onerror = () => {
        загрузка = null;
        с.remove();
        отказ(new Error('сеть'));
      };
      document.head.appendChild(с);
    });
  }
  return загрузка;
}

export async function подготовитьApple(н: { clientId: string; redirectURI: string; nonce: string }): Promise<'ок' | 'нет-сети' | 'ошибка'> {
  готов = false;
  let a: AppleID;
  try {
    a = await загрузить();
  } catch (е) {
    return (е as Error).message === 'сеть' ? 'нет-сети' : 'ошибка';
  }
  try {
    a.auth.init({ clientId: н.clientId, scope: 'email', redirectURI: н.redirectURI, state: 'aiustaz', nonce: н.nonce, usePopup: true });
  } catch {
    return 'ошибка';
  }
  готов = true;
  return 'ок';
}

export async function войтиЧерезApple(): Promise<{ ок: true; idToken: string } | { ок: false; причина: 'отмена' | 'нужно-нажатие' | 'ошибка' }> {
  const a = (globalThis as { AppleID?: AppleID }).AppleID;
  if (!готов || !a?.auth?.signIn) return { ок: false, причина: 'ошибка' };
  try {
    const о = await a.auth.signIn();
    const т = о?.authorization?.id_token;
    return typeof т === 'string' && т.split('.').length === 3 ? { ок: true, idToken: т } : { ок: false, причина: 'ошибка' };
  } catch (е) {
    const код = String((е as { error?: unknown })?.error ?? '');
    if (код === 'popup_blocked_by_browser') return { ок: false, причина: 'нужно-нажатие' };
    if (код === 'popup_closed_by_user' || код === 'user_cancelled_authorize') return { ок: false, причина: 'отмена' };
    return { ок: false, причина: 'ошибка' };
  }
}

export function нативныйAppleЕсть(): boolean {
  return естьМетод('AiUstaz', 'appleSignIn');
}

export async function войтиЧерезAppleВПриложении(nonce: string): Promise<{ ок: true; idToken: string } | { ок: false; причина: 'отмена' | 'ошибка' }> {
  if (!нативныйAppleЕсть()) return { ок: false, причина: 'ошибка' };
  try {
    const о = await вызвать<{ identityToken?: unknown }>('AiUstaz', 'appleSignIn', { nonce });
    const т = о?.identityToken;
    return typeof т === 'string' && т.split('.').length === 3 ? { ок: true, idToken: т } : { ок: false, причина: 'ошибка' };
  } catch (е) {
    const код = String((е as { code?: unknown })?.code ?? (е as { message?: unknown })?.message ?? '');
    return { ок: false, причина: код === 'canceled' ? 'отмена' : 'ошибка' };
  }
}
