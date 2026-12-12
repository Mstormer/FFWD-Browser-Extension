import SafariServices
import AppKit

// Receives "Open in FFWD" from the Safari extension (browser.runtime.sendNativeMessage)
// and opens ffwd://open?url=…&t=… so FFWD continues from where the browser paused.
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
        var target = url
        if let t = (message["time"] as? NSNumber)?.doubleValue, t.isFinite, t > 0, t < 1e7 {
            var c = URLComponents()
            c.scheme = "ffwd"; c.host = "open"
            c.queryItems = [URLQueryItem(name: "url", value: url.absoluteString),
                            URLQueryItem(name: "t", value: String(format: "%.3f", t))]
            if let u = c.url { target = u }
        }
        NSWorkspace.shared.open([target], withApplicationAt: app, configuration: .init()) { app, error in
            reply(app != nil && error == nil)
        }
    }
}
