import SafariServices
import AppKit

final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        func reply(_ ok: Bool) {
            let item = NSExtensionItem()
            item.userInfo = [SFExtensionMessageKey: ["ok": ok]]
            context.completeRequest(returningItems: [item])
        }
        guard let item = context.inputItems.first as? NSExtensionItem,
              let message = item.userInfo?[SFExtensionMessageKey] as? [String: Any],
              let raw = message["url"] as? String, let url = URL(string: raw),
              ["https", "http"].contains(url.scheme?.lowercased() ?? ""),
              url.host?.isEmpty == false, url.user == nil, url.password == nil,
              let app = NSWorkspace.shared.urlForApplication(withBundleIdentifier: "com.amplifyinteractions.ffwd")
        else { reply(false); return }
        NSWorkspace.shared.open([url], withApplicationAt: app, configuration: .init()) { app, error in
            reply(app != nil && error == nil)
        }
    }
}
