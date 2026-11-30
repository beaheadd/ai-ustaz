// AI Ustaz для iPhone — свой маленький нативный модуль «AiUstaz» (Capacitor 8, локальный плагин без пакета npm).
//
// Владелец 30.11.2026: «поставить время намаза, чтобы постоянно на экране блокировки выходил, как Sajda» — виджет
// PrayerWidget (ios-app/ios/App/PrayerWidget/) и «уведомление нужно, чтобы пользователь выбрал: азан или другое» —
// звуки уведомлений «Азан», «Такбир», «Обычный звук» (уточнение владельца 30.11.2026). Записи азана и такбира — живой
// муэдзин с открытой лицензией (content/sounds/sources.json); в пакет их кладёт фаза сборки «Copy notification sounds».
// Синтез азана нельзя.
// Регистрация — ViewController.capacitorDidLoad() (bridge.registerPluginInstance): мост вставляет
// window.Capacitor.Plugins.AiUstaz до загрузки страницы; старые сборки модуля не знают — веб-часть сначала проверяет
// естьМодуль('AiUstaz') (app/src/native/iosShell.ts).
//
// Контракт (вызовы из app/src/notify/widget.ts и app/src/notify/localPlan.ts):
//   writeWidget({ json }) → { ok: true } — расписание на 30 дней (строка JSON-объекта ≤ 256 КБ) в файл
//     group.pro.aiustaz.app/prayer-widget.v1.json (защита «до первой разблокировки» — виджет экрана блокировки читает
//     его и при заблокированном телефоне), затем WidgetCenter.reloadAllTimelines(). Отказ: bad-json, no-group, write-failed.
//   sounds() → { azan: 'namaz-azan.caf' | 'namaz-azan.wav' | '', takbir: 'namaz-takbir.caf' | 'namaz-takbir.wav' | '' } —
//     какие записи есть в этой сборке (корень пакета; звук уведомления iOS — не длиннее 30 с). Нет — варианты скрыты.
// Ничего не отправляет в сеть; координат в расписании нет (только моменты, время строкой, город и подписи).
import Capacitor
import Foundation
import WidgetKit

@objc(AiUstazPlugin)
public class AiUstazPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AiUstazPlugin"
    public let jsName = "AiUstaz"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "writeWidget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sounds", returnType: CAPPluginReturnPromise)
    ]

    static let группа = "group.pro.aiustaz.app"
    static let файлВиджета = "prayer-widget.v1.json"
    static let пределБайт = 256_000

    @objc func writeWidget(_ call: CAPPluginCall) {
        guard let строка = call.getString("json"), let байты = строка.data(using: .utf8), байты.count <= AiUstazPlugin.пределБайт,
              (try? JSONSerialization.jsonObject(with: байты)) is [String: Any] else {
            call.reject("bad-json")
            return
        }
        guard let папка = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: AiUstazPlugin.группа) else {
            call.reject("no-group") // нет App Group в подписи сборки (ios-app/README.md, виджет)
            return
        }
        do {
            try байты.write(to: папка.appendingPathComponent(AiUstazPlugin.файлВиджета),
                            options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } catch {
            call.reject("write-failed")
            return
        }
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve(["ok": true])
    }

    @objc func sounds(_ call: CAPPluginCall) {
        func есть(_ имя: String, _ расширение: String) -> String? {
            Bundle.main.url(forResource: имя, withExtension: расширение) != nil ? "\(имя).\(расширение)" : nil
        }
        let азан: String = есть("namaz-azan", "caf") ?? есть("namaz-azan", "wav") ?? ""
        let такбир: String = есть("namaz-takbir", "caf") ?? есть("namaz-takbir", "wav") ?? ""
        call.resolve(["azan": азан, "takbir": такбир])
    }
}
