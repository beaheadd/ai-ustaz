/**
 * Точка входа Expo (package.json "main"): регистрирует корневой компонент App.
 * registerRootComponent = AppRegistry.registerComponent('main', () => App) + настройка среды
 * (веб, Expo Go, нативная сборка). Логики здесь нет — она в App.tsx и src/.
 */
import { registerRootComponent } from 'expo';

// Первым — снимок «открыли по ссылке-приглашению на новом устройстве» до того, как приложение запишет своё
// (конкурс приглашений, владелец 29.11.2026; src/game/firstRun.ts).
import './src/game/firstRun';
// Затем — «откуда пришли»: группа источника и UTM-метки, метки сразу убираются из адреса (своя статистика вместо Google
// Analytics, владелец 29.11.2026; src/stats/landing.ts). ?r= к этому моменту firstRun уже прочитал и снял.
import './src/stats/landing';
// Затем — язык из короткой ссылки ролика (?lang=en; владелец 02.12.2026): снимок и сразу убрать из адреса
// (src/i18n/linkLang.ts; ПоставщикЯзыка включает и сохраняет его).
import './src/i18n/linkLang';
import App from './App';

registerRootComponent(App);
