/**
 * useСнимокГлавной() — снимок главной для мгновенного каркаса при следующем открытии (engine/shell.ts; владелец
 * 29.11.2026: «долго грузится, нужно ускорить…»). Только веб; зовёт главная (screens/HomeScreen.tsx).
 *
 * Когда снимаем: в простое через ~2,5 с после показа главной (шрифт интерфейса уже загружен — иначе ждём его), при смене
 * языка, темы, места или правила асра и при уходе со страницы (visibilitychange → hidden, pagehide) — тогда снимок
 * свежий и после «Обновить», закрытия вкладки или приложения.
 * Таблица дней: сегодня и ещё 7 дней места (те же времена, что на карточке: официальная таблица КЗ/УЗ, если она на
 * телефоне, иначе расчёт — prayer/hooks.ts временаДняКэш), «чч:мм» в поясе места и подпись даты шапки.
 * Виды плиток — цвета героя темы (как ПлиткаРяда в components/prayer/PrayerCard.tsx): встроенный скрипт index.html
 * перекрашивает плитки снимка под текущее время (следующий намаз мог смениться с прошлого раза).
 */
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { снятьКаркас, type ДеньКаркаса } from '../engine/shell';
import { useПеревод } from '../i18n';
import { НАЗВАНИЯ, датаДня, деньРК, сдвигДня, смещениеПояса } from '../prayer/day';
import { временаДняКэш } from '../prayer/hooks';
import { useМазхаб, useМестоНамаза } from '../prayer/store';
import { КЛЮЧИ_ВРЕМЁН, type КлючВремени } from '../prayer/times';
import { вПростое } from '../engine/smooth';
import { useТема } from '../theme';

/** Сколько дней вперёд (кроме сегодня) кладём в таблицу снимка. */
const ДНЕЙ_ВПЕРЁД = 7;
const ПАУЗА_МС = 2500;

/** Начало календарного дня места 'ГГГГ-ММ-ДД' в мс UTC (полночь в поясе места). */
function началоДня(день: string, пояс: string): number {
  const [г, м, д] = день.split('-').map(Number);
  const полночьUTC = Date.UTC(г, м - 1, д);
  return полночьUTC - смещениеПояса(пояс, полночьUTC) * 60_000;
}

export function useСнимокГлавной(): void {
  const { язык, направление } = useПеревод();
  const { цвет, тёмная } = useТема();
  const { место } = useМестоНамаза();
  const { мазхаб } = useМазхаб();
  const снять = useRef<() => void>(() => {});

  снять.current = () => {
    const сейчас = Date.now();
    const сегодня = деньРК(сейчас, место.пояс);
    const дни: ДеньКаркаса[] = [];
    for (let i = 0; i <= ДНЕЙ_ВПЕРЁД; i++) {
      const день = сдвигДня(сегодня, i);
      const в = временаДняКэш(место, день, мазхаб);
      if (!в) break;
      const т = {} as Record<КлючВремени, number>;
      const ч = {} as Record<КлючВремени, string>;
      for (const к of КЛЮЧИ_ВРЕМЁН) {
        т[к] = в[к];
        ч[к] = new Date(в[к] + смещениеПояса(место.пояс, в[к]) * 60_000).toISOString().slice(11, 16);
      }
      дни.push({ с: началоДня(день, место.пояс), дата: датаДня(день, язык), т, ч });
    }
    if (дни.length < 2) return;
    const названия = Object.fromEntries(КЛЮЧИ_ВРЕМЁН.map((к) => [к, НАЗВАНИЯ[к][язык]])) as Record<КлючВремени, string>;
    // Плитки на герое: текст, рамка и «прошедшее» — светлые цвета героя; следующий — мягкое золото (как ПлиткаРяда).
    const виды = {
      следующий: { фон: цвет.следующийФон, рамка: цвет.следующийФон, толщина: 1, текст: цвет.следующийТекст },
      сейчас: { фон: 'transparent', рамка: цвет.геройТекст, толщина: 1.5, текст: цвет.геройТекст },
      прошёл: { фон: 'transparent', рамка: цвет.геройЛиния, толщина: 1, текст: цвет.геройВторой },
      впереди: { фон: 'transparent', рамка: цвет.геройЛиния, толщина: 1, текст: цвет.геройТекст },
    };
    снятьКаркас({ схема: тёмная ? 'dark' : 'light', язык, dir: направление, дни, названия, виды });
  };

  // Первый снимок — в простое после показа (и после шрифта), затем — при смене языка, темы, места, асра.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let отмена: (() => void) | null = null;
    const таймер = setTimeout(() => {
      const шрифты = (document as Document & { fonts?: { ready?: Promise<unknown> } }).fonts?.ready ?? Promise.resolve();
      void шрифты.then(() => {
        отмена = вПростое(() => снять.current());
      });
    }, ПАУЗА_МС);
    return () => {
      clearTimeout(таймер);
      отмена?.();
    };
  }, [язык, тёмная, место.id, место.широта, место.долгота, мазхаб]);

  // Уход со страницы — свежий снимок (время «следующего» и баннеры как сейчас).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const скрыта = () => {
      if (document.visibilityState === 'hidden') снять.current();
    };
    const уход = () => снять.current();
    document.addEventListener('visibilitychange', скрыта);
    window.addEventListener('pagehide', уход);
    return () => {
      document.removeEventListener('visibilitychange', скрыта);
      window.removeEventListener('pagehide', уход);
    };
  }, []);
}
