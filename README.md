# FFWD – Video Speed Control

Control HTML5 video speed in Firefox, Chrome and Safari. On macOS, choose **Open in FFWD** in the extension popup to send the current video to [FFWD](https://amplifyinteractions.com/ffwd/) ([GitHub](https://github.com/Mstormer/FFWD)), which pauses it in the browser and carries on from the same moment.

## Install

- **Chrome** (and Edge, Brave, Arc) – install from the Chrome Web Store (listing in review).
- **Firefox** – install from Firefox Add-ons (listing in review), or get FFWD from the [FFWD releases page](https://github.com/Mstormer/FFWD/releases/latest) and use FFWD › Settings › Add-ons.
- **Safari** – download FFWD from the [FFWD releases page](https://github.com/Mstormer/FFWD/releases/latest), open FFWD › Settings › Add-ons, then turn the extension on in Safari › Settings › Extensions.

Open in FFWD also needs the FFWD Mac app. The speed keys work without it.

The easiest way to install it is FFWD › Settings › Add-ons, which also offers options to install the [Alfred recording workflow](https://github.com/Mstormer/FFWD/raw/main/Extras/FFWD%20Recording.alfredworkflow) and [yt-dlp](https://github.com/yt-dlp/yt-dlp).

This experimental fork of [Video Speed Controller for Firefox](https://github.com/codebicycle/videospeed) is based on 0.6.3.3. It adds player selection in Facebook, Instagram and Reddit feeds, including open shadow trees. Changing speed manually on those sites takes precedence over forcing the last speed.

## Try the source

Run `python3 build.py` in the repository root. Disable other copies of Video Speed Controller and reload video tabs after installation.

- Firefox 142 or later – open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and select `build/Firefox.zip`.
- Chrome – enable developer mode at `chrome://extensions`, choose **Load unpacked** and select the `build/Chrome` directory.
- Safari – experimental MV3 resources are in `build/Safari`. A macOS Safari web extension project is required. Use Xcode’s Safari web extension packager and replace the generated handler with `native/SafariWebExtensionHandler.swift`. Safari packaging and runtime behavior remain unverified.

## Open in FFWD on macOS

For Firefox and Chrome, install FFWD and run `bash native/Install.command --firefox`, `--chrome` or `--all` with Apple's command line tools installed. See INSTALL.md for every browser, including Safari. The helper only accepts messages from the registered extension IDs. Speed controls work independently of the helper.

Click **Open in FFWD** while a video is visible. The extension prefers a playing video and sends its HTTP(S) media URL, including any signed query parameters, to the local app. For browser-only media it tries the post or frame URL. On Vimeo it sends the stream the player is using, unless the video is protected. Page links may need yt-dlp. Login-only content, DRM, separate audio tracks and expiring links can prevent playback. The browser does not forward cookies. A successful handoff means macOS accepted the request.

## Controls and checks

Press **Option+F** on macOS or **Alt+F** elsewhere to invoke Open in FFWD. Without the FFWD app it opens the download page. The Mac helper is required for playback. Reassign it with **Change shortcut** in Settings, in Firefox under Add-ons → Gear → Manage Extension Shortcuts or in Chrome at `chrome://extensions/shortcuts`.

Open **Settings & Shortcuts** to edit keys and increments. Defaults are A and S for slower and faster, Z and X to skip 10 seconds, D to reset, R for preferred speed (press again to go back), V for visibility and M to mute or unmute (it overrides the site's own M). The extension is off on teams.microsoft.com by default.

Run `for t in tests/*.cjs; do node "$t"; done` for simulated regression checks. Live site testing is pending. This repository contains source only.

## License

MIT. Copyright (c) 2014 Ilya Grigorik. See [LICENSE](LICENSE) and the [original project](https://github.com/igrigorik/videospeed).
