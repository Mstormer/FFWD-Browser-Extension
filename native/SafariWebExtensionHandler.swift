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
        var items = [URLQueryItem(name: "url", value: url.absoluteString)]
        if let t = (message["time"] as? NSNumber)?.doubleValue, t.isFinite, t > 0, t < 1e7 { items.append(URLQueryItem(name: "t", value: String(format: "%.3f", t))) }
        if let r = (message["rate"] as? NSNumber)?.doubleValue, r.isFinite, r > 0, r < 17 { items.append(URLQueryItem(name: "r", value: String(format: "%g", r))) }   // the browser's speed, 1x too
        if let n = (message["title"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), !n.isEmpty {
            items.append(URLQueryItem(name: "title", value: String(n.prefix(300)).filter { !$0.isASCII || $0.asciiValue! >= 32 }))   // the page's title, as FFWD's name for it
        }
        if let p = message["page"] as? String, let page = URL(string: p), ["https", "http"].contains(page.scheme?.lowercased() ?? ""),
           page.host?.isEmpty == false, page.user == nil, page.password == nil {
            items.append(URLQueryItem(name: "page", value: page.absoluteString))   // url is a stream that expires; this is the page it came from
        }
        if items.count > 1 {
            var c = URLComponents()
            c.scheme = "ffwd"; c.host = "open"; c.queryItems = items
            if let u = c.url { target = u }
        }
        NSWorkspace.shared.open([target], withApplicationAt: app, configuration: .init()) { app, error in
            reply(app != nil && error == nil)
        }
    }
}
