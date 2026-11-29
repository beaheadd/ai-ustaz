/**
 * «Интеграции» — подтверждение сайта aiustaz.pro в Google Search Console, Яндекс Вебмастере и Bing Webmaster без скриптов.
 *
 * Решение владельца 29.11.2026: тег Google Analytics / gtag НЕ ставим (правила проекта, QML, «трекинга нет» в анкетах
 * магазинов) — «Ок делай 3 пункта»: своя статистика «Откуда пришли», Search Console — домен через DNS (сам), и этот раздел.
 * Сервер — server/site_verify.py: код хранится в базе (site_settings), сервер отдаёт файл подтверждения
 * /google<код>.html, /yandex_<код>.html, /BingSiteAuth.xml только при сохранённом коде (иначе 404); изменения — в журнал.
 * Мета-тег не подходит: index.html — статическая сборка, а главную ботам поисковиков nginx отдаёт карточкой превью.
 *
 * #/integrations: три карточки (инструкция по шагам, поле кода, «Сохранить», «Проверить» — открывает адрес файла),
 * карточка «Файл Sitemap». Менять — admin+, смотреть — все роли. Текст — только как текст (dom.ts h()).
 */
import { получить, отправить, текстОшибки } from '../api.ts';
import { h, дата } from '../dom.ts';
import { можно, type Я } from '../roles.ts';

type Коды = { google: string; yandex: string; bing: string; обновлено: number | null; кем: string };
type Система = 'google' | 'yandex' | 'bing';

const САЙТ = 'https://aiustaz.pro';
const ФАЙЛ: Record<Система, (код: string) => string> = {
  google: (к) => `/google${к}.html`,
  yandex: (к) => `/yandex_${к}.html`,
  bing: () => '/BingSiteAuth.xml',
};
const ОШИБКИ: Record<string, string> = {
  google: 'Не похоже на код Google. Нужно имя файла способа «HTML-файл» (google1a2b3c….html) — не мета-тег.',
  yandex: 'Не похоже на код Яндекса. Вставьте имя файла (yandex_1a2b3c….html) или код из него.',
  bing: 'Не похоже на код Bing. Вставьте содержимое файла BingSiteAuth.xml или код из <user>…</user>.',
};

const СИСТЕМЫ: { ключ: Система; название: string; поле: string; пример: string; шаги: (string | Node)[][] }[] = [
  {
    ключ: 'google', название: 'Google Search Console', поле: 'Google Search Console — код подтверждения', пример: 'google1a2b3c4d5e6f7a8b.html',
    шаги: [
      ['Если aiustaz.pro уже подтверждён записью DNS (ресурс «Домен») — этого достаточно, здесь ничего не нужно. Код нужен для ресурса «Префикс URL».'],
      ['Откройте ', ссылка('https://search.google.com/search-console', 'Search Console'), ' → «Добавить ресурс» → «Префикс URL» → ', h('code', null, САЙТ + '/'), '.'],
      ['Выберите способ «HTML-файл» (не «Тег HTML»: главную страницу поисковым ботам мы отдаём карточкой превью, тег они не увидят).'],
      ['Скопируйте имя файла вида ', h('code', null, 'google1a2b3c….html'), ' (скачивать и загружать файл не нужно) и вставьте сюда → «Сохранить».'],
      ['Нажмите «Проверить» здесь — должна открыться строка «google-site-verification: …». Потом в Search Console — «Подтвердить».'],
    ],
  },
  {
    ключ: 'yandex', название: 'Яндекс Вебмастер', поле: 'Яндекс Вебмастер — код', пример: 'yandex_0123456789abcdef.html',
    шаги: [
      ['Откройте ', ссылка('https://webmaster.yandex.ru/sites/add/', 'Яндекс Вебмастер'), ' → «Добавить сайт» → ', h('code', null, САЙТ), '.'],
      ['Способ подтверждения — «HTML-файл». Скопируйте имя файла вида ', h('code', null, 'yandex_….html'), ' (или код из него) и вставьте сюда → «Сохранить».'],
      ['«Проверить» здесь — должна открыться страница «Verification: …». Потом в Вебмастере — «Проверить».'],
    ],
  },
  {
    ключ: 'bing', название: 'Bing Webmaster', поле: 'Bing Webmaster — код', пример: '0123456789ABCDEF0123456789ABCDEF',
    шаги: [
      ['Откройте ', ссылка('https://www.bing.com/webmasters', 'Bing Webmaster Tools'), '. Быстрее всего — «Импорт из Google Search Console» (если сайт подтверждён в Google, код не нужен).'],
      ['Или «Добавить сайт вручную» → ', h('code', null, САЙТ + '/'), ' → способ «XML-файл»: откройте скачанный BingSiteAuth.xml и вставьте его содержимое (или код из ', h('code', null, '<user>…</user>'), ') сюда → «Сохранить».'],
      ['«Проверить» здесь — должен открыться XML с вашим кодом. Потом в Bing — «Проверить» (Verify).'],
    ],
  },
];

function ссылка(адрес: string, текст: string): HTMLAnchorElement {
  return h('a', { href: адрес, target: '_blank', rel: 'noopener noreferrer' }, текст);
}

export async function страницаИнтеграций(куда: HTMLElement, я: Я): Promise<void> {
  куда.appendChild(h('h1', null, 'Интеграции'));
  const сообщение = h('p', { class: 'сообщение', role: 'status', 'aria-live': 'polite', 'data-testid': 'интеграции-сообщение' });
  куда.append(h('div', { class: 'карта тихая' },
    h('p', null, 'Подтверждение сайта для поисковиков — без скриптов и счётчиков: поисковик сам скачивает с aiustaz.pro файл с вашим кодом. ',
      'Google Analytics и другие трекеры не ставим (решение владельца 29.11.2026; правила проекта и лицензия QML). Посещения — в нашей «Статистике».'),
    h('p', null, 'Код — не секрет: он виден любому по адресу файла. Пока поле пустое, файла нет (404). Изменения — в «Журнале».')), сообщение);
  let коды = await получить<Коды>('/api/admin/integrations');
  const правка = можно(я, 'admin');
  const сводка = h('p', { class: 'тихо мелко' });
  const обновитьСводку = () => {
    сводка.textContent = коды.обновлено ? `Изменено: ${дата(коды.обновлено)} · ${коды.кем || '—'}` : 'Коды ещё не сохраняли.';
  };
  обновитьСводку();

  for (const с of СИСТЕМЫ) {
    const ид = 'код-' + с.ключ;
    const поле = h('input', { type: 'text', id: ид, autocomplete: 'off', spellcheck: 'false', placeholder: с.пример, disabled: !правка, maxlength: 500 });
    поле.value = коды[с.ключ] ? (с.ключ === 'google' ? `google${коды[с.ключ]}.html` : с.ключ === 'yandex' ? `yandex_${коды[с.ключ]}.html` : коды[с.ключ]) : '';
    const проверить = h('a', { class: 'кнопка', target: '_blank', rel: 'noopener', 'data-testid': 'проверить-' + с.ключ }, 'Проверить');
    const состояние = h('span', { class: 'метка' });
    const показатьСостояние = () => {
      const к = коды[с.ключ];
      проверить.hidden = !к;
      if (к) проверить.setAttribute('href', ФАЙЛ[с.ключ](к));
      состояние.className = 'метка' + (к ? ' хорошо' : '');
      состояние.textContent = к ? `файл: ${ФАЙЛ[с.ключ](к)}` : 'код не задан';
    };
    показатьСостояние();
    const форма = h('form', { class: 'форма', 'data-testid': 'форма-' + с.ключ, novalidate: true },
      h('div', { class: 'поле' }, h('label', { for: ид }, с.поле), поле),
      h('div', { class: 'панель' }, правка ? h('button', { type: 'submit', class: 'кнопка главная' }, 'Сохранить') : null, проверить, состояние));
    форма.addEventListener('submit', async (е) => {
      е.preventDefault();
      сообщение.textContent = '';
      try {
        const о = await отправить<Коды & { изменено: string[] }>('/api/admin/integrations', { [с.ключ]: поле.value });
        коды = { ...коды, google: о.google, yandex: о.yandex, bing: о.bing, обновлено: о.изменено.length ? Date.now() : коды.обновлено, кем: о.изменено.length ? я.email : коды.кем };
        поле.value = о[с.ключ] ? (с.ключ === 'google' ? `google${о[с.ключ]}.html` : с.ключ === 'yandex' ? `yandex_${о[с.ключ]}.html` : о[с.ключ]) : '';
        сообщение.textContent = о.изменено.length ? `${с.название}: ${о[с.ключ] ? 'код сохранён (в журнале действий). Нажмите «Проверить».' : 'код убран — файла больше нет.'}` : 'Без изменений.';
        показатьСостояние();
        обновитьСводку();
      } catch (о) {
        const код = (о as { код?: string }).код ?? '';
        сообщение.textContent = ОШИБКИ[код] ?? текстОшибки(о);
      }
    });
    куда.appendChild(h('section', { class: 'карта интеграция', 'data-testid': 'интеграция-' + с.ключ },
      h('h2', null, с.название),
      h('ol', null, с.шаги.map((шаг) => h('li', null, ...шаг))),
      форма));
  }

  куда.appendChild(h('section', { class: 'карта интеграция', 'data-testid': 'интеграция-sitemap' },
    h('h2', null, 'Файл Sitemap'),
    h('p', null, 'Список страниц сайта для поисковиков: ', ссылка(САЙТ + '/sitemap.xml', САЙТ + '/sitemap.xml'), ' (в robots.txt он тоже указан).'),
    h('ol', null,
      h('li', null, 'Google Search Console → ресурс aiustaz.pro → «Файлы Sitemap» → впишите ', h('code', null, 'sitemap.xml'), ' → «Отправить».'),
      h('li', null, 'Яндекс Вебмастер → «Индексирование» → «Файлы Sitemap» → ', h('code', null, САЙТ + '/sitemap.xml'), ' → «Добавить».'),
      h('li', null, 'Bing Webmaster → «Sitemaps» → «Submit sitemap» → тот же адрес.'))));
  куда.appendChild(сводка);
}
