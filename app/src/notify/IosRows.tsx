/**
 * Экран «Уведомления о намазе» в iPhone-приложении — то, чего нет в браузере:
 *   useЗаписиЗвуковIOS() → { azan?, takbir? } — записи звуков в сборке (модуль AiUstaz sounds(); живой муэдзин с
 *     открытой лицензией — content/sounds/adhan.*, takbir.*, sources.json; синтез азана нельзя). Строку выбора звука
 *     рисует сам экран (screens/NotificationsScreen.tsx — одна строка для iPhone, Android и сайта; поле настроек —
 *     notify/schedule.ts «звук»): нет ни одной записи — строки в iPhone-приложении нет (звучит обычный звук).
 *     Вне iPhone-приложения — {}.
 *   <ПодсказкаВиджета /> — одна строка о виджете «Время намаза» на экране блокировки (владелец 30.11.2026: «как Sajda»;
 *     владелец не любит длинные тексты — одна строка). Только в сборке с модулем AiUstaz (1.0.2+).
 * kk, uz, ar, tr, id, ur — черновик для редактора-носителя.
 * testID: уведомления-виджет.
 */
import { useEffect, useState } from 'react';
import { Текст } from '../components';
import { создатьСловарь, useСловарь } from '../i18n';
import { естьМодуль } from '../native/iosShell';
import { useТема } from '../theme';
import { можноЛокально } from './local';
import type { ФайлыЗвуков } from './localPlan';

const СЛОВАРЬ = создатьСловарь({
  ru: {
    виджет: 'Время намаза на экране блокировки: удерживайте экран блокировки → Настроить → добавьте виджет AI Ustaz.',
  },
  kk: {
    виджет: 'Намаз уақыты құлып экранында: құлып экранын басып тұрыңыз → «Баптау» → AI Ustaz виджетін қосыңыз.',
  },
  uz: {
    виджет: 'Namoz vaqti qulf ekranida: qulf ekranini bosib turing → «Sozlash» → AI Ustaz vidjetini qoʻshing.',
  },
  en: {
    виджет: 'Prayer times on the Lock Screen: touch and hold the Lock Screen → Customize → add the AI Ustaz widget.',
  },
  ar: {
    виджет: 'مواقيت الصلاة على شاشة القفل: المس شاشة القفل مطولًا ← تخصيص ← أضِف أداة AI Ustaz.',
  },
  tr: {
    виджет: "Kilit ekranında namaz vakitleri: kilit ekranına basılı tutun → Özelleştir → AI Ustaz widget'ını ekleyin.",
  },
  id: {
    виджет: 'Waktu salat di Layar Terkunci: sentuh lama Layar Terkunci → Sesuaikan → tambahkan widget AI Ustaz.',
  },
  ur: {
    виджет: 'لاک اسکرین پر نماز کے اوقات: لاک اسکرین کو دبائے رکھیں ← حسبِ منشا بنائیں ← AI Ustaz ویجٹ شامل کریں۔',
  },
}, 'notify/IosRows');

export function useЗаписиЗвуковIOS(): ФайлыЗвуков & { сводка?: string } {
  const [файлы, установитьФайлы] = useState<ФайлыЗвуков & { сводка?: string }>({});
  const можно = можноЛокально();
  useEffect(() => {
    if (!можно) return;
    let живо = true;
    void import('./localPlan.ts')
      .then((м) => м.файлыЗвуковIOS().then((ф) => ({ ...ф, сводка: м.сводкаЗвуковIOS() })))
      .then((ф) => {
        if (живо) установитьФайлы(ф);
      })
      .catch(() => undefined);
    return () => {
      живо = false;
    };
  }, [можно]);
  return файлы;
}

export function ПодсказкаВиджета() {
  const т = useСловарь(СЛОВАРЬ);
  const { цвет } = useТема();
  if (!естьМодуль('AiUstaz')) return null;
  return (
    <Текст вид="мелкий" цвет={цвет.текстВторой} testID="уведомления-виджет">
      {т('виджет')}
    </Текст>
  );
}
