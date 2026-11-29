/**
 * Точка входа Expo (package.json "main"): регистрирует корневой компонент App.
 * registerRootComponent = AppRegistry.registerComponent('main', () => App) + настройка среды
 * (веб, Expo Go, нативная сборка). Логики здесь нет — она в App.tsx и src/.
 */
import { registerRootComponent } from 'expo';

// Первым — снимок «открыли по ссылке-приглашению на новом устройстве» до того, как приложение запишет своё
// (конкурс приглашений, владелец 29.11.2026; src/game/firstRun.ts).
import './src/game/firstRun';
import App from './App';

registerRootComponent(App);
