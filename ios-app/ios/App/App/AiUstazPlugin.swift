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
//   appleSignIn({ nonce }) → { identityToken, authorizationCode } — вход через Apple прямо в приложении (владелец
//     03.12.2026: «Сейчас приложение айфона вход работает через Apple? Можно заходить именно в приложение айфона?»; с 1.0.3,
//     вызов из app/src/account/apple.ts войтиЧерезAppleВПриложении). Системный лист Sign in with Apple
//     (ASAuthorizationAppleIDProvider, только scope email — без имени). nonce — одноразовая строка сервера
//     (POST /api/account/apple/nonce, 32–64 знака [A-Za-z0-9_-]); в запрос Apple кладём sha256 hex (строчные) от неё —
//     Apple возвращает это значение в claim nonce токена, server/account.py при native: true сверяет его с sha256 выданного
//     (на сайте Apple JS кладёт nonce как есть). identityToken — JWT (aud = bundle ID pro.aiustaz.app), authorizationCode —
//     строка (может быть пустой; серверу не нужен). Отказ: bad-nonce; busy — лист уже открыт; canceled — человек закрыл
//     лист (экран молчит); failed — прочее (нет права Sign in with Apple в подписи, нет Apple ID на устройстве, сеть).
//     Только AuthenticationServices и CryptoKit (системные), без сторонних пакетов. Нужно право
//     com.apple.developer.applesignin (App.entitlements) и возможность Sign in with Apple у App ID (ios-app/store/asc_ids.py).
// Ничего не отправляет в сеть, кроме системного входа Apple; координат в расписании нет (только моменты, время строкой,
// город и подписи).
import AuthenticationServices
import Capacitor
import CryptoKit
import Foundation
import UIKit
import WidgetKit

@objc(AiUstazPlugin)
public class AiUstazPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AiUstazPlugin"
    public let jsName = "AiUstaz"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "writeWidget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sounds", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appleSignIn", returnType: CAPPluginReturnPromise)
    ]

    static let группа = "group.pro.aiustaz.app"
    static let файлВиджета = "prayer-widget.v1.json"
    static let пределБайт = 256_000

    // Вход через Apple: открытый вызов и контроллер (держим до ответа делегата; трогаем только на главном потоке).
    private var вызовApple: CAPPluginCall?
    private var контроллерApple: ASAuthorizationController?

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

    @objc func appleSignIn(_ call: CAPPluginCall) {
        guard let nonce = call.getString("nonce"),
              nonce.range(of: "^[A-Za-z0-9_-]{32,64}$", options: .regularExpression) != nil else {
            call.reject("bad-nonce", "bad-nonce")
            return
        }
        // Методы модуля Capacitor вызывает не на главном потоке, а лист Apple — интерфейс.
        DispatchQueue.main.async {
            if self.вызовApple != nil {
                call.reject("busy", "busy")
                return
            }
            let запрос = ASAuthorizationAppleIDProvider().createRequest()
            запрос.requestedScopes = [.email]
            запрос.nonce = AiUstazPlugin.sha256(nonce)
            let контроллер = ASAuthorizationController(authorizationRequests: [запрос])
            контроллер.delegate = self
            контроллер.presentationContextProvider = self
            self.вызовApple = call
            self.контроллерApple = контроллер
            контроллер.performRequests()
        }
    }

    /// sha256 от строки UTF-8 — 64 строчных hex-знака (как hashlib.sha256(...).hexdigest() в server/account.py).
    static func sha256(_ строка: String) -> String {
        SHA256.hash(data: Data(строка.utf8)).map { String(format: "%02x", $0) }.joined()
    }

    /// Забрать открытый вызов входа Apple (один раз) и отпустить контроллер.
    private func забратьВызовApple() -> CAPPluginCall? {
        let вызов = вызовApple
        вызовApple = nil
        контроллерApple = nil
        return вызов
    }
}

// MARK: - Sign in with Apple: ответ системного листа (делегат вызывается на главном потоке)
extension AiUstazPlugin: ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public func authorizationController(controller: ASAuthorizationController,
                                        didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let вызов = забратьВызовApple() else { return }
        guard let данные = authorization.credential as? ASAuthorizationAppleIDCredential,
              let байтыТокена = данные.identityToken,
              let токен = String(data: байтыТокена, encoding: .utf8) else {
            вызов.reject("failed", "failed")
            return
        }
        var код = ""
        if let байтыКода = данные.authorizationCode, let строка = String(data: байтыКода, encoding: .utf8) {
            код = строка
        }
        вызов.resolve(["identityToken": токен, "authorizationCode": код])
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        guard let вызов = забратьВызовApple() else { return }
        if let ошибка = error as? ASAuthorizationError, ошибка.code == .canceled {
            вызов.reject("canceled", "canceled") // человек закрыл лист — экран ничего не показывает
            return
        }
        вызов.reject("failed", "failed")
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        if let окно = bridge?.viewController?.view.window {
            return окно
        }
        let сцены = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        if let окно = сцены.flatMap({ $0.windows }).first(where: { $0.isKeyWindow }) ?? сцены.first?.windows.first {
            return окно
        }
        return ASPresentationAnchor()
    }
}
