# Installing the FFWD browser extension

This file is the reference for FFWD's Settings › Add-ons page. Every path below is relative to the root of this repository unless it starts with `~`.

## Build

```bash
python3 build.py              # Firefox, Chrome and Safari web-extension folders and zips
bash native/build-safari.sh   # Safari app wrapper (needs /Applications/Xcode.app; no Xcode UI opens)
```

| Output | What it is |
| --- | --- |
| `build/Firefox.zip`, `build/Firefox/` | Firefox, Manifest V2, add-on ID `vsc-feeds@ericlouw.local`, Firefox 142 or later |
| `build/Chrome.zip`, `build/Chrome/` | Chrome, Manifest V3, fixed extension ID `icfbghdedlfaeogfbjflhgoibpfninje` (pinned by `key` in its manifest) |
| `build/Safari/` | Safari web-extension resources (input to the packager) |
| `build/Safari-App/FFWD Extension.app` | Safari app wrapper with the extension inside, ad-hoc signed. Not committed |

## The helper (Firefox and Chrome)

"Open in FFWD" needs a small native helper. It copies `native/host.py` to
`~/Library/Application Support/FFWD Browser Bridge/host.py` and writes a manifest named
`com.amplifyinteractions.ffwd.json` for each browser. It asks nothing, so the Add-ons page can run it directly:

```bash
bash native/Install.command --firefox   # ~/Library/Application Support/Mozilla/NativeMessagingHosts/
bash native/Install.command --chrome    # ~/Library/Application Support/Google/Chrome/NativeMessagingHosts/
bash native/Install.command --all       # both
```

With no flags it installs Firefox, plus Chrome if `/Applications/Google Chrome.app` exists. An unknown flag exits with status 1 and prints usage. Running it again is safe: it overwrites the same files. The helper needs `/usr/bin/python3` (Apple's command line tools). Speed controls work without the helper.

To check if it's installed, look for the manifest file in the folder named above. To uninstall it, move the manifest and the `FFWD Browser Bridge` folder to the Trash.

## Firefox

1. Run `bash native/Install.command --firefox`.
2. Load the extension:
   - **For testing (now):** open `about:debugging#/runtime/this-firefox` and choose **Load Temporary Add-on…**, then `build/Firefox.zip`. Firefox removes it when it quits.
   - **Permanently:** Firefox release builds only install signed add-ons. Sign `build/Firefox.zip` at addons.mozilla.org (listed, or unlisted for self-distribution, e.g. `web-ext sign --channel=unlisted`) and have the page open the signed `.xpi` in Firefox (`open -a Firefox file.xpi`), which shows Firefox's own install prompt. **Not done yet:** this needs the owner's AMO account.

The page can't open `about:` URLs from outside Firefox, so it should tell the user what to click.

## Chrome (and Chromium browsers using Chrome's folder)

1. Run `bash native/Install.command --chrome`. It registers `chrome-extension://icfbghdedlfaeogfbjflhgoibpfninje/`, so no ID needs to be entered.
2. Load the extension: open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select the `build/Chrome` folder (unzipped). Because of the `key` in the manifest, the ID is always `icfbghdedlfaeogfbjflhgoibpfninje`, whatever folder it's loaded from.
3. The page can open Chrome with `open -a "Google Chrome" "chrome://extensions"`. Chrome may refuse `chrome://` URLs from the command line, so show the address as text as well.

The matching private key is kept out of the repository (in the side-session notes folder as `ffwd-chrome-extension-key.pem`). It's only needed to pack a `.crx` yourself; the Chrome Web Store uses its own key, and a store listing would get a different ID. If that happens, change `CHROME_ID` in `native/Install.command`.

Other Chromium browsers (Brave, Edge, Arc) read native-messaging manifests from their own folders; only Chrome's is written today.

## Safari

Safari doesn't use `Install.command`. Its helper is the app extension itself: `native/SafariWebExtensionHandler.swift` gets the URL, time, speed and title and opens `ffwd://open?url=…&t=…&r=…&title=…` in FFWD (bundle ID `com.amplifyinteractions.ffwd`).

1. Run `python3 build.py`, then `bash native/build-safari.sh`. This makes `build/Safari-App/FFWD Extension.app` (app ID `com.amplifyinteractions.ffwd.extension`, extension ID `com.amplifyinteractions.ffwd.extension.Extension`, macOS 14.2 or later). `xcodebuild` builds it here without opening Xcode.
2. Copy the app to `/Applications` and open it once, so macOS registers the extension.
3. In Safari, go to **Settings › Extensions** and turn on **FFWD**, then allow it on websites.

**What's left for Safari:**
- The app is **ad-hoc signed**. Safari only shows ad-hoc extensions after **Develop › Allow Unsigned Extensions** is turned on (Settings › Advanced › Show features for web developers). Safari turns that off each time it quits.
- A permanent install needs a **Developer ID** (or Mac App Store) signature with the owner's Apple Developer team, plus notarization:
  ```bash
  CODE_SIGN_IDENTITY="Developer ID Application: …" DEVELOPMENT_TEAM=XXXXXXXXXX bash native/build-safari.sh
  xcrun notarytool submit "build/Safari-App/FFWD Extension.app.zip" --keychain-profile … --wait
  xcrun stapler staple "build/Safari-App/FFWD Extension.app"
  ```
  (zip the app with `ditto -c -k --keepParent` before submitting). The app extension needs the App Sandbox entitlement that the generated project already includes.
- Another option is to embed the `.appex` in FFWD.app itself (`Contents/PlugIns`), so FFWD ships the Safari extension and no separate app is needed. That requires adding an app-extension target to `make-app.sh` and signing both with the same team.

## Keyboard shortcut

"Open in FFWD" defaults to Alt+Shift+F (Option+Shift+F on a Mac). Users change it in Firefox under Add-ons › gear › Manage Extension Shortcuts, and in Chrome at `chrome://extensions/shortcuts`.
