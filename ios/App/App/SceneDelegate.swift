import UIKit
import Capacitor
import WebKit

/// The game's own web view: tells the page which version of the app it runs in, as it starts (src/update.js), so the update
/// window works whichever plugins the build has.
class GameViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        guard let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String,
              version.range(of: "^[0-9.]{1,32}$", options: .regularExpression) != nil else { return }
        let script = WKUserScript(source: "window.ECHO_APP_VERSION = '\(version)';", injectionTime: .atDocumentStart, forMainFrameOnly: true)
        webView?.configuration.userContentController.addUserScript(script)
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = GameViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
