/**
 * Города для SEO-страниц «Время намаза» (scripts/seo-pages.mjs) — какие города на каком языке и как они называются.
 *
 * Владелец 02.12.2026: «Да, начинай SEO с намаза и сур». Координаты, пояс и страна города берутся ТОЛЬКО из своих
 * данных приложения: места РК (src/prayer/places-kz.json, ДУМК/GeoNames), Узбекистана (places-uz.json) и мира
 * (app/public/prayer — GeoNames, tools/prayer/build_world.py). Здесь — только выбор городов и их названия на языках, у
 * которых своих названий мест в данных нет (ar, tr, id, ur, bn; en — привычное английское: Mecca, не Makkah).
 * Названия — черновик для редактора-носителя (как названия мест в приложении).
 *
 * Контракт:
 *   ГОРОДА_KZ, ГОРОДА_UZ — id мест списков РК и УЗ (крупные: города республиканского значения и областные центры;
 *     столица и центры вилоятов);
 *   МИР — { slug: { страна, en: имя GeoNames для поиска, имена: { язык: название } } } — город мира;
 *   ИМЕНА_KZ_UZ — названия мест РК/УЗ на en (и kk для мест УЗ, если есть страница kk);
 *   ГОРОДА_ЯЗЫКА — { язык: [slug…] } — порядок = порядок на странице языка (сначала свои крупные города).
 * slug — адрес страницы (/<язык>/namaz/<slug>); у мест РК/УЗ — их id в списке приложения.
 */

export const ГОРОДА_KZ = [
  'astana', 'almaty', 'shymkent', 'karaganda', 'aktobe', 'taraz', 'pavlodar', 'ust-kamenogorsk', 'semey', 'atyrau',
  'kostanay', 'kyzylorda', 'uralsk', 'petropavlovsk', 'aktau', 'turkestan', 'taldykorgan', 'kokshetau', 'zhezkazgan', 'konaev',
];
export const ГОРОДА_UZ = [
  'toshkent', 'samarqand', 'buxoro', 'andijon', 'fargona', 'namangan', 'navoiy', 'qarshi', 'nukus', 'termiz', 'urganch',
  'jizzax', 'guliston', 'nurafshon',
];

/** en для мест РК и УЗ, у которых есть страница en. */
export const ИМЕНА_KZ_UZ = {
  almaty: { en: 'Almaty' },
  astana: { en: 'Astana' },
  shymkent: { en: 'Shymkent' },
  toshkent: { en: 'Tashkent' },
  samarqand: { en: 'Samarkand' },
  buxoro: { en: 'Bukhara' },
};

/** Города мира: страна (ISO) и имя GeoNames (поле en шарда мира) — по ним берутся координаты и пояс. */
export const МИР = {
  mecca: { страна: 'SA', en: 'Makkah', имена: { ru: 'Мекка', kk: 'Мекке', uz: 'Makka', en: 'Mecca', ar: 'مكة المكرمة', tr: 'Mekke', id: 'Mekkah', ur: 'مکہ مکرمہ', bn: 'মক্কা' } },
  medina: { страна: 'SA', en: 'Madinah', имена: { ru: 'Медина', kk: 'Медина', uz: 'Madina', en: 'Medina', ar: 'المدينة المنورة', tr: 'Medine', id: 'Madinah', ur: 'مدینہ منورہ', bn: 'মদিনা' } },
  riyadh: { страна: 'SA', en: 'Riyadh', имена: { en: 'Riyadh', ar: 'الرياض' } },
  jeddah: { страна: 'SA', en: 'Jeddah', имена: { en: 'Jeddah', ar: 'جدة' } },
  dammam: { страна: 'SA', en: 'Dammam', имена: { ar: 'الدمام' } },
  taif: { страна: 'SA', en: 'Ta’if', имена: { ar: 'الطائف' } },
  istanbul: { страна: 'TR', en: 'Istanbul', имена: { ru: 'Стамбул', kk: 'Ыстамбұл', en: 'Istanbul', ar: 'إسطنبول', tr: 'İstanbul' } },
  ankara: { страна: 'TR', en: 'Ankara', имена: { tr: 'Ankara' } },
  izmir: { страна: 'TR', en: 'İzmir', имена: { tr: 'İzmir' } },
  bursa: { страна: 'TR', en: 'Bursa', имена: { tr: 'Bursa' } },
  antalya: { страна: 'TR', en: 'Antalya', имена: { tr: 'Antalya' } },
  konya: { страна: 'TR', en: 'Konya', имена: { tr: 'Konya' } },
  adana: { страна: 'TR', en: 'Adana', имена: { tr: 'Adana' } },
  gaziantep: { страна: 'TR', en: 'Gaziantep', имена: { tr: 'Gaziantep' } },
  sanliurfa: { страна: 'TR', en: 'Şanlıurfa', имена: { tr: 'Şanlıurfa' } },
  kayseri: { страна: 'TR', en: 'Kayseri', имена: { tr: 'Kayseri' } },
  diyarbakir: { страна: 'TR', en: 'Diyarbakır', имена: { tr: 'Diyarbakır' } },
  trabzon: { страна: 'TR', en: 'Trabzon', имена: { tr: 'Trabzon' } },
  samsun: { страна: 'TR', en: 'Samsun', имена: { tr: 'Samsun' } },
  erzurum: { страна: 'TR', en: 'Erzurum', имена: { tr: 'Erzurum' } },
  mersin: { страна: 'TR', en: 'Mersin', имена: { tr: 'Mersin' } },
  cairo: { страна: 'EG', en: 'Cairo', имена: { ru: 'Каир', en: 'Cairo', ar: 'القاهرة' } },
  alexandria: { страна: 'EG', en: 'Alexandria', имена: { ar: 'الإسكندرية' } },
  dubai: { страна: 'AE', en: 'Dubai', имена: { ru: 'Дубай', en: 'Dubai', ar: 'دبي' } },
  'abu-dhabi': { страна: 'AE', en: 'Abu Dhabi', имена: { en: 'Abu Dhabi', ar: 'أبوظبي' } },
  sharjah: { страна: 'AE', en: 'Sharjah', имена: { ar: 'الشارقة' } },
  doha: { страна: 'QA', en: 'Doha', имена: { en: 'Doha', ar: 'الدوحة' } },
  'kuwait-city': { страна: 'KW', en: 'Kuwait City', имена: { en: 'Kuwait City', ar: 'مدينة الكويت' } },
  manama: { страна: 'BH', en: 'Manama', имена: { ar: 'المنامة' } },
  muscat: { страна: 'OM', en: 'Muscat', имена: { ar: 'مسقط' } },
  london: { страна: 'GB', en: 'London', имена: { ru: 'Лондон', en: 'London' } },
  birmingham: { страна: 'GB', en: 'Birmingham', имена: { en: 'Birmingham' } },
  manchester: { страна: 'GB', en: 'Manchester', имена: { en: 'Manchester' } },
  'new-york': { страна: 'US', en: 'New York City', имена: { en: 'New York' } },
  toronto: { страна: 'CA', en: 'Toronto', имена: { en: 'Toronto' } },
  paris: { страна: 'FR', en: 'Paris', имена: { en: 'Paris' } },
  berlin: { страна: 'DE', en: 'Berlin', имена: { en: 'Berlin' } },
  'kuala-lumpur': { страна: 'MY', en: 'Kuala Lumpur', имена: { en: 'Kuala Lumpur' } },
  singapore: { страна: 'SG', en: 'Singapore', имена: { en: 'Singapore' } },
  jakarta: { страна: 'ID', en: 'Jakarta', имена: { en: 'Jakarta', id: 'Jakarta' } },
  surabaya: { страна: 'ID', en: 'Surabaya', имена: { id: 'Surabaya' } },
  bandung: { страна: 'ID', en: 'Bandung', имена: { id: 'Bandung' } },
  medan: { страна: 'ID', en: 'Medan', имена: { id: 'Medan' } },
  semarang: { страна: 'ID', en: 'Semarang', имена: { id: 'Semarang' } },
  makassar: { страна: 'ID', en: 'Makassar', имена: { id: 'Makassar' } },
  palembang: { страна: 'ID', en: 'Palembang', имена: { id: 'Palembang' } },
  yogyakarta: { страна: 'ID', en: 'Yogyakarta', имена: { id: 'Yogyakarta' } },
  'banda-aceh': { страна: 'ID', en: 'Banda Aceh', имена: { id: 'Banda Aceh' } },
  padang: { страна: 'ID', en: 'Padang', имена: { id: 'Padang' } },
  pekanbaru: { страна: 'ID', en: 'Pekanbaru', имена: { id: 'Pekanbaru' } },
  malang: { страна: 'ID', en: 'Malang', имена: { id: 'Malang' } },
  denpasar: { страна: 'ID', en: 'Denpasar', имена: { id: 'Denpasar' } },
  balikpapan: { страна: 'ID', en: 'Balikpapan', имена: { id: 'Balikpapan' } },
  bekasi: { страна: 'ID', en: 'Bekasi', имена: { id: 'Bekasi' } },
  karachi: { страна: 'PK', en: 'Karachi', имена: { en: 'Karachi', ur: 'کراچی' } },
  lahore: { страна: 'PK', en: 'Lahore', имена: { en: 'Lahore', ur: 'لاہور' } },
  islamabad: { страна: 'PK', en: 'Islamabad', имена: { ur: 'اسلام آباد' } },
  rawalpindi: { страна: 'PK', en: 'Rawalpindi', имена: { ur: 'راولپنڈی' } },
  faisalabad: { страна: 'PK', en: 'Faisalabad', имена: { ur: 'فیصل آباد' } },
  multan: { страна: 'PK', en: 'Multan', имена: { ur: 'ملتان' } },
  peshawar: { страна: 'PK', en: 'Peshawar', имена: { ur: 'پشاور' } },
  quetta: { страна: 'PK', en: 'Quetta', имена: { ur: 'کوئٹہ' } },
  hyderabad: { страна: 'PK', en: 'Hyderabad', имена: { ur: 'حیدرآباد' } },
  sialkot: { страна: 'PK', en: 'Sialkot', имена: { ur: 'سیالکوٹ' } },
  gujranwala: { страна: 'PK', en: 'Gujranwala', имена: { ur: 'گوجرانوالہ' } },
  dhaka: { страна: 'BD', en: 'Dhaka', имена: { en: 'Dhaka', bn: 'ঢাকা' } },
  chattogram: { страна: 'BD', en: 'Chattogram', имена: { bn: 'চট্টগ্রাম' } },
  khulna: { страна: 'BD', en: 'Khulna', имена: { bn: 'খুলনা' } },
  rajshahi: { страна: 'BD', en: 'Rajshahi', имена: { bn: 'রাজশাহী' } },
  sylhet: { страна: 'BD', en: 'Sylhet', имена: { bn: 'সিলেট' } },
  barishal: { страна: 'BD', en: 'Barishal', имена: { bn: 'বরিশাল' } },
  rangpur: { страна: 'BD', en: 'Rangpur', имена: { bn: 'রংপুর' } },
  mymensingh: { страна: 'BD', en: 'Mymensingh', имена: { bn: 'ময়মনসিংহ' } },
  comilla: { страна: 'BD', en: 'Comilla', имена: { bn: 'কুমিল্লা' } },
  narayanganj: { страна: 'BD', en: 'Narayanganj', имена: { bn: 'নারায়ণগঞ্জ' } },
  moscow: { страна: 'RU', en: 'Moscow', имена: { ru: 'Москва', en: 'Moscow' } },
  'saint-petersburg': { страна: 'RU', en: 'Saint Petersburg', имена: { ru: 'Санкт-Петербург' } },
  kazan: { страна: 'RU', en: 'Kazan', имена: { ru: 'Казань', en: 'Kazan' } },
  ufa: { страна: 'RU', en: 'Ufa', имена: { ru: 'Уфа' } },
  grozny: { страна: 'RU', en: 'Grozny', имена: { ru: 'Грозный' } },
  makhachkala: { страна: 'RU', en: 'Makhachkala', имена: { ru: 'Махачкала' } },
  bishkek: { страна: 'KG', en: 'Bishkek', имена: { ru: 'Бишкек', en: 'Bishkek' } },
  osh: { страна: 'KG', en: 'Osh', имена: { ru: 'Ош' } },
  dushanbe: { страна: 'TJ', en: 'Dushanbe', имена: { ru: 'Душанбе' } },
};

const СВЯТЫЕ = ['mecca', 'medina'];

export const ГОРОДА_ЯЗЫКА = {
  kk: [...ГОРОДА_KZ, ...СВЯТЫЕ, 'istanbul'],
  ru: [
    ...ГОРОДА_KZ, ...ГОРОДА_UZ,
    'moscow', 'saint-petersburg', 'kazan', 'ufa', 'grozny', 'makhachkala', 'bishkek', 'osh', 'dushanbe',
    ...СВЯТЫЕ, 'istanbul', 'cairo', 'dubai', 'london',
  ],
  uz: [...ГОРОДА_UZ, ...СВЯТЫЕ],
  en: [
    ...СВЯТЫЕ, 'riyadh', 'jeddah', 'istanbul', 'cairo', 'dubai', 'abu-dhabi', 'doha', 'kuwait-city', 'london',
    'birmingham', 'manchester', 'new-york', 'toronto', 'paris', 'berlin', 'kuala-lumpur', 'jakarta', 'singapore',
    'karachi', 'lahore', 'dhaka', 'almaty', 'astana', 'shymkent', 'toshkent', 'samarqand', 'buxoro', 'bishkek', 'moscow', 'kazan',
  ],
  ar: [...СВЯТЫЕ, 'riyadh', 'jeddah', 'dammam', 'taif', 'cairo', 'alexandria', 'dubai', 'abu-dhabi', 'sharjah', 'doha', 'kuwait-city', 'manama', 'muscat', 'istanbul'],
  tr: ['istanbul', 'ankara', 'izmir', 'bursa', 'antalya', 'konya', 'adana', 'gaziantep', 'sanliurfa', 'kayseri', 'diyarbakir', 'trabzon', 'samsun', 'erzurum', 'mersin', ...СВЯТЫЕ],
  id: ['jakarta', 'surabaya', 'bandung', 'medan', 'semarang', 'makassar', 'palembang', 'yogyakarta', 'banda-aceh', 'padang', 'pekanbaru', 'malang', 'denpasar', 'balikpapan', 'bekasi', ...СВЯТЫЕ],
  ur: ['karachi', 'lahore', 'islamabad', 'rawalpindi', 'faisalabad', 'multan', 'peshawar', 'quetta', 'hyderabad', 'sialkot', 'gujranwala', ...СВЯТЫЕ],
  bn: ['dhaka', 'chattogram', 'khulna', 'rajshahi', 'sylhet', 'barishal', 'rangpur', 'mymensingh', 'comilla', 'narayanganj', ...СВЯТЫЕ],
};
