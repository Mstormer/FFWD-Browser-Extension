async function openAndReport(tab) {
  const status = await openFFWD(tab);
  const action = chrome.action || chrome.browserAction;
  action.setTitle({title: status});
  action.setBadgeText({text: /^(Sent |Continuing)/.test(status) ? "OK" : "!"});
  setTimeout(() => {
    action.setBadgeText({text: ""});
    action.setTitle({title: "FFWD"});
  }, 4000);
}
chrome.commands.onCommand.addListener(command => { if (command === "open-ffwd") openAndReport(); });
// The FFWD mark on the speed overlay (double-click) asks for the same thing.
// It acts on the tab the double-click came from, not whichever tab is in front, and at most once in two seconds.
let lastOpen = 0;
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message && message.ffwdOpen && sender.tab) {
    if (Date.now() - lastOpen > 2000) { lastOpen = Date.now(); openAndReport(sender.tab); }
  } else if (message && message.ffwdPip && sender.tab) pipWindow(message.ffwdPip, sender.tab);
  else if (message && message.ffwdPipFocus && sender.tab) pipGiveKeysBack(sender.tab);
  // Ambient and theatre mode for a player inside an embedded frame: its frame and the page around it talk through
  // here, so the page's own scripts never see the picture. Passed on to the frames of the same tab only.
  else if (message && message.ffwdAmbient && sender.tab) {
    // Only the top page uses hello, frame and end, and frame comes many times a second, so those go to it alone
    // rather than to every ad and analytics frame of the tab. The rest (ask, stop, pip) are for the frames.
    const a = message.ffwdAmbient, top = a.hello || a.frame || a.end;
    try { const p = top ? chrome.tabs.sendMessage(sender.tab.id, message, { frameId: 0 }) : chrome.tabs.sendMessage(sender.tab.id, message); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
});

// The floating player window (see "Picture in picture" in inject.js). A page may only resize it right after a
// click or key press there, so a pinch is passed here: the window is one of the browser's own, a small popup opened
// from the tab's window.
// Firefox answers with promises only under "browser"; Chrome and Safari do under "chrome".
const pipApi = typeof browser !== "undefined" ? browser : chrome;
const pipWindows = new Map(); // tab id -> window id
const pipCentres = new Map(); // window id -> { x, y, at }: where its centre was when the current pinch began
const pipBorn = new Map(); // window id -> when it was created, for popups of the last few seconds
// Chrome stops its background worker (and Safari its background page) when idle, which empties the maps above, so
// which window is a tab's floating player is also kept in session storage where there is one. It never leaves this
// browser and is gone when the browser quits. The centres need not be kept: they only matter during one pinch.
const pipStore = pipApi.storage && pipApi.storage.session;
const pipKey = (tabId) => "pip:" + tabId;
const quiet = (p) => { if (p && p.catch) p.catch(() => {}); };
function pipForget(tabId) {
  pipCentres.delete(pipWindows.get(tabId));
  pipWindows.delete(tabId);
  if (pipStore) try { quiet(pipStore.remove(pipKey(tabId))); } catch (e) {}
}
if (pipApi.windows) {
  pipApi.windows.onCreated.addListener((w) => {
    if (!floatingKind(w)) return;
    const now = Date.now();
    for (const [id, at] of pipBorn) if (now - at > 5000) pipBorn.delete(id);
    pipBorn.set(w.id, now);
  });
  pipApi.windows.onRemoved.addListener((id) => {
    pipBorn.delete(id);
    for (const [tabId, w] of pipWindows) if (w === id) pipForget(tabId);
    if (pipStore) try {
      quiet(pipStore.get(null).then((all) => {
        const gone = Object.keys(all || {}).filter((k) => k.startsWith("pip:") && all[k] === id);
        if (gone.length) quiet(pipStore.remove(gone));
      }));
    } catch (e) {}
  });
}
if (pipApi.tabs && pipApi.tabs.onRemoved) pipApi.tabs.onRemoved.addListener((tabId) => { if (pipWindows.has(tabId) || pipStore) pipForget(tabId); });

// Firefox lists the floating player as a popup window; Chrome and Edge as a "normal" window that stays on top.
const floatingKind = (w) => w.type === "popup" || (w.type === "normal" && w.alwaysOnTop === true);

// Which window is the tab's floating player. The browser does not say, so it is a popup other than the tab's own
// window that no other tab has claimed and that has the size the page reports for it (outer width and height). With
// no size, only a popup opened in the last few seconds will do. Anything else (a sign-in popup, another extension's
// window) is left alone: better no pinch-to-resize than moving someone else's window.
async function findPipWindow(tab, size) {
  const all = await pipApi.windows.getAll({});
  const taken = new Set([...pipWindows].filter(([t]) => t !== tab.id).map(([, w]) => w));
  const now = Date.now();
  const fits = Array.isArray(size) && size.length === 2 && size.every((n) => Number.isFinite(Number(n)));
  const mine = all.filter((w) => floatingKind(w) && w.id !== tab.windowId && !taken.has(w.id) &&
    (fits ? Math.abs(w.width - Number(size[0])) <= 40 && Math.abs(w.height - Number(size[1])) <= 40
      : pipBorn.has(w.id) && now - pipBorn.get(w.id) < 5000)).sort((a, b) => b.id - a.id)[0];
  return mine ? mine.id : undefined;
}
async function pipWindowOf(tab, size) {
  if (pipWindows.has(tab.id)) return pipWindows.get(tab.id);
  let id;
  if (pipStore) {
    try { id = ((await pipStore.get(pipKey(tab.id))) || {})[pipKey(tab.id)]; } catch (e) {}
    // The window may have closed while the worker was stopped.
    if (id !== undefined) { try { await pipApi.windows.get(id); } catch (e) { id = undefined; pipForget(tab.id); } }
  }
  // Not kept anywhere: look for it again, with the same care as when it opened.
  if (id === undefined && size) id = await findPipWindow(tab, size);
  if (id !== undefined) pipRemember(tab.id, id);
  return id;
}
function pipRemember(tabId, id) {
  pipWindows.set(tabId, id);
  if (pipStore) try { quiet(pipStore.set({ [pipKey(tabId)]: id })); } catch (e) {}
}
async function pipWindow(m, tab) {
  const windows = pipApi.windows;
  if (!windows) return;
  try {
    if (m.opened) {
      let id = await findPipWindow(tab, m.size);
      // With no size to go by, the browser may not yet have told us the window was created: look once more.
      if (id === undefined && !m.size) { await new Promise((r) => setTimeout(r, 500)); id = await findPipWindow(tab); }
      if (id !== undefined) pipRemember(tab.id, id);
    } else if (m.closed) pipForget(tab.id);
    else if (m.resize) {
      const width = Math.round(Number(m.resize[0])), height = Math.round(Number(m.resize[1]));
      if (!(width >= 160 && height >= 90 && width <= 8000 && height <= 8000)) return;
      // m.size is the window's size now, so it can be found again if the background was stopped meanwhile.
      const id = await pipWindowOf(tab, m.size);
      if (id === undefined) return;
      // From its centre, as the app's window does. The centre is read when a pinch starts and kept until it ends,
      // so a run of quick steps cannot drift.
      const now = Date.now();
      let c = pipCentres.get(id);
      if (!c || now - c.at > 400) {
        const w = await windows.get(id);
        c = { x: w.left + w.width / 2, y: w.top + w.height / 2 };
      }
      c.at = now;
      pipCentres.set(id, c);
      await windows.update(id, { left: Math.round(c.x - width / 2), top: Math.round(c.y - height / 2), width, height });
    }
  } catch (e) {}
}

// The browser's own floating video takes the keyboard as it opens (Firefox focuses its player window, which hears only
// its own play, seek and volume keys), so the speed shortcuts, and the one that closes it, would stop working. The
// tab's window gets the keyboard back, once, in the moments after it opened; a later click on the floating video
// still hands it to the player.
function pipGiveKeysBack(tab) {
  const windows = pipApi.windows, id = tab.windowId;
  // Only Firefox's player takes the keyboard; Chrome's and Safari's leave it with the page.
  if (!windows || typeof id !== "number" || !/Firefox\//.test(navigator.userAgent)) return;
  // The player takes it within a frame or two of opening. Once only, and only from nowhere (the player is not one
  // of the windows extensions see), so a switch to another browser window is left alone; a minimized window stays so.
  let done = false;
  const stop = () => { done = true; try { windows.onFocusChanged.removeListener(changed); } catch (e) {} };
  const refocus = async () => {
    if (done) return;
    stop();
    try { const w = await windows.get(id); if (!w.focused && w.state !== "minimized") await windows.update(id, { focused: true }); } catch (e) {}
  };
  const changed = (focused) => { if (focused === windows.WINDOW_ID_NONE) refocus(); };
  try { windows.onFocusChanged.addListener(changed); } catch (e) {}
  setTimeout(stop, 1000);
  // The player may have taken it before this listener was added.
  windows.get(id).then((w) => { if (!w.focused) refocus(); }, () => {});
}

// The toolbar icon shows whether the extension is on, also when it is switched from the settings page or another
// computer (Sync), not only from the popup.
function showEnabled(enabled) {
  const suffix = enabled ? ".png" : "_disabled.png";
  try {
    quiet((chrome.action || chrome.browserAction).setIcon({ path: { 19: "icons/icon19" + suffix, 38: "icons/icon38" + suffix, 48: "icons/icon48" + suffix } }));
  } catch (e) {}
}
chrome.storage.sync.get({ enabled: true }, (s) => showEnabled(s.enabled !== false));
chrome.storage.onChanged.addListener((changes, area) => { if (area === "sync" && changes.enabled) showEnabled(changes.enabled.newValue !== false); });
