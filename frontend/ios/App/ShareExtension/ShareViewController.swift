import UIKit
import UniformTypeIdentifiers

/// Share Extension de BRUNO: copia fotos/videos al App Group, guarda enlaces/texto y abre la app
/// (com.brunocard.app://share). La app los recoge con BrunoShareTargetPlugin y los carga en el compositor.
class ShareViewController: UIViewController {
    let appGroupId = "group.com.brunocard.app"
    let urlScheme = "com.brunocard.app"
    let storageKey = "share-target-data"
    let maxItems = 10

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .clear
        guard let item = extensionContext?.inputItems.first as? NSExtensionItem,
              let attachments = item.attachments, !attachments.isEmpty else { finish(); return }
        Task { await handle(item: item, attachments: Array(attachments.prefix(maxItems))) }
    }

    private func handle(item: NSExtensionItem, attachments: [NSItemProvider]) async {
        var texts: [String] = []
        var files: [[String: Any]] = []
        let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroupId)?
            .appendingPathComponent("shared", isDirectory: true)
        if let dir = container {
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            pruneOld(in: dir)
        }
        for provider in attachments {
            let movie = UTType.movie.identifier, image = UTType.image.identifier
            if provider.hasItemConformingToTypeIdentifier(movie) || provider.hasItemConformingToTypeIdentifier(image) {
                let type = provider.hasItemConformingToTypeIdentifier(movie) ? movie : image
                if let dir = container, let copied = await copyFile(provider, type: type, into: dir) {
                    files.append(["uri": copied.path, "name": copied.lastPathComponent, "mimeType": mime(for: copied)])
                }
            } else if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
                if let url = await loadItem(provider, type: UTType.url.identifier) as? URL { texts.append(url.absoluteString) }
            } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
                if let text = await loadItem(provider, type: UTType.plainText.identifier) as? String { texts.append(text) }
            }
        }
        let title = item.attributedTitle?.string ?? ""
        if let body = item.attributedContentText?.string, !body.isEmpty, !texts.contains(body) { texts.insert(body, at: 0) }
        let payload: [String: Any] = ["title": title, "texts": texts, "files": files]
        let defaults = UserDefaults(suiteName: appGroupId)
        defaults?.set(payload, forKey: storageKey)
        defaults?.synchronize()
        await MainActor.run {
            self.openApp()
            self.finish()
        }
    }

    private func loadItem(_ provider: NSItemProvider, type: String) async -> NSSecureCoding? {
        await withCheckedContinuation { cont in
            provider.loadItem(forTypeIdentifier: type, options: nil) { item, _ in cont.resume(returning: item) }
        }
    }

    /// loadFileRepresentation entrega un archivo temporal que se borra al volver: se copia dentro del callback.
    private func copyFile(_ provider: NSItemProvider, type: String, into dir: URL) async -> URL? {
        await withCheckedContinuation { cont in
            provider.loadFileRepresentation(forTypeIdentifier: type) { url, _ in
                guard let url = url else { cont.resume(returning: nil); return }
                let dest = dir.appendingPathComponent("\(UUID().uuidString.prefix(8))-\(url.lastPathComponent)")
                try? FileManager.default.removeItem(at: dest)
                do { try FileManager.default.copyItem(at: url, to: dest); cont.resume(returning: dest) }
                catch { cont.resume(returning: nil) }
            }
        }
    }

    private func pruneOld(in dir: URL) {
        let limit = Date().addingTimeInterval(-24 * 60 * 60)
        let items = (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey])) ?? []
        for f in items {
            let date = (try? f.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? Date()
            if date < limit { try? FileManager.default.removeItem(at: f) }
        }
    }

    private func mime(for url: URL) -> String {
        UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
    }

    private func openApp() {
        guard let url = URL(string: "\(urlScheme)://share") else { return }
        var responder: UIResponder? = self
        let selector = #selector(UIApplication.open(_:options:completionHandler:))
        while let r = responder {
            if r.responds(to: selector) && !(r is UIViewController) {
                r.perform(selector, with: url, with: [:])
                return
            }
            responder = r.next
        }
    }

    private func finish() {
        extensionContext?.completeRequest(returningItems: [], completionHandler: nil)
    }
}
