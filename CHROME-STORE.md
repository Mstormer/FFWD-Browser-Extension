# FFWD on the Chrome Web Store

Working notes for publishing the FFWD extension. Not committed. Nothing here has been uploaded or submitted.

## 1. Register the developer account (owner does every step)

Dashboard: https://chrome.google.com/webstore/devconsole

1. **Pick the Google account.** The developer email can never be changed later, so use the account that should own FFWD long-term (ideally a business one, not a personal one).
2. **Turn on 2-Step Verification** for that Google account first (myaccount.google.com › Security). Google requires it to publish.
3. **Open the dashboard** and sign in. The registration screen appears.
4. **Developer agreement and policies:** read them, then tick to accept. You do this yourself.
5. **Pay the one-time $5 fee** through Google Payments. You enter the card yourself. After this, the screen doesn't come back.
6. **Account tab › Publisher name:** `Amplify Interactions LLC`. This shows as "Offered by" on the listing and matches the site and the Firefox/Safari releases.
7. **Contact email:** click Add email, then click the link in the verification email. This is required. Suggested: a support address on amplifyinteractions.com.
8. **Trader / non-trader (EU Digital Services Act):** **Decided: Trader** (2026-12-12), since the publisher is an LLC. Google asks for a business address, phone and email, which EU users see. Background: pick **Non-trader** if the extension and the FFWD app are free and open source, with no sales, ads, in-app purchases or paid tiers. Pick **Trader** if any money is involved: a paid FFWD app, a pro version, or donations that work as payment. Trader means a business address, phone and email shown publicly to EU users. You can change the choice later in the Account tab. This is a self-declaration, not legal advice.
9. **Physical address:** only needed for paid items. FFWD's extension is free, so skip it unless the trader form asks for it.
10. **Trusted testers:** optional, skip.

Done when the dashboard shows **Add new item** with no registration prompt.

## 2. Before the first upload: blocker

- **Remove the `"key"` field** from the store zip's `manifest.json`. The store rejects uploads that contain it, and gives the item its own ID.
- **That means a new extension ID.** The pinned ID (from the `key`, used for unsigned installs) won't be the store ID. After the first upload, add the store ID to `allowed_origins` in FFWD's native messaging host manifest (`chrome-extension://<store-id>/`), or **Open in FFWD will fail** for store installs. Keep both IDs listed so hand-installed copies keep working.
- `build.py` makes `build/FFWD-Chrome-WebStore-<version>.zip` (`build/Chrome` with `key` removed) on every run, so it is never behind the source.
- Keep `ffwd-chrome-extension-key.pem` private. Never upload it or put it in the zip.

## 3. Checklist for the listing

| Item | Source | Status |
|---|---|---|
| Package zip | `build/FFWD-Chrome-WebStore-0.5.0.zip` (no `key`) | ready |
| Store icon 128×128 PNG | `icons/icon128.png` (Google wants 96×96 artwork with 16 px transparent padding) | check the padding |
| Screenshots, 1–5, 1280×800 (or 640×400), square corners | none yet | to make |
| Small promo tile 440×280 | optional, but listings without one rank lower | to make |
| Marquee 1400×560 | optional, only needed for featuring | skip |
| Short description (≤132 chars) | below | drafted |
| Detailed description | below | drafted |
| Category | Tools › Workflow & Planning, or Productivity | pick one |
| Language | English | — |
| Homepage URL | https://amplifyinteractions.com/ffwd/ | — |
| Support URL | site support page or GitHub issues | pick one |
| Privacy policy URL | e.g. https://amplifyinteractions.com/ffwd/privacy (text below) | publish the page |
| Single purpose, permission justifications, remote code, data use | below | drafted |
| Distribution | Public, all regions, free | — |
| Test instructions | below | drafted |

A new publisher can have at most 2 items at first. Review usually takes up to a week. You can publish a staged item up to 30 days after it passes review.

## 4. Listing text

**Name:** FFWD

**Short description** (127 chars):
> Control video speed on any site, and open the video you're watching in FFWD, the fast video player for macOS, right where you left off.

**Detailed description:**
> FFWD brings video speed control to every website, and hands videos off to FFWD for macOS.
>
> Speed control
> • Speed up, slow down, rewind and skip ahead with keyboard shortcuts on any HTML5 video.
> • A small on-video speed display you can hide.
> • Optionally remember your last speed.
> • Set your own shortcuts and steps in Settings.
>
> Open in FFWD
> • Send the video you're watching to the FFWD app with one click or a shortcut (Option+F by default).
> • The browser video pauses and FFWD picks up at the same moment.
> • Picks the right video when a page has several, including feeds.
>
> Open in FFWD needs the FFWD app for macOS, from https://amplifyinteractions.com/ffwd/. Speed control works without it.
>
> Privacy: FFWD has no servers and no analytics. Your settings sync through your own Chrome account, and the video's address, title, time and playback speed go only to the FFWD app on your Mac.
>
> Made by Amplify Interactions LLC.

## 5. Privacy tab

**Single purpose:**
> Control playback of web videos: change their speed with shortcuts and on-screen controls, and hand the current video to the FFWD app for macOS.

**Permission justifications** (from `build/Chrome/manifest.json`):

- **storage:** Saves the user's settings (shortcuts, speed steps, enabled state, last speed) with chrome.storage.sync so they persist and follow the user's Chrome profile. No other data is stored.
- **activeTab:** When the user clicks the toolbar button or presses the Open in FFWD shortcut, the extension needs temporary access to that tab to find the video playing in it.
- **scripting:** Used only on that user action, to run a small bundled script in the tab's frames that finds the playing video, its current time and speed and the page's title, and then pauses it once FFWD takes over. All scripts are packaged with the extension; no remote code.
- **nativeMessaging:** Sends the chosen video's page address, title, playback time and playback speed to the FFWD app installed on the user's Mac (its native messaging host), so FFWD can open it at the same point and speed, under the same name. Nothing is sent anywhere else.
- **Host permissions (http://\*/\*, https://\*/\*, file:///\*):** The speed controller is a content script that has to run on any page with an HTML5 video, since videos can be on any site, including local files the user opens. It only reads and controls the page's video elements and doesn't collect page content. Google Meet and Hangouts are excluded.
- **commands** (manifest key, not a permission): defines the Open in FFWD keyboard shortcut.

**Remote code:** No, I am not using remote code.

**Data usage:** tick nothing collected. Optional, more careful: tick **Website content** because the video URL goes to the local app, with the note that it never leaves the device. Then tick all three certifications (no selling or transfer to third parties, no use unrelated to the single purpose, no use for credit or lending).

**Privacy policy text** (publish on the site):
> FFWD browser extension: privacy policy
>
> The FFWD extension, by Amplify Interactions LLC, collects no personal data and sends nothing to us or to any third party.
>
> • Settings you choose are saved in your browser's storage and, if you use Chrome sync, synced by Google with your profile.
> • When you choose Open in FFWD, the address of the page or video, its title, its playback time and its playback speed go straight to the FFWD app on your own Mac through the browser's native messaging. They don't leave your computer.
> • The extension has no analytics, ads or tracking, and loads no remote code.
>
> Questions: <support email>.

## 6. Test instructions (for the reviewer)

> No login needed. Open any page with an HTML5 video (e.g. a YouTube video), press D to speed up and S to slow down, and watch the speed overlay change. Settings are under the extension's Options. The "Open in FFWD" button needs the FFWD macOS app (free download at https://amplifyinteractions.com/ffwd/); without it, the extension says the app isn't installed.

Check the default keys (D/S) and the "not installed" message against the current build before pasting this.

## 7. Status (2026-12-12)

- Store item ID: `aimdbccjlhmhfogokiggnffkddighghm`. Add `chrome-extension://aimdbccjlhmhfogokiggnffkddighghm/` to FFWD's native messaging host `allowed_origins`.
- Decided: keep all-sites host access. Expect a possibly longer first review.
- Saved as a draft: description (with the Video Speed Controller credit), URLs, category Tools, English, single purpose, all permission justifications.
- Still open: store icon upload, at least one 1280×800 screenshot, data-usage ticks, a live privacy policy URL, then Submit for review.

## 8. Submitted (2026-12-12)

- Submitted for review as "FFWD – Video Speed Control" 0.5.0 (`build/FFWD-Chrome-WebStore-0.5.0.zip`). Status: Pending review, which is in-depth because of the all-sites host permission.
- Listing: icon, 2 screenshots (video, settings), small and marquee promo tiles, official URL amplifyinteractions.com (verified in Search Console), privacy policy https://amplifyinteractions.com/privacy, test instructions.
- Still open: the FFWD Mac app's native host `allowed_origins` must include `chrome-extension://aimdbccjlhmhfogokiggnffkddighghm/`. The privacy page has its extension section (live 2026-12-12).
- Next update: raise the version (e.g. 0.5.1), rebuild, strip `key`, zip, upload, resubmit.
