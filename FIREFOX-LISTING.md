# FFWD on addons.mozilla.org (AMO)

Working notes for listing the FFWD extension publicly on AMO. Not committed. Nothing here has been uploaded or submitted.

## 1. Package check (2026-12-12)

- File to upload: `build/Firefox.zip` (from `python3 build.py`), version **0.5.0**.
- Add-on ID: `ffwd@amplifyinteractions.com` (new on 2026-12-12; the old `vsc-feeds@ericlouw.local`, signed unlisted as 0.7.0, belongs to a different Mozilla account). Changed in `manifest.json`, `native/Install.command` and `INSTALL.md`. FFWD's `Player/AddOns.swift` (`firefoxID`) must change too.
- `data_collection_permissions.required: ["none"]`: present. No `key` field.
- `web-ext lint` 10.10.0: 0 errors, 0 warnings, 0 notices.
- **Manifest version: the Firefox build is MV2**, not MV3. AMO still accepts and signs MV2 for Firefox, and lint passes. Moving to MV3 is a separate change: in Firefox MV3, all-sites host access is optional and off until the user grants it, so the speed controller would not run on any page until then. Kept MV2 for 0.5.0 unless you say otherwise.
- Version: 0.5.0 is fine, since the new ID has no history on AMO.

## 2. Listing

**Name:** FFWD

**Add-on URL slug:** `ffwd` (or `ffwd-video` if taken)

**Summary** (≤250 chars; this is 199):
> Control video speed on any site with keyboard shortcuts, and open the video you're watching in FFWD, the fast video player for macOS, right where you left off. No servers, no analytics.

**Description:**
> Speed up, slow down and skip through any video on the web from the keyboard, and hand it off to FFWD for macOS when you want the full player.
>
> Speed and skipping
> • A and S slow down and speed up, D resets to 1×, R jumps to your preferred speed (press again to go back).
> • Z and X skip back and forward 10 seconds; comma and period step one frame; M mutes and unmutes.
> • Works on any HTML5 video, including YouTube and its embedded player, Netflix, and the videos in Facebook, Instagram and Reddit feeds.
>
> The overlay
> • A small overlay shows the speed and the time left at that speed. Drag the speed to change it, double-click for 1×, or drag the overlay where you like.
> • T for theatre mode, ` for an ambient glow, Option+P for picture in picture, and trackpad swipes to seek and adjust volume.
>
> Remembers for you
> • Your speed on each site, and where you stopped in each video.
> • How much time you have watched, and how much you saved by watching faster.
>
> Open in FFWD
> • Press Option+F, or click the toolbar button, to open the video in FFWD for macOS at the same moment and speed. The browser video pauses.
> • Without the app, it opens the download page: https://amplifyinteractions.com/ffwd/
>
> Make it yours
> • Change every key and step in Settings, let a key override the site's own shortcut, and switch FFWD off on chosen sites.
>
> Privacy: FFWD has no servers and no analytics. Settings sync through your own Firefox account; your stats, speeds and positions stay in this browser; and the video's address, title, time and playback speed go only to the FFWD app on your Mac.
>
> Based on Video Speed Controller (MIT licence). Made by Amplify Interactions LLC.

**Categories (Firefox):** Photos, Music & Videos

**Tags (optional):** video, speed, playback, macos

**Homepage:** https://amplifyinteractions.com/ffwd/

**Support site:** https://github.com/Mstormer/FFWD/issues

**Support email:** optional; a support address on amplifyinteractions.com if you have one.

**License:** MIT (matches `LICENSE`).

**Experimental / requires payment:** No / No.

**Icon:** `icons/icon128.png` (AMO takes the icon from the package; upload is optional).

**Screenshots:** `CHROME-STORE.md` has none yet. AMO doesn't require any, but one helps. When the Chrome one exists (1280×800), reuse it here.

## 3. Privacy policy (paste into AMO's Privacy Policy field)

> FFWD browser extension: privacy policy
>
> The FFWD extension, by Amplify Interactions LLC, collects no personal data and sends nothing to us or to any third party.
>
> • Settings you choose are saved in your browser's extension storage (and follow you through Firefox Sync if you use it).
> • Daily totals of time watched and time saved, and, when those settings are on, the speed last used on each site (kept by the site's name, such as youtube.com) and where you stopped in a video (kept as a code made from the video's address, not the address itself) are kept in this browser only. They never leave your computer, nothing is kept from private windows, and Settings can clear them.
> • When you choose Open in FFWD, the address of the page or video, its title, its playback time and its playback speed go straight to the FFWD app on your own Mac through the browser's native messaging. They don't leave your computer. For a Vimeo video, the extension first asks Vimeo, without your cookies, for the playlist its player is already using, to check that FFWD can play it.
> • The extension has no analytics, ads or tracking, and loads no remote code.
>
> Questions: https://github.com/Mstormer/FFWD/issues

## 4. Upload questions

- **Distribution:** On this site (listed).
- **Compatibility:** Firefox desktop only (untick Android).
- **Source code:** **No**. No minifier, bundler or transpiler is used; the package is the plain source.

## 5. Notes to reviewer

> No account or login needed. The code is plain, hand-written JavaScript, not minified; the only build step (build.py) joins feeds.js and inject.js into content.js, so the package is the source (also at https://github.com/Mstormer/FFWD-Browser-Extension).
>
> What it does: a content script (content.js: feeds.js and inject.js from the repository, joined by build.py and wrapped in one function so it can safely run twice) adds speed controls to HTML5 videos on any page; that is why it matches all http/https/file pages. Google Meet and Hangouts are excluded.
>
> Native messaging (nativeMessaging permission): when the user clicks "Open in FFWD" in the popup or presses Alt+F, the background script (handoff.js) runs playing.js in the active tab (activeTab) to find the playing video, its time, its playback speed and the page's title, then sends one message {url, time, rate, title}, plus {page} for a Vimeo stream (the address of the page or embedded player it came from), to the native host "com.amplifyinteractions.ffwd". That host is a short Python script installed by the FFWD macOS app (source: native/host.py in the repository). It checks the URL is http/https without credentials, then runs `/usr/bin/open -b com.amplifyinteractions.ffwd` with that URL (as an ffwd://open link that carries the time, speed and title) to open it in the FFWD app, and replies {ok: true/false}. The extension makes one kind of network request: for a Vimeo video, on that same user action, it reads the playlist files Vimeo's player is already using (from vimeocdn.com, without cookies) to check that FFWD can play them.
>
> Testing without the Mac app: open any page with an HTML5 video (e.g. a YouTube video), press S to speed up, A to slow down, D to reset, and watch the speed overlay. Settings are under the add-on's Options. Clicking "Open in FFWD" without the app installed opens https://amplifyinteractions.com/ffwd/ in a new tab and shows "FFWD for Mac isn't installed. Opened the download page." To test the hand-off itself you need macOS with the FFWD app (free download at the link above).

## 6. Status

- 2026-12-12: add-on ID stays `vsc-feeds@ericlouw.local`; amplifyinteractionsllc was added as owner. 0.5.0 signed unlisted (bundled in FFWD 0.5.0 as `build/FFWD-Firefox.xpi`).
- 2026-12-13: name, slug `ffwd`, summary, description and homepage saved. 0.5.1 (`build/FFWD-Firefox-0.5.1.zip`, version set by `FIREFOX_VERSION` in build.py) submitted, awaiting review.
- Still to check: category, support link, privacy policy, screenshots on the product page.
- 2026-12-13: 0.5.2 signed unlisted (`web-ext sign --channel=unlisted --source-dir build/Firefox`, keys from the Keychain) with the stylesheet address fix, saved as `build/FFWD-Firefox.xpi` for the app's Add-ons page. `FIREFOX_VERSION` in build.py is now 0.5.2; the listed 0.5.1 in review does not have the fix, and the next listed upload needs 0.5.3 or later.
- 2026-12-13: 0.5.2 adds host access (http, https, file) so Open in FFWD can find players inside cross-origin iframes; activeTab alone reaches only the top page. Reviewer note: "Host permissions let the user-triggered Open in FFWD action read the playing video's address and time inside embedded players from other sites; the content script already runs on all sites."
- 2026-12-13: 0.5.0–0.5.2 turned out to be unlisted. 0.5.3 (same code as 0.5.2) submitted **listed** via `web-ext sign --channel=listed` with MIT licence, category and support link; awaiting Mozilla review. Signed 0.5.2 saved as `build/signed/FFWD-Firefox-0.5.2.xpi`.
- 2026-12-14: 0.5.4 signed unlisted (the code of 0.5.3, with host access) and saved as `build/FFWD-Firefox.xpi` for FFWD 0.5.2, since the listed 0.5.3 was still unreviewed. `FIREFOX_VERSION` in build.py is now 0.5.4; the next listed upload needs 0.5.5 or later.
- 2026-12-18: the redesigned overlay (two rows, drag the speed, time left, Option-click swap), frame steps, remembered speed and resume, stats, theatre and ambient modes, swipe gestures and picture in picture. 0.5.7 signed unlisted as `build/FFWD-Firefox.xpi` for the FFWD app; 0.5.8, the same code, submitted listed. Its privacy policy needs the new storage paragraph above.
- 2026-12-18: 0.5.9 signed unlisted as `build/FFWD-Firefox.xpi` for FFWD 0.5.9: the speed carries to the next Short or reel, and swipes seek reels. Not submitted listed; the next listed upload needs 0.5.10 or later.
- 2026-12-18: 0.5.10 signed unlisted with the Prime Video fix (the overlay no longer takes room in the player, which had pushed the picture off-screen) but before the Turnstile fix; superseded by 0.5.11, which has both. Next upload needs 0.5.12 or later.
- 2026-12-19: Chrome, Safari and Firefox all set to 0.5.12 so the numbers match. Firefox 0.5.12 submitted **listed** (release notes: reel speed and swipes, Prime Video black picture, Cloudflare checks, first-run settings); the Chrome Web Store zip is `build/FFWD-Chrome-WebStore-0.5.12.zip`. Next upload needs 0.5.13 or later.
- 2026-12-19: Firefox 0.5.13 signed **listed** by the FFWD app session (override fix, without the popup gear); never shipped in the app.
- 2026-12-20: Chrome, Safari and Firefox all set to 0.5.14. Firefox 0.5.14 signed **listed** (release notes: an overridden shortcut keeps the whole key press from the page, Prime Video's Subtitles menu and Reddit's save on S; settings gear in the popup); saved as `build/FFWD-Firefox.xpi`. The Chrome Web Store zip is `build/FFWD-Chrome-WebStore-0.5.14.zip`. Next upload needs 0.5.15 or later.
- 2026-12-20: Firefox 0.5.15 signed **listed** with the Netflix fix (no seeking on Netflix, which stopped it with error F7375; overlay above Netflix's player). Not shipped in the app: the app had already released 0.5.15, so the next app release is 0.5.16.
- 2026-12-20: Chrome, Safari and Firefox all set to 0.5.16 to ship with FFWD app 0.5.16 (same code as 0.5.15). Firefox 0.5.16 signed **listed** and saved as `build/FFWD-Firefox.xpi`. The Chrome Web Store zip is `build/FFWD-Chrome-WebStore-0.5.16.zip`. Next upload needs 0.5.17 or later.
- 2026-12-21: Chrome, Safari and Firefox all set to 0.5.17. Firefox 0.5.17 was not signed: Mozilla answered "Unauthorized" once, and no 0.5.17 exists there (planned release notes: the overlay shows, can be hovered and takes shortcuts on YouTube's newer embedded player, such as on anthropic.com; shortcuts pressed on a page reach a video playing in a frame from another site). The Chrome Web Store zip is `build/FFWD-Chrome-WebStore-0.5.17.zip`.
- 2026-12-21: Chrome, Safari and Firefox all set to 0.6.0 to ship with FFWD app 0.6.0: rewind and advance work on Netflix through its own 10-second controls, and Open in FFWD also sends the title and playback speed. Firefox 0.6.0 signed **listed** and saved as `build/FFWD-Firefox.xpi`; the same code was signed unlisted as 0.5.99 first, for the owner's Netflix test. The privacy policy on AMO and the live privacy page need the title and speed added. Next upload needs 0.6.1 or later. The Chrome Web Store zip is `build/FFWD-Chrome-WebStore-0.6.0.zip`.
- 2026-12-21: description on AMO replaced (first change since 2026-12-13) with the Chrome Web Store text, saying Firefox account where that says Chrome account. AMO's Privacy Policy field, empty until now, filled with the text in section 3.
- 2026-12-22: Chrome, Safari and Firefox all set to 0.6.3, the next number free for the app too (it is at 0.6.2 with the 0.6.0 extensions inside). In feeds (Reddit, Facebook, Instagram) an overlay that had been moved from its default place could drift off the video, and theatre and ambient mode then lit the page as far as the overlay. M mutes and unmutes by default (site override on), unless M or mute already has a shortcut; the description on AMO says so too. Firefox 0.6.3 signed **listed** and saved as `build/FFWD-Firefox.xpi`. Next upload needs 0.6.4 or later. The Chrome Web Store zip is `build/FFWD-Chrome-WebStore-0.6.3.zip`.
- 2026-12-23: Chrome, Safari and Firefox all set to 0.6.4 to ship with FFWD app 0.6.4. On Vimeo, Open in FFWD sends the stream the player is using instead of the page address (protected videos still send the page), and with it the page's address, so FFWD can find the video again when the stream's address has expired. The privacy policy text in section 3 and in CHROME-STORE.md now mentions the check of Vimeo's playlist; the live policies (AMO, Chrome Web Store, amplifyinteractions.com/privacy) still need it. Firefox 0.6.4 signed **listed** and saved as `build/FFWD-Firefox.xpi`; the same code was signed unlisted as 0.6.3.1 first, for the owner to test. Next upload needs 0.6.5 or later. The Chrome Web Store zip is `build/FFWD-Chrome-WebStore-0.6.4.zip`.
