// AI Ustaz для iPhone — главный экран: WKWebView Capacitor с сайтом https://aiustaz.pro/ (ios-app/capacitor.config.json).
//
// Решение владельца 30.11.2026: приложение для iPhone — «оболочка + нативное» (наш сайт внутри приложения и настоящие
// функции iPhone: локальные уведомления о намазе, тактильный отклик, «Поделиться»; см. ios-app/README.md).
// Здесь только фон до первой отрисовки страницы — цвета дизайна A (светлая #F5EFE2, тёмная #121715 — как фон до загрузки
// в app/public/index.html), чтобы между заставкой и страницей не мелькал белый экран. Остальное делает Capacitor
// (CAPBridgeViewController): App-Bound Domains, чужие адреса — в Safari, разрешения микрофона и датчиков движения.
// Свой модуль AiUstaz (AiUstazPlugin.swift: расписание для виджета «Время намаза», звуки уведомлений) регистрируется
// здесь, до загрузки страницы — мост сразу знает window.Capacitor.Plugins.AiUstaz (владелец 30.11.2026, виджет).
// Контракт: SceneDelegate ставит ViewController() корневым экраном окна; открытьГлавную() — нажатие на виджет при уже
// открытом приложении (aiustaz://home): страница переходит на главную (#/ — app/src/engine/routes.ts изХэша → главная).
import UIKit
import Capacitor
import WebKit

class ViewController: CAPBridgeViewController {
    private static let фон = UIColor { черты in
        черты.userInterfaceStyle == .dark
            ? UIColor(red: 0x12 / 255.0, green: 0x17 / 255.0, blue: 0x15 / 255.0, alpha: 1)
            : UIColor(red: 0xF5 / 255.0, green: 0xEF / 255.0, blue: 0xE2 / 255.0, alpha: 1)
    }

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(AiUstazPlugin())
        view.backgroundColor = ViewController.фон
        webView?.backgroundColor = ViewController.фон
        webView?.scrollView.backgroundColor = ViewController.фон
    }

    func открытьГлавную() {
        webView?.evaluateJavaScript("if (location.hash && location.hash !== '#/' && location.hash !== '#') location.hash = '#/';", completionHandler: nil)
    }
}
