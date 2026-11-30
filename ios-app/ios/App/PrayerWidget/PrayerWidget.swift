// AI Ustaz — виджет «Время намаза» (WidgetKit, SwiftUI): экран блокировки и рабочий стол iPhone и iPad.
//
// Владелец 30.11.2026: «поставить время намаза, чтобы постоянно на экране блокировки выходил, как Sajda и другие».
//   экран блокировки: accessoryInline («Аср 14:29»), accessoryRectangular (ближайший намаз, время, обратный отсчёт, город),
//                     accessoryCircular (название и время);
//   рабочий стол:     systemSmall (следующий намаз и отсчёт), systemMedium (5 намазов дня и восход, текущий выделен).
// Данные — файл расписания на 30 дней в App Group (PrayerWidgetData.swift); без интернета, без координат, без текста
// Корана, без рекламы и трекинга. Нажатие — открывает приложение на главной (aiustaz://home → SceneDelegate.swift).
// Отсчёт — Text(timerInterval:) «1:23:45»: цифры без слов, поэтому язык телефона не спорит с языком приложения.
// Цвета — дизайн A (как App/ViewController.swift): светлая #F5EFE2, тёмная #121715, акцент #0F4C45 / #5FB3A1.
import SwiftUI
import UIKit
import WidgetKit

struct Запись: TimelineEntry {
    let date: Date
    let данные: ДанныеВиджета?
    let срез: Срез?
}

struct Поставщик: TimelineProvider {
    func placeholder(in context: Context) -> Запись {
        Запись(date: Date(), данные: nil, срез: nil)
    }

    func getSnapshot(in context: Context, completion: @escaping (Запись) -> Void) {
        let сейчас = Date()
        let данные = ОбщаяГруппа.прочитать()
        completion(Запись(date: сейчас, данные: данные, срез: данные.flatMap { Срез.на(сейчас, $0) }))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Запись>) -> Void) {
        let сейчас = Date()
        guard let данные = ОбщаяГруппа.прочитать() else {
            // Приложение ещё не записало расписание (не открывали, нет города) — заглянуть позже; запись приложения
            // сама перезагружает ленту (WidgetCenter.reloadAllTimelines).
            completion(Timeline(entries: [Запись(date: сейчас, данные: nil, срез: nil)], policy: .after(сейчас.addingTimeInterval(3600))))
            return
        }
        let записи = Срез.моментыЛенты(от: сейчас, данные).map { Запись(date: $0, данные: данные, срез: Срез.на($0, данные)) }
        // 30 дней кончились — «Откройте AI Ustaz»; иначе после последней записи лента строится заново из того же файла.
        let политика: TimelineReloadPolicy = записи.last?.срез == nil ? .after(сейчас.addingTimeInterval(6 * 3600)) : .atEnd
        completion(Timeline(entries: записи, policy: политика))
    }
}

enum Цвета {
    static let фон = Color(UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(red: 0x12 / 255.0, green: 0x17 / 255.0, blue: 0x15 / 255.0, alpha: 1)
        : UIColor(red: 0xF5 / 255.0, green: 0xEF / 255.0, blue: 0xE2 / 255.0, alpha: 1) })
    static let акцент = Color(UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(red: 0x5F / 255.0, green: 0xB3 / 255.0, blue: 0xA1 / 255.0, alpha: 1)
        : UIColor(red: 0x0F / 255.0, green: 0x4C / 255.0, blue: 0x45 / 255.0, alpha: 1) })
    static let текст = Color(UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(red: 0xEE / 255.0, green: 0xEA / 255.0, blue: 0xDF / 255.0, alpha: 1)
        : UIColor(red: 0x1C / 255.0, green: 0x22 / 255.0, blue: 0x20 / 255.0, alpha: 1) })
}

extension View {
    /// iOS 17+ требует containerBackground (иначе вместо виджета — просьба обновить его); на iOS 16 — свой фон и отступ.
    @ViewBuilder
    func фонВиджета(_ цвет: Color, отступ: Bool) -> some View {
        if #available(iOSApplicationExtension 17.0, *) {
            containerBackground(for: .widget) { цвет }
        } else if отступ {
            padding().background(цвет)
        } else {
            self
        }
    }
}

struct ВидВиджета: View {
    @Environment(\.widgetFamily) private var семейство
    let запись: Запись

    var body: some View {
        содержимое
            .environment(\.layoutDirection, запись.данные?.rtl == true ? .rightToLeft : .leftToRight)
            .widgetURL(URL(string: "aiustaz://home"))
    }

    @ViewBuilder
    private var содержимое: some View {
        switch семейство {
        case .accessoryInline:
            строка.фонВиджета(.clear, отступ: false)
        case .accessoryCircular:
            круг.фонВиджета(.clear, отступ: false)
        case .accessoryRectangular:
            прямоугольник.фонВиджета(.clear, отступ: false)
        case .systemMedium:
            средний.фонВиджета(Цвета.фон, отступ: true)
        default:
            малый.фонВиджета(Цвета.фон, отступ: true)
        }
    }

    private var открыть: String { запись.данные?.labels.open ?? "AI Ustaz" }

    private func название(_ с: Срез) -> String { запись.данные?.название(с.следующий.индекс) ?? "" }

    private func отсчёт(_ с: Срез) -> Text {
        Text(timerInterval: запись.date...max(запись.date, с.следующий.момент), countsDown: true)
    }

    // ── экран блокировки ──
    private var строка: some View {
        Group {
            if let с = запись.срез {
                Text(verbatim: "\(название(с)) \(с.следующий.время)")
            } else {
                Text(открыть)
            }
        }
    }

    private var круг: some View {
        ZStack {
            AccessoryWidgetBackground()
            if let с = запись.срез {
                VStack(spacing: 0) {
                    Text(название(с)).font(.system(size: 11, weight: .medium)).lineLimit(1).minimumScaleFactor(0.5)
                    Text(с.следующий.время).font(.system(size: 15, weight: .semibold)).monospacedDigit().minimumScaleFactor(0.6)
                }
                .padding(3)
            } else {
                Text("AI").font(.system(size: 14, weight: .semibold))
            }
        }
    }

    private var прямоугольник: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let с = запись.срез {
                HStack(spacing: 4) {
                    Text(название(с)).font(.headline).lineLimit(1)
                    Spacer(minLength: 2)
                    Text(с.следующий.время).font(.headline).monospacedDigit()
                }
                отсчёт(с).font(.body).monospacedDigit().lineLimit(1)
                Text(запись.данные?.city ?? "").font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            } else {
                Text("AI Ustaz").font(.headline)
                Text(открыть).font(.caption).lineLimit(2)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // ── рабочий стол ──
    private var главноеСледующее: some View {
        VStack(alignment: .leading, spacing: 2) {
            if let с = запись.срез {
                Text(запись.данные?.labels.next ?? "").font(.caption).foregroundStyle(Цвета.текст.opacity(0.7)).lineLimit(1)
                Text(название(с)).font(.title3.weight(.semibold)).foregroundStyle(Цвета.акцент).lineLimit(1).minimumScaleFactor(0.6)
                Text(с.следующий.время).font(.system(size: 30, weight: .bold)).monospacedDigit().foregroundStyle(Цвета.текст)
                отсчёт(с).font(.callout).monospacedDigit().foregroundStyle(Цвета.текст.opacity(0.8)).lineLimit(1)
                Spacer(minLength: 0)
                Text(запись.данные?.city ?? "").font(.caption2).foregroundStyle(Цвета.текст.opacity(0.6)).lineLimit(1)
            } else {
                Text("AI Ustaz").font(.headline).foregroundStyle(Цвета.акцент)
                Spacer(minLength: 0)
                Text(открыть).font(.caption).foregroundStyle(Цвета.текст).lineLimit(3)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private var малый: some View { главноеСледующее }

    private var средний: some View {
        HStack(alignment: .top, spacing: 12) {
            главноеСледующее
            if let с = запись.срез, let данные = запись.данные {
                VStack(spacing: 1) {
                    ForEach(0..<6, id: \.self) { и in
                        строкаДня(и, с, данные)
                    }
                }
                .frame(maxWidth: .infinity)
            }
        }
    }

    private func строкаДня(_ и: Int, _ с: Срез, _ данные: ДанныеВиджета) -> some View {
        let восход = и == ДанныеВиджета.восход
        let текущий = с.текущий == и
        return HStack(spacing: 4) {
            Text(данные.название(и)).lineLimit(1).minimumScaleFactor(0.7)
            Spacer(minLength: 2)
            Text(с.день.hm[и]).monospacedDigit()
        }
        .font(восход ? Font.caption2 : Font.caption.weight(текущий ? .bold : .regular))
        .foregroundStyle(текущий ? Color.white : Цвета.текст.opacity(восход ? 0.6 : 1))
        .padding(.horizontal, 6)
        .padding(.vertical, 1.5)
        .background(RoundedRectangle(cornerRadius: 6).fill(текущий ? Цвета.акцент : Color.clear))
    }
}

struct ВремяНамаза: Widget {
    let kind = "pro.aiustaz.app.prayer-times"

    var body: some WidgetConfiguration {
        // Подписи галереи — на языке приложения из того же файла (до первой записи — нейтрально «AI Ustaz»).
        let подписи = ОбщаяГруппа.прочитать()?.labels
        return StaticConfiguration(kind: kind, provider: Поставщик()) { запись in
            ВидВиджета(запись: запись)
        }
        .configurationDisplayName(подписи?.title ?? "AI Ustaz")
        .description("AI Ustaz")
        .supportedFamilies([.accessoryInline, .accessoryCircular, .accessoryRectangular, .systemSmall, .systemMedium])
    }
}

@main
struct ВиджетыAIUstaz: WidgetBundle {
    var body: some Widget {
        ВремяНамаза()
    }
}
