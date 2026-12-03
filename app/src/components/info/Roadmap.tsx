/**
 * «Что уже есть / что дальше» — экран «О проекте».
 * Владелец 30.11.2026: «Обнови информацию о проекте. Уже много изменений было. Приложение уже делаем, через 2 недели
 * будет. Коран добавили.» — «Уже есть» по фактам docs/HANDOFF.md (время намаза и кибла, полный Коран, уроки и проверка
 * голосом в тестовом режиме, AI Ustaz, хадисы, зикры и дуа, 99 имён, намаз, када, закят, умра, Мусабака, 8 языков);
 * «Примерно через 2 недели» — приложения Android (Google Play) и iPhone (App Store) — единственный срок; «Дальше» —
 * «Слушатель» и уроки, без дат.
 * Вид — короткий путь из трёх вех (<ШагПути>): «есть» — изумрудный узел с галочкой, «примерно через 2 недели» —
 * текущий шаг (мягкое золото), «дальше» — впереди (тише).
 *
 * Контракт: <ЧтоЕстьЧтоБудет testID? />
 */
import { View } from 'react-native';
import { создатьСловарь, useСловарь } from '../../i18n';
import { useТема } from '../../theme';
import { Карточка } from '../Card';
import { Значок } from '../Icon';
import { Текст } from '../Text';
import { Пункты } from './Bullets';
import { УзелПути, ШагПути, type ВидУзла } from './Path';

const СЛОВАРЬ = создатьСловарь({
  ru: {
    заголовок: 'Что уже есть и что дальше',
    есть: 'Уже есть',
    есть1: 'время намаза для любого города мира, уведомления и направление киблы;',
    есть2: 'полный Коран из проверенной базы Tanzil: 7 чтецов, цвета таджвида, режим «Страницами», переводы смыслов;',
    есть3: 'уроки таджвида по методике «Муаллим сани» и проверка чтения голосом (тестовый режим);',
    есть4: 'AI Ustaz — ответы на вопросы только из проверенной базы;',
    есть5: 'хадисы из сборника аль-Бухари;',
    есть6: 'зикры и дуа с огласовками, 99 имён Аллаха;',
    есть7: 'учимся намазу, пропущенные намазы, закят, гид по умре и Состязание — состязание в знаниях;',
    есть8: '13 языков: русский, казахский, узбекский, английский, арабский, турецкий, индонезийский, урду, бенгальский, киргизский, татарский, азербайджанский и китайский.',
    скоро: 'Примерно через 2 недели',
    скоро1: 'приложения для Android (Google Play) и iPhone (App Store).',
    потом: 'Дальше',
    потом1: '«Слушатель» — для хафизов и тех, кто учит Коран наизусть;',
    потом2: 'новые уроки таджвида; проверка голосом выйдет из тестового режима, когда покажет себя надёжной.',
    сноска: 'Следующий шаг выходит, когда он готов и проверен.',
  },
  kk: {
    заголовок: 'Не бар және әрі қарай не болады',
    есть: 'Қазір бар',
    есть1: 'әлемнің кез келген қаласы үшін намаз уақыты, хабарландырулар және құбыла бағыты;',
    есть2: 'тексерілген Tanzil базасынан толық Құран: 7 қари, тәжуид түстері, «Беттер бойынша» режимі, мағына аудармалары;',
    есть3: '«Муғаллим сани» әдістемесі бойынша тәжуид сабақтары және оқуды дауыспен тексеру (сынақ режимі);',
    есть4: 'AI Ustaz — сұрақтарға тек тексерілген базадан жауап береді;',
    есть5: 'әл-Бұхари жинағынан хадистер;',
    есть6: 'харакаты қойылған зікірлер мен дұғалар, Алланың 99 есімі;',
    есть7: 'намаз оқып үйрену, қаза намаздар, зекет, умра нұсқаулығы және Білім жарысы — білім сайысы;',
    есть8: '13 тіл: орыс, қазақ, өзбек, ағылшын, араб, түрік, индонезия, урду, бенгал, қырғыз, татар, әзірбайжан және қытай.',
    скоро: 'Шамамен 2 аптадан кейін',
    скоро1: 'Android (Google Play) және iPhone (App Store) қосымшалары.',
    потом: 'Әрі қарай',
    потом1: '«Тыңдаушы» — хафиздер мен Құранды жатқа үйренетіндерге;',
    потом2: 'жаңа тәжуид сабақтары; дауыспен тексеру сенімді екенін көрсеткенде сынақ режимінен шығады.',
    сноска: 'Келесі қадам дайын және тексерілген кезде шығады.',
  },
  uz: {
    заголовок: 'Nima bor va keyin nima boʻladi',
    есть: 'Hozir bor',
    есть1: 'dunyoning istalgan shahri uchun namoz vaqti, bildirishnomalar va qibla yoʻnalishi;',
    есть2: 'tekshirilgan Tanzil bazasidan toʻliq Qurʼon: 7 qori, tajvid ranglari, «Sahifalab» rejimi, maʼnolar tarjimasi;',
    есть3: '«Muallimi soniy» uslubi boʻyicha tajvid darslari va oʻqishni ovoz bilan tekshirish (sinov rejimi);',
    есть4: 'AI Ustaz — savollarga faqat tekshirilgan bazadan javob beradi;',
    есть5: 'al-Buxoriy toʻplamidan hadislar;',
    есть6: 'harakatli zikrlar va duolar, Allohning 99 ismi;',
    есть7: 'namozni oʻrganish, qazo namozlar, zakot, umra boʻyicha qoʻllanma va Bilim bellashuvi — bilim bellashuvi;',
    есть8: '13 til: rus, qozoq, oʻzbek, ingliz, arab, turk, indonez, urdu, bengal, qirgʻiz, tatar, ozarbayjon va xitoy.',
    скоро: 'Taxminan 2 haftadan keyin',
    скоро1: 'Android (Google Play) va iPhone (App Store) uchun ilovalar.',
    потом: 'Keyin',
    потом1: '«Tinglovchi» — hofizlar va Qurʼonni yod olayotganlar uchun;',
    потом2: 'yangi tajvid darslari; ovoz bilan tekshirish ishonchli ekanini koʻrsatgach, sinov rejimidan chiqadi.',
    сноска: 'Keyingi qadam tayyor va tekshirilgan paytda chiqadi.',
  },
  en: {
    заголовок: 'What we have and what is next',
    есть: 'Available now',
    есть1: 'prayer times for any city in the world, notifications and the qibla direction;',
    есть2: 'the full Quran from the verified Tanzil database: 7 reciters, tajweed colours, the “Pages” mode, translations of the meanings;',
    есть3: 'tajweed lessons by the “Muallim Sani” method and a voice check of your reading (test mode);',
    есть4: 'AI Ustaz — answers only from a verified knowledge base;',
    есть5: 'hadith from the collection of al-Bukhari;',
    есть6: 'dhikr and duas with full vowel marks, the 99 Names of Allah;',
    есть7: 'learn salah, missed prayers, zakat, an Umrah guide and the Knowledge Contest;',
    есть8: '13 languages: Russian, Kazakh, Uzbek, English, Arabic, Turkish, Indonesian, Urdu, Bengali, Kyrgyz, Tatar, Azerbaijani and Chinese.',
    скоро: 'In about 2 weeks',
    скоро1: 'apps for Android (Google Play) and iPhone (App Store).',
    потом: 'Next',
    потом1: '“Listener” — for hafiz students and those memorising the Quran;',
    потом2: 'new tajweed lessons; the voice check leaves test mode once it proves reliable.',
    сноска: 'The next step ships when it is ready and checked.',
  },
}, 'components/info/Roadmap');

export function ЧтоЕстьЧтоБудет({ testID = 'главная-что-будет' }: { testID?: string }) {
  const т = useСловарь(СЛОВАРЬ);
  const { отступ, цвет } = useТема();
  const вехи: { заголовок: string; пункты: string[]; вид: ВидУзла }[] = [
    { заголовок: т('есть'), пункты: [т('есть1'), т('есть2'), т('есть3'), т('есть4'), т('есть5'), т('есть6'), т('есть7'), т('есть8')], вид: 'пройден' },
    { заголовок: т('скоро'), пункты: [т('скоро1')], вид: 'текущий' },
    { заголовок: т('потом'), пункты: [т('потом1'), т('потом2')], вид: 'скоро' },
  ];
  return (
    <Карточка testID={testID}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.s }}>
        <Значок имя="карта" размер={22} цвет={цвет.акцент} />
        <Текст вид="подзаголовок" стиль={{ flex: 1 }}>
          {т('заголовок')}
        </Текст>
      </View>
      <View style={{ paddingTop: отступ.xs }}>
        {вехи.map((в, i) => (
          <ШагПути
            key={в.заголовок}
            первый={i === 0}
            последний={i === вехи.length - 1}
            линия={i >= 1 ? 'тихая' : 'сплошная'}
            верхУзла={0}
            ширина={36}
            узел={<УзелПути вид={в.вид} размер={26} подложка={цвет.поверхность} значок={в.вид === 'пройден' ? 'галочка' : undefined} метка={в.вид === 'пройден' ? undefined : String(i + 1)} />}
          >
            <View style={{ gap: отступ.s, paddingTop: 2 }}>
              <Текст стиль={{ fontWeight: '600' }}>{в.заголовок}</Текст>
              <Пункты пункты={в.пункты} вид={в.вид === 'скоро' ? 'второй' : 'обычный'} />
            </View>
          </ШагПути>
        ))}
      </View>
      <Текст вид="мелкий">{т('сноска')}</Текст>
    </Карточка>
  );
}
