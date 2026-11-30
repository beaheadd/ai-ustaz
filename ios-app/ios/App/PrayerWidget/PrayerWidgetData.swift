// AI Ustaz — виджет «Время намаза»: данные и расчёт ленты (только Foundation, без сети и без часов вне аргументов).
//
// Владелец 30.11.2026: «поставить время намаза, чтобы постоянно на экране блокировки выходил, как Sajda и другие».
// Время намаза считает веб-часть приложения (app/src/notify/widget.ts: официальные таблицы ДУМК/УМУз для KZ/UZ, расчёт для
// остальных) и через нативный модуль AiUstaz (App/AiUstazPlugin.swift) кладёт расписание на 30 дней в общий контейнер
// App Group. Виджет только читает этот файл — работает без интернета, координат не знает, никуда ничего не отправляет.
//
// Контракт файла (prayer-widget.v1.json, пишет app/src/notify/widget.ts данныеВиджета()):
//   { v: 1, lang, rtl, city, names: {fajr…isha}, labels: {title, next, open}, days: [{ d: 'ГГГГ-ММ-ДД', t: [6 моментов,
//     секунды UTC: fajr, sunrise, dhuhr, asr, maghrib, isha], hm: [6 строк местного времени места «05:59»] }] }
//   Подписи и названия — уже на языке приложения (словари в Swift не дублируются).
// Правила (как prayer/day.ts состояниеДня): восход — не намаз и «следующим» не бывает; после начала иши сетка — завтра;
// до фаджра и между восходом и зухром «текущего» нет. Без текста Корана, без рекламы и трекинга.
import Foundation

enum ОбщаяГруппа {
    /// = entitlements приложения и виджета (com.apple.security.application-groups) и App/AiUstazPlugin.swift.
    static let имя = "group.pro.aiustaz.app"
    static let файл = "prayer-widget.v1.json"

    static var адрес: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: имя)?.appendingPathComponent(файл)
    }

    static func прочитать() -> ДанныеВиджета? {
        guard let адрес = адрес, let байты = try? Data(contentsOf: адрес) else { return nil }
        return ДанныеВиджета.разобрать(байты)
    }
}

struct ДанныеВиджета: Decodable {
    struct Подписи: Decodable {
        let title: String
        let next: String
        let open: String
    }

    struct День: Decodable {
        let d: String
        let t: [Double]
        let hm: [String]
    }

    let v: Int
    let lang: String
    let rtl: Bool
    let city: String
    let names: [String: String]
    let labels: Подписи
    let days: [День]

    /// Порядок времён дня в t и hm.
    static let ключи = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"]
    static let восход = 1

    /// Кривой файл (не та версия, не 6 времён в дне) — nil: виджет покажет «Откройте AI Ustaz».
    static func разобрать(_ байты: Data) -> ДанныеВиджета? {
        guard let д = try? JSONDecoder().decode(ДанныеВиджета.self, from: байты), д.v == 1 else { return nil }
        let дни = д.days.filter { $0.t.count == 6 && $0.hm.count == 6 }
        guard !дни.isEmpty else { return nil }
        return ДанныеВиджета(v: д.v, lang: д.lang, rtl: д.rtl, city: д.city, names: д.names, labels: д.labels,
                             days: дни.sorted { $0.t[0] < $1.t[0] })
    }

    func название(_ индекс: Int) -> String {
        let ключ = ДанныеВиджета.ключи[индекс]
        return names[ключ] ?? ключ
    }
}

/// Что показать в момент «на»: сетка дня, текущий и следующий намаз.
struct Срез {
    struct Следующий {
        let индекс: Int
        let момент: Date
        let время: String
    }

    let день: ДанныеВиджета.День
    /// Индекс (0…5) времени, которое идёт сейчас, если оно в сетке и это намаз (не восход); иначе nil.
    let текущий: Int?
    let следующий: Следующий

    static func на(_ момент: Date, _ данные: ДанныеВиджета) -> Срез? {
        let с = момент.timeIntervalSince1970
        // Сетка — первый день, чья иша ещё не началась (после начала иши — завтрашний день, как на экране намаза).
        guard let индексДня = данные.days.firstIndex(where: { $0.t[5] > с }) else { return nil }
        let день = данные.days[индексДня]
        // Следующий намаз (без восхода) — в этом дне или в следующем.
        var следующий: Следующий?
        поиск: for д in данные.days[индексДня...] {
            for и in 0..<6 where и != ДанныеВиджета.восход && д.t[и] > с {
                следующий = Следующий(индекс: и, момент: Date(timeIntervalSince1970: д.t[и]), время: д.hm[и])
                break поиск
            }
        }
        guard let след = следующий else { return nil }
        let наступили = (0..<6).filter { день.t[$0] <= с }
        let последний = наступили.last
        let текущий = (последний == nil || последний == ДанныеВиджета.восход) ? nil : последний
        return Срез(день: день, текущий: текущий, следующий: след)
    }

    /// Моменты смены среза: сейчас и каждое время (с восходом) в ближайшие часы — не больше 14 записей ленты.
    static func моментыЛенты(от момент: Date, _ данные: ДанныеВиджета, часов: Double = 48) -> [Date] {
        let с = момент.timeIntervalSince1970
        let до = с + часов * 3600
        let впереди = данные.days.flatMap { $0.t }.filter { $0 > с && $0 <= до }.sorted()
        return [момент] + впереди.prefix(13).map { Date(timeIntervalSince1970: $0) }
    }
}
