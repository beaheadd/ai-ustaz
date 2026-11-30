// Источник: @capacitor/cli@8.6.2 assets/ios-spm-template.tar.gz App/App/SceneDelegate.swift (MIT; `npx cap add ios`). Изменено (владелец 30.11.2026
// «оболочка + нативное»): корневой экран — свой ViewController (ViewController.swift) вместо CAPBridgeViewController;
// владелец 30.11.2026 (виджет «Время намаза»): нажатие на виджет — aiustaz://home → главная страница приложения.
import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = ViewController() // ViewController.swift: CAPBridgeViewController + фон дизайна A
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        // Виджет (aiustaz://home): при холодном запуске страница и так открывается на главной; здесь — уже открытое приложение.
        if URLContexts.contains(where: { $0.url.scheme == "aiustaz" }) {
            (window?.rootViewController as? ViewController)?.открытьГлавную()
        }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
