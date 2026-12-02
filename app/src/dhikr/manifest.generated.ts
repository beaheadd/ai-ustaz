// Создано tools/dhikr/build_dhikr.py — не править руками.
// Зикры (владелец 26.11.2026): арабский — дословно из «Хисн аль-муслим», HadeethEnc и Tanzil, текст — fetch dhikr/.
export const МАНИФЕСТ_ЗИКРОВ = { файл: 'dhikr/dhikr.adcdc64bfbef1cf0d3fe.json', sha256: 'adcdc64bfbef1cf0d3fee061be20087d5174e018f5dc789408e0a8ba04aea877', количество: 59 } as const;
// Хадисы-основания для листа ⓘ (владелец 02.12.2026) — дословно из HadeethEnc.com; kk — ru, tr/id/ur — en.
export const ХАДИСЫ_ЗИКРОВ = {
  ar: { файл: 'dhikr/hadith-ar.68335d6220d77f81a91b.json', sha256: '68335d6220d77f81a91b32c134f79f63bbb3a3cd0c38dea8a9f25baf0892a2aa' },
  ru: { файл: 'dhikr/hadith-ru.0ded954a3d4ce6cca5e8.json', sha256: '0ded954a3d4ce6cca5e8817d2bf5dc46bdc37068a419b56507b1bf677f8c6dea' },
  en: { файл: 'dhikr/hadith-en.d170fde6de61f9d2c798.json', sha256: 'd170fde6de61f9d2c798b1c24d80130c83df1d7526e6aa85d8af269e911c4f0d' },
  uz: { файл: 'dhikr/hadith-uz.f36b51699c73068c1b73.json', sha256: 'f36b51699c73068c1b73ef0d85df9055f36c88f3b2c57c26da31b54b72cc08b4' },
} as const;
