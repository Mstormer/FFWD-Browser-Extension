(function () {
function ffwdChallengeFrame(loc) {
  return /(^|\.)challenges\.cloudflare\.com$/.test(loc.hostname) || loc.pathname.indexOf("/cdn-cgi/challenge-platform/") === 0;
}
try {
  if (ffwdChallengeFrame(location)) return;
  // about:blank and srcdoc frames inherit their parent's origin, so the parent can be read.
  if (/^(about|blob|data):/.test(location.protocol) && window.parent !== window && ffwdChallengeFrame(window.parent.location)) return;
} catch (e) {}
if (window.__ffwdContentLoaded) return;
window.__ffwdContentLoaded = true;
const feedSite = /(^|\.)(facebook|instagram|reddit|redditmedia)\.com$/.test(location.hostname);
let feedRate;
function setFeedRate(video, rate) {
  feedRate = video.playbackRate = rate;
  tc.settings.lastSpeed=rate;
  // Written a moment after the speed settles (see saveLastSpeed in inject.js), not on every change.
  if (tc.settings.rememberSpeed) { saveLastSpeed(); saveSiteSpeed(rate); }
}

// The overlay's holder is pinned to the page here, not inside the player, so it has to be put on the video's corner
// before the overlay is measured against the video, or its place would be reckoned from where the video was. Not while
// the overlay is lent to the floating window.
function pinFeedOverlay(video) {
  const holder=video.vsc && video.vsc.div;
  if (!feedSite || !holder || holder.parentNode!==(document.fullscreenElement || document.body)) return;
  const r=video.getBoundingClientRect();
  holder.style.left=Math.max(0,r.left)+'px';
  holder.style.top=Math.max(0,r.top)+'px';
}

function startFeed() {
  defineVideoController();
  if (tc.settings.rememberSpeed) feedRate = tc.settings.lastSpeed;
  const marks = new WeakMap();
  let current, overlay;
  const sources=new WeakMap();
  const roots = new Set();
  // Observe each open player tree separately. Only inspect newly inserted subtrees.
  const observer = new MutationObserver(records => {
    for (const record of records)
      for (const node of record.addedNodes) if (node.nodeType === 1) discover(node);
  });
  function discover(node) {
    if (node.shadowRoot && !node.classList.contains('vsc-controller')) watch(node.shadowRoot);
    for (const el of node.querySelectorAll('*'))
      if (el.shadowRoot && !el.classList.contains('vsc-controller')) watch(el.shadowRoot);
  }
  function watch(root) {
    if (roots.has(root)) return;
    roots.add(root);
    observer.observe(root,{subtree:true,childList:true});
    discover(root);
  }
  watch(document);
  // Two-finger swipes seek and change the volume here too (see onSwipe in inject.js). An up/down swipe is left to
  // the page, which scrolls to the next reel or post.
  ensureSwipeListener(document);
  const fresh=new WeakMap(); // when each video got its current source
  function refresh() {
    let best, score=0;
    for (const root of roots) {
      if (root.host && !root.host.isConnected) { roots.delete(root); continue; }
      for (const v of root.querySelectorAll('video')) {
        const r=v.getBoundingClientRect();
        const w=Math.min(innerWidth,r.right)-Math.max(0,r.left);
        const h=Math.min(innerHeight,r.bottom)-Math.max(0,r.top);
        if (w<=0 || h<=0 || !v.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue;
        const s=document.fullscreenElement===v ? Infinity : w*h*(v.paused||v.ended?1:10);
        if (s>score) { best=v; score=s; }
      }
    }
    if (current!==best) {
      if (current) {
        marks.set(current,current.vsc.mark);
        if (current.vsc.stopFollowing) current.vsc.stopFollowing();
        delete current.vsc;
        overlay.remove();
      }
      current=best;
      tc.mediaElements=current?[current]:[];
      if (!current) return;
      const c=current.vsc=Object.create(tc.videoController.prototype);
      c.video=current;
      c.mark=marks.get(current);
      overlay=c.div=c.initializeControls();
    }
    if (!current) return;
    // The next reel goes on at the speed chosen in this page (or, with Remember playback speed on, the one kept for
    // the site). The player puts a fresh source back to 1x as it starts it, so for its first seconds a 1x is put
    // right again; after that, a change is left alone.
    if (current.currentSrc && sources.get(current)!==current.currentSrc) {
      sources.set(current,current.currentSrc);
      fresh.set(current,performance.now());
    }
    if (feedRate && current.playbackRate===1 && feedRate!==1 && performance.now()-(fresh.get(current)||0)<4000)
      current.playbackRate=feedRate;
    const parent=document.fullscreenElement || document.body;
    if (overlay.parentNode!==parent) parent.append(overlay);
    pinFeedOverlay(current);
    // A place chosen in Settings or by dragging is reckoned again as the page scrolls (not under the pointer, where
    // the open overlay would shift).
    if ((tc.settings.overlayX || tc.settings.overlayY) && !overlay.matches(':hover')) placeOverlay(current,current.vsc.panel);

    const indicator=current.vsc.speedIndicator;
    const label=current.playbackRate.toFixed(2);
    if (indicator.textContent!==label) indicator.textContent=label;
    return current;
  }
  chrome.storage.onChanged.addListener((changes,area)=>{
    if (area==='sync' && changes.keyBindings?.newValue)
      tc.settings.keyBindings=changes.keyBindings.newValue;
  });
  for(const type of ['keydown','keypress','keyup']) onKeys(window,type,holdBackKey); // see holdKey
  window.addEventListener('blur',()=>heldKeys.clear());
  onKeys(window,'keydown',e=>{
    if(!e.isTrusted) return; // keys a page script makes up are not the user's
    if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing||
       e.composedPath().some(x=>x.isContentEditable||x.matches?.('input,textarea,select,[role=textbox],[role=searchbox]'))) return;
    const item=tc.settings.keyBindings.find(b=>b.key===e.keyCode);
    if(!item || !refresh()) return;
    if(String(item.force)==='true') holdKey(e);
    runAction(item.action,item.value);
  });
  refresh();
  let ticks=0;
  setInterval(()=>{
    if(document.hidden) return;
    if(++ticks%12===0) for(const root of roots) discover(root);
    refresh();
  },400);
}

var regStrip = /^[\r\t\f\v ]+|[\r\t\f\v ]+$/gm;

var tc = {
  settings: {
    lastSpeed: 1.0, // default 1x
    enabled: true, // default enabled
    speeds: {}, // empty object to hold speed for each source

    displayKeyCode: 86, // default: V
    rememberSpeed: false, // default: false
    forceLastSavedSpeed: false, //default: false
    audioBoolean: true, // default: true (audio players are controlled too)
    startHidden: false, // default: false
    controllerOpacity: 0.4, // default: 0.4
    keyBindings: [],
    dragStep: 0.2, // speed change per 12 px when dragging the speed
    theatreOverride: false, // use FFWD's theatre mode even where the site has its own (YouTube)
    ambientFps: 10, // how often the ambient glow is redrawn
    showTimeLeft: true, // the "time left" line on the overlay (a click on the FFWD mark folds it away)
    swapTimeLeft: false, // the time left in the speed's place and the speed on the small line (Option-click the speed)
    resumePlayback: true, // come back to an unfinished video where it was left
    overlayX: 0, // where the speed overlay sits on a video, from 0 (left) to 1 (right)
    overlayY: 0, // and from 0 (top) to 1 (bottom)
    pipControls: false, // picture in picture in a window of our own (speed overlay, pinch) in place of the browser's bar-less one
    swipeSeek: true, // two fingers left/right on a video seeks
    swipeVolume: true, // two fingers up/down on a video changes the volume
    swipeKeepScroll: false, // let a page that scrolls keep scrolling under an up/down swipe on a video
    swipeReverse: false, // for trackpads with natural scrolling turned off
    rdMatchesApp: false, // D reset / R preferred, as in the FFWD app (see the swap below)
    blacklist: "teams.microsoft.com".replace(regStrip, ""),
    defaultLogLevel: 4,
    logLevel: 3
  },

  // Holds a reference to all of the AUDIO/VIDEO DOM elements we've attached to
  mediaElements: []
};

/* Log levels (depends on caller specifying the correct level)
  1 - none
  2 - error
  3 - warning
  4 - info
  5 - debug
  6 - debug high verbosity + stack trace on each message
*/
function log(message, level) {
  const verbosity = tc.settings.logLevel;
  if (typeof level === "undefined") {
    level = tc.settings.defaultLogLevel;
  }
  if (verbosity >= level) {
    if (level === 2) {
      console.log("ERROR:" + message);
    } else if (level === 3) {
      console.log("WARNING:" + message);
    } else if (level === 4) {
      console.log("INFO:" + message);
    } else if (level === 5) {
      console.log("DEBUG:" + message);
    } else if (level === 6) {
      console.log("DEBUG (VERBOSE):" + message);
      console.trace();
    }
  }
}

// The text of one of this extension's stylesheets, read once. Pages get the text, never the file's address (see
// initializeControls).
var extensionCssCache = {};
function extensionCss(name) {
  if (!extensionCssCache[name]) {
    extensionCssCache[name] = fetch(chrome.runtime.getURL(name))
      .then((r) => r.text())
      .catch((e) => {
        log("Stylesheet " + name + " could not be read: " + e, 2);
        delete extensionCssCache[name];
        return "";
      });
  }
  return extensionCssCache[name];
}

chrome.storage.sync.get(tc.settings, function (storage) {
  tc.settings.keyBindings = storage.keyBindings; // Array
  if (storage.keyBindings.length == 0) {
    // if first initialization of 0.5.3
    // UPDATE
    tc.settings.keyBindings.push({
      action: "slower",
      key: Number(storage.slowerKeyCode) || 65,
      value: Number(storage.speedStep) || 0.1,
      force: false,
      predefined: true
    }); // default: A
    tc.settings.keyBindings.push({
      action: "faster",
      key: Number(storage.fasterKeyCode) || 83,
      value: Number(storage.speedStep) || 0.2,
      force: false,
      predefined: true
    }); // default: S
    tc.settings.keyBindings.push({
      action: "rewind",
      key: Number(storage.rewindKeyCode) || 90,
      value: Number(storage.rewindTime) || 10,
      force: false,
      predefined: true
    }); // default: Z
    tc.settings.keyBindings.push({
      action: "advance",
      key: Number(storage.advanceKeyCode) || 88,
      value: Number(storage.advanceTime) || 10,
      force: false,
      predefined: true
    }); // default: X
    tc.settings.keyBindings.push({
      action: "reset",
      key: Number(storage.resetKeyCode) || 68,
      value: 1.0,
      force: false,
      predefined: true
    }); // default: D (as in the FFWD app)
    tc.settings.keyBindings.push({
      action: "fast",
      key: Number(storage.fastKeyCode) || 82,
      value: Number(storage.fastSpeed) || 2,
      force: false,
      predefined: true
    }); // default: R (as in the FFWD app)
    tc.settings.version = "0.5.3";

    // The values just read, not the defaults still in tc.settings: a choice saved before the first shortcut list
    // (Remember playback speed, say) stays.
    chrome.storage.sync.set({
      keyBindings: tc.settings.keyBindings,
      version: tc.settings.version,
      displayKeyCode: storage.displayKeyCode,
      rememberSpeed: storage.rememberSpeed,
      forceLastSavedSpeed: storage.forceLastSavedSpeed,
      audioBoolean: storage.audioBoolean,
      startHidden: storage.startHidden,
      enabled: storage.enabled,
      controllerOpacity: storage.controllerOpacity,
      blacklist: String(storage.blacklist).replace(regStrip, "")
    });
  }
  tc.settings.lastSpeed = Number(storage.lastSpeed);
  tc.settings.displayKeyCode = Number(storage.displayKeyCode);
  tc.settings.enabled = Boolean(storage.enabled);
  tc.settings.startHidden = Boolean(storage.startHidden);
  tc.settings.blacklist = String(storage.blacklist);
  for (const k in settingReaders) tc.settings[k] = settingReaders[k](storage[k]);

  // The FFWD app resets the speed with D and goes to the preferred speed with R; until 0.5.1 the extension had them the
  // other way round. Swap them once, only where both are still the old defaults (keys the user chose stay).
  if (!storage.rdMatchesApp) {
    const r = tc.settings.keyBindings.find((x) => x.action == "reset"), f = tc.settings.keyBindings.find((x) => x.action == "fast");
    if (r && f && r.key == 82 && f.key == 68) { r.key = 68; f.key = 82; chrome.storage.sync.set({ keyBindings: tc.settings.keyBindings }); }
    chrome.storage.sync.set({ rdMatchesApp: true });
  }

  // Apply saved shortcut and simple setting changes to open tabs right away.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    // A saved list can lack the newer shortcuts (the very first save of a new install does): add them again.
    if (changes.keyBindings) { tc.settings.keyBindings = changes.keyBindings.newValue || []; ensureBindings(tc.settings.keyBindings); }
    for (const k in changes) if (settingReaders[k]) tc.settings[k] = settingReaders[k](changes[k].newValue);
    if (changes.overlayX || changes.overlayY) for (const v of tc.mediaElements) if (v.vsc) placeOverlay(v, v.vsc.panel);
    if (changes.showTimeLeft) for (const v of tc.mediaElements) if (v.vsc && v.vsc.panel) v.vsc.panel.classList.toggle("noleft", !tc.settings.showTimeLeft);
    if (changes.swapTimeLeft) for (const v of tc.mediaElements) if (v.vsc && v.vsc.panel) v.vsc.panel.classList.toggle("swapped", tc.settings.swapTimeLeft);
    if (changes.controllerOpacity) for (const v of tc.mediaElements) if (v.vsc && v.vsc.panel) v.vsc.panel.style.opacity = tc.settings.controllerOpacity;
  });

  ensureBindings(tc.settings.keyBindings, storage.displayKeyCode);

  // The speed remembered for this site, if any, comes before the last speed used anywhere. It is kept in this
  // browser only (storage.local), like everything else under "Extras" at the end of this file.
  chrome.storage.local.get({ siteSpeeds: {} }, (local) => {
    const s = Number((local.siteSpeeds || {})[siteHost()]);
    if (tc.settings.rememberSpeed && s > 0) tc.settings.lastSpeed = s;
    if (feedSite) {
      if (tc.settings.enabled && !isBlacklisted()) startFeed();
    } else initializeWhenReady(document);
  });
});

// How each setting that is read both at start and when it changes is turned into its value (the rest, such as
// enabled, startHidden and the blocklist, are read once and take a reload).
const clampTo = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const settingReaders = {
  dragStep: (v) => Number(v) || 0.2,
  ambientFps: (v) => clampTo(Number(v) || 10, 1, 60),
  overlayX: (v) => clampTo(Number(v) || 0, 0, 1),
  overlayY: (v) => clampTo(Number(v) || 0, 0, 1),
  showTimeLeft: (v) => v !== false,
  swapTimeLeft: (v) => v === true,
  controllerOpacity: Number
};
for (const k of ["rememberSpeed", "forceLastSavedSpeed", "audioBoolean", "theatreOverride", "resumePlayback", "swipeSeek", "swipeVolume", "swipeKeepScroll", "swipeReverse", "pipControls"])
  settingReaders[k] = Boolean;

// Shortcuts added after a user's list was first saved: put in with their default keys where missing.
function ensureBindings(list, displayKeyCode) {
  const add = (action, key, force, alt) => { if (!list.some((x) => x.action == action)) list.push({ action, key, value: 0, force, predefined: true, ...(alt ? { alt: true } : {}) }); };
  add("display", Number(displayKeyCode) || 86, false); // V
  add("theatre", 84, false); // T
  add("ambient", 192, false); // `
  add("pip", 80, false, true); // Option-P, as in the FFWD app
  // , and . step one frame back and forward, as in the FFWD app. They override the site's own use of those keys
  // (YouTube steps frames with them too, and would step a second time).
  add("frameBack", 188, "true");
  add("frameForward", 190, "true");
  // M mutes and unmutes, unless the user has put something else on M. It overrides the site's own M (YouTube, Netflix
  // and Reddit have one), which would undo it in the same press.
  if (!list.some((x) => x.key === 77 && !x.alt)) add("muted", 77, "true");
}

function getKeyBindings(action) {
  const b = tc.settings.keyBindings.find((item) => item.action === action);
  return b ? b.value : false;
}

// The key a keydown stands for, and whether Option (Alt) is held. With Option held a Mac types another character
// (π for P), so the key is then read from its place on the keyboard.
function keyOf(e) {
  let keyCode = e.keyCode;
  const alt = e.getModifierState ? e.getModifierState("Alt") : !!e.altKey;
  if (alt) {
    const place = /^(?:Key([A-Z])|Digit(\d))$/.exec(e.code || "");
    if (place) keyCode = (place[1] || place[2]).charCodeAt(0);
  }
  return { keyCode, alt };
}

// A key FFWD overrides is kept from the page for the whole press, not just its keydown: sites act on the keyup or
// keypress instead (Prime Video's player opened its Subtitles menu on an overridden S; Reddit saves the post on S).
const heldKeys = new Set();
function holdKey(event) {
  event.preventDefault();
  event.stopImmediatePropagation();
  event.ffwdHeld = true; // for key-gate.js
  heldKeys.add(event.code || event.keyCode);
  relayHeldKey(event);
}
// Holding a key back stops the other copies of this script listening on the same page too: those in same-origin frames
// listen on the top page, after this one. Each copy runs in a world of its own, so the key is left on the page, where
// they all can read it, and they are told it is there (heardHeldKey).
let relayedStamp = null;
function relayHeldKey(event) {
  const win = event.view;
  if (!win) return;
  const { keyCode, alt } = keyOf(event);
  relayedStamp = keyStampOf(event);
  try {
    win.document.documentElement.setAttribute("data-ffwd-held", JSON.stringify({ stamp: relayedStamp, keyCode, code: event.code, alt, shift: event.shiftKey }));
    win.dispatchEvent(new Event("ffwd-held-key"));
  } catch (e) {}
}
// A key another copy held back on a page this copy listens on as well (the top page, from a same-origin frame). That
// copy has already looked at modifiers and text fields; this one acts on its own videos, as the keydown would have.
function heardHeldKey(win) {
  let k;
  try { k = JSON.parse(win.document.documentElement.getAttribute("data-ffwd-held")); } catch (e) { return; }
  if (!k || k.stamp === relayedStamp || !tc.mediaElements.length) return;
  const item = bindingFor({ keyCode: k.keyCode, code: k.code, shiftKey: k.shift, getModifierState: (m) => m === "Alt" && k.alt });
  if (!item) return;
  keyStamp = k.stamp;
  try { runAction(item.action, item.value); } finally { keyStamp = null; }
  markActed(k.stamp);
}
// Listened for ahead of FFWD's own keydown listener (see onKeys).
function holdBackKey(event) {
  const key = event.code || event.keyCode;
  if (!heldKeys.has(key)) return;
  // A new press: what follows is decided afresh (its keyup, if it was missed, as when the key went up in a frame).
  if (event.type === "keydown") { if (!event.repeat) heldKeys.delete(key); return; }
  if (event.type === "keyup") heldKeys.delete(key);
  event.preventDefault();
  event.stopImmediatePropagation();
  event.ffwdHeld = true;
}
// A key listener on a window, in the capture phase. In this frame's own window it goes through key-gate.js, whose
// listeners were put on before the page's scripts ran and so come before theirs. Without the gate (a frame's script
// listening on the top page, or content.js put into a tab that was open before FFWD was installed) it is put on
// directly, after any the page put on while it loaded.
function onKeys(win, type, fn) {
  if (win === window && typeof window.ffwdKeyGate === "function") window.ffwdKeyGate(type, fn);
  else win.addEventListener(type, fn, true);
}

// Netflix ends playback (error F7375, its tamper check) when anything but its own player moves the video's position,
// so there FFWD never sets it: marker jump, frame steps, sideways swipes and resuming are off (their keys reach
// Netflix), and rewind and advance work Netflix's own controls (see netflixSkip). The picture-in-picture window FFWD opens
// from Netflix (an about:blank page, with a copy of this script in it in Firefox) is marked so that copy holds back too.
const onNetflix = /(^|\.)netflix\.com$/.test(siteHost());
function seekOff() {
  const root = document.documentElement;
  return onNetflix || !!(root && root.hasAttribute("data-ffwd-no-seek"));
}
const SEEK_ACTIONS = /^(rewind|advance|jump|frameBack|frameForward)$/;
const NETFLIX_PLAYER = ".watch-video--player-view, .watch-video, [data-uia='watch-video']";

// Whether rewind and advance can go through Netflix's own controls: on its watch page, not on the previews elsewhere.
function netflixSkips(action) {
  return onNetflix && /^(rewind|advance)$/.test(action) && /^\/watch\//.test(location.pathname);
}

// Netflix's player skips 10 seconds at a time, so the step set in FFWD is rounded to tens (at least one). Skips run one
// after another, each once the player has finished the last; a held key queues no more than three presses' worth.
var netflixLeft = 0, netflixBusy = false, netflixKey = false;
async function netflixSkip(v, seconds) {
  const n = Math.sign(seconds) * Math.max(1, Math.round(Math.abs(seconds) / 10));
  if (!n) return;
  if (netflixLeft * n < 0) netflixLeft = 0; // the other way: what was still to come is dropped
  const most = Math.abs(n) * 3;
  netflixLeft = Math.max(-most, Math.min(most, netflixLeft + n));
  if (netflixBusy) return;
  netflixBusy = true;
  try {
    const path = location.pathname;
    while (netflixLeft && v.isConnected && !v.ended && location.pathname === path) {
      const forward = netflixLeft > 0, from = v.currentTime;
      netflixLeft -= Math.sign(netflixLeft);
      if (!netflixPress(v, forward)) break;
      for (let i = 0; i < 50; i++) {
        await new Promise((r) => setTimeout(r, 50));
        if (!v.seeking && (forward ? v.currentTime > from + 5 : v.currentTime < from - 2 || v.currentTime < 1)) break;
      }
    }
  } finally { netflixLeft = 0; netflixBusy = false; }
}

// One press of Netflix's back or forward 10 seconds button or, while its controls are hidden, of the arrow key that
// does the same. False when the button is there but off.
function netflixPress(v, forward) {
  const button = document.querySelector(forward ? '[data-uia="control-forward10"]' : '[data-uia="control-back10"]');
  if (button) {
    if (button.closest(':disabled, [aria-disabled="true"], [inert]')) return false;
    if (button.getBoundingClientRect().width) { button.click(); return true; }
  }
  // In the floating window the video is away from Netflix's player, which still listens in its page.
  const target = v.ownerDocument === document ? v : document.querySelector(NETFLIX_PLAYER) || document.body;
  const key = forward ? "ArrowRight" : "ArrowLeft", keyCode = forward ? 39 : 37;
  netflixKey = true; // not a shortcut of FFWD's own (see bindingFor)
  try {
    for (const type of ["keydown", "keyup"])
      target.dispatchEvent(new KeyboardEvent(type, { key, code: key, keyCode, which: keyCode, bubbles: true, cancelable: true, composed: true }));
  } finally { netflixKey = false; }
  return true;
}

// The shortcut a keydown stands for, or null. Option with a key that has no Option shortcut is no shortcut at all,
// and Shift+, and Shift+. are < and >, which sites use for other things (speed, on YouTube).
function bindingFor(e) {
  const { keyCode, alt } = keyOf(e);
  const list = tc.settings.keyBindings;
  if (alt && !list.some((item) => item.alt && item.key === keyCode)) return null;
  const item = list.find((item) => item.key === keyCode && !!item.alt === alt);
  if (!item || (e.shiftKey && /^frame/.test(item.action))) return null;
  if (netflixKey) return null;
  if (seekOff() && SEEK_ACTIONS.test(item.action)) {
    // Netflix skips on the plain arrow keys by itself: acting on them too would skip twice.
    if (!netflixSkips(item.action) || (!alt && (keyCode === 37 || keyCode === 39))) return null;
  }
  return item;
}

function defineVideoController() {
  // Data structures
  // ---------------
  // videoController (JS object) instances:
  //   video = AUDIO/VIDEO DOM element
  //   parent = A/V DOM element's parentElement OR
  //            (A/V elements discovered from the Mutation Observer)
  //            A/V element's parentNode OR the node whose children changed.
  //   div = Controller's DOM element (which happens to be a DIV)
  //   speedIndicator = DOM element in the Controller of the speed indicator

  // added to AUDIO / VIDEO DOM elements
  //    vsc = reference to the videoController
  tc.videoController = function (target, parent) {
    if (target.vsc) {
      return target.vsc;
    }

    this.video = target;
    this.parent = target.parentElement || parent;
    const storedSpeed = wantedSpeed(target);
    log("Explicitly setting playbackRate to: " + storedSpeed, 5);
    target.ffwdOwnRate = storedSpeed;
    target.playbackRate = storedSpeed;

    this.div = this.initializeControls();

    var mediaEventAction = function (event) {
      const storedSpeed = wantedSpeed(event.target);
      log("Explicitly setting playbackRate to: " + storedSpeed, 4);
      setSpeed(event.target, storedSpeed);
    };

    target.addEventListener(
      "play",
      (this.handlePlay = mediaEventAction.bind(this))
    );

    target.addEventListener(
      "seeked",
      (this.handleSeek = mediaEventAction.bind(this))
    );

    this.srcObserver = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.type === "attributes" && mutation.attributeName === "src") {
          log("mutation of A/V element", 5);
          var controller = this.div;
          if (!mutation.target.src && !mutation.target.currentSrc) {
            controller.classList.add("vsc-nosource");
          } else {
            controller.classList.remove("vsc-nosource");
            placeOverlay(this.video, this.panel);
          }
        }
      });
    });
    this.srcObserver.observe(target, {
      attributeFilter: ["src"]
    });
    // currentSrc is no attribute: a video fed by <source> children added later, or by srcObject, only shows it
    // has something to play when it starts loading.
    this.handleLoad = (e) => {
      // A new source: for a moment, a speed the site or the browser sets is a reset, not the user's choice (see
      // siteReset). The browser puts the speed back to 1x as it drops the old source, after "emptied".
      if (e && (e.type === "loadstart" || e.type === "emptied")) target.ffwdLoadAt = performance.now();
      if ((target.currentSrc || target.srcObject || target.src) && this.div.classList.contains("vsc-nosource")) {
        this.div.classList.remove("vsc-nosource");
        placeOverlay(this.video, this.panel);
      }
    };
    target.addEventListener("emptied", this.handleLoad);
    target.addEventListener("loadstart", this.handleLoad);
    target.addEventListener("loadedmetadata", this.handleLoad);

    ensureSwipeListener(target.ownerDocument);
    ensureSwipeListener(document);
    try {
      if (inIframe()) ensureSwipeListener(window.top.document);
    } catch (e) {}

    // Last, once the controller is complete: a half-built one would stop the shortcuts for every video on the page.
    tc.mediaElements.push(target);
    startExtras();
  };

  tc.videoController.prototype.remove = function () {
    this.div.remove();
    this.video.removeEventListener("play", this.handlePlay);
    this.video.removeEventListener("seeked", this.handleSeek);
    if (this.handleLoad) {
      this.video.removeEventListener("emptied", this.handleLoad);
      this.video.removeEventListener("loadstart", this.handleLoad);
      this.video.removeEventListener("loadedmetadata", this.handleLoad);
    }
    if (this.srcObserver) this.srcObserver.disconnect();
    if (this.stopFollowing) this.stopFollowing();
    delete this.video.vsc;
    let idx = tc.mediaElements.indexOf(this.video);
    if (idx != -1) {
      tc.mediaElements.splice(idx, 1);
    }
  };

  tc.videoController.prototype.initializeControls = function () {
    log("initializeControls Begin", 5);
    const document = this.video.ownerDocument;
    const speed = this.video.playbackRate.toFixed(2);
    var top = Math.max(this.video.offsetTop, 0) + "px",
      left = Math.max(this.video.offsetLeft, 0) + "px";

    log("Speed variable set to: " + speed, 5);

    var wrapper = document.createElement("div");
    wrapper.classList.add("vsc-controller");
    // The overlay is drawn by the panel inside, out of the page's flow: the wrapper itself takes no room. Pages that
    // size every div in their player (Prime Video makes each one the player's full height) would otherwise have it
    // push the video below the player, where it shows as black.
    wrapper.style.setProperty("height", "0", "important");
    wrapper.style.setProperty("min-height", "0", "important");

    if (!this.video.src && !this.video.currentSrc) {
      wrapper.classList.add("vsc-nosource");
    }

    if (tc.settings.startHidden) {
      wrapper.classList.add("vsc-hidden");
    }

    var shadow = wrapper.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    // The stylesheet's text, not its address: the page can read this shadow root, and in Firefox the address holds
    // an id unique to this browser, which sites could use to follow the user from site to site.
    extensionCss("shadow.css").then((css) => { style.textContent = css; });
    const panel = document.createElement("div");
    panel.id = "controller";
    this.panel = panel;
    Object.assign(panel.style, { top, left, opacity: tc.settings.controllerOpacity });
    const label = document.createElement("span");
    label.className = "draggable";
    label.dataset.action = "scrub";
    label.title = "Drag left or right to change the speed. Double-click for 1×. Option-click to swap with the time left.";
    // Each of the two places holds both figures; which one shows is up to shadow.css (the "swapped" class).
    const short = document.createElement("span"), long = document.createElement("span"), bigLeft = document.createElement("span");
    short.className = "short";
    long.className = "long";
    bigLeft.className = "tl";
    label.append(short, long, bigLeft);
    const buttons = document.createElement("span");
    buttons.id = "controls";
    const icons = {
      rewind: "M11 6 5 12l6 6M19 6l-6 6 6 6",
      slower: "M6 12h12",
      faster: "M12 6v12M6 12h12",
      advance: "M13 6l6 6-6 6M5 6l6 6-6 6",
      display: "M7 7l10 10M17 7 7 17" };
    const labels = { rewind: "Rewind", slower: "Slower", faster: "Faster", advance: "Advance", display: "Hide" };
    const topRow = document.createElement("div");
    topRow.id = "top";
    for (const [action, cls] of [["rewind", "rw"], ["slower", ""], ["faster", ""], ["advance", "rw"], ["display", "hideButton"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.action = action;
      button.className = cls;
      // Not where they could do nothing: Netflix's previews, and the copy in a window opened from it (see seekOff).
      if (seekOff() && cls === "rw" && !netflixSkips(action)) button.style.display = "none";
      button.title = labels[action];
      button.setAttribute("aria-label", labels[action]);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", icons[action]);
      svg.append(path);
      button.append(svg);
      (action === "display" ? topRow : buttons).append(button);
    }
    const remaining = document.createElement("span"), smallLeft = document.createElement("span"), smallSpeed = document.createElement("span");
    remaining.className = "left";
    smallLeft.className = "tl";
    smallSpeed.className = "sp";
    remaining.append(smallLeft, smallSpeed);
    // Written in both places; the panel is told when there is none (a live stream), so neither place shows an
    // empty figure.
    this.timeLeft = {
      get textContent() { return smallLeft.textContent; },
      set textContent(t) { smallLeft.textContent = bigLeft.textContent = t; panel.classList.toggle("notime", !t); }
    };
    // The FFWD mark, left of the speed: a double-click opens this video in the FFWD app.
    const mark = document.createElement("span");
    mark.className = "ffwdMark";
    mark.title = "Click to show or hide the time left. Double-click to open in FFWD.";
    mark.setAttribute("role", "button");
    mark.setAttribute("aria-label", "Open in FFWD (double-click)");
    const markSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    markSvg.setAttribute("viewBox", "0 0 128 128");
    markSvg.setAttribute("aria-hidden", "true");
    const markBg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    for (const [k, val] of Object.entries({ x: 4, y: 4, width: 120, height: 120, rx: 28 })) markBg.setAttribute(k, val);
    const markFg = document.createElementNS("http://www.w3.org/2000/svg", "path");
    markFg.setAttribute("d", "M29 34 L67 64 L29 94 Z M67 34 L105 64 L67 94 Z");
    markSvg.append(markBg, markFg);
    mark.append(markSvg);
    mark.addEventListener("mousedown", (e) => e.stopPropagation(), true);
    // One click folds the time left away or back, for every video and tab (a double-click toggles twice: no change).
    panel.classList.toggle("noleft", !tc.settings.showTimeLeft);
    mark.addEventListener("click", (e) => {
      e.stopPropagation();
      tc.settings.showTimeLeft = !tc.settings.showTimeLeft;
      panel.classList.toggle("noleft", !tc.settings.showTimeLeft);
      chrome.storage.sync.set({ showTimeLeft: tc.settings.showTimeLeft });
    }, true);
    mark.addEventListener("dblclick", (e) => {
      e.stopPropagation();
      e.preventDefault();
      // Only a real double-click: the page can reach this mark and could fake one.
      if (e.isTrusted) toExtension({ ffwdOpen: true });
    }, true);
    // The time left sits under the speed (see shadow.css), so the speed stays in the middle of the top row.
    topRow.prepend(mark, label);
    panel.append(topRow, buttons, remaining);
    shadow.append(style, panel);
    panel.classList.toggle("swapped", tc.settings.swapTimeLeft);
    panel.classList.add("notime");
    // Option-click: the speed and the time left trade places, for every video and tab, until Option-clicked again.
    // Dragging the speed changes it; dragging the rest of the panel moves the overlay.
    label.addEventListener("mousedown", (e) => {
      if (e.altKey && e.button === 0) {
        e.stopPropagation();
        e.preventDefault();
        tc.settings.swapTimeLeft = !tc.settings.swapTimeLeft;
        panel.classList.toggle("swapped", tc.settings.swapTimeLeft);
        chrome.storage.sync.set({ swapTimeLeft: tc.settings.swapTimeLeft });
        return;
      }
      runAction("scrub", false, e);
      e.stopPropagation();
    }, true);
    label.addEventListener("dblclick", (e) => {
      if (e.altKey) { e.stopPropagation(); return; }
      runAction("reset", 1, e);
      e.stopPropagation();
    }, true);
    panel.addEventListener("mousedown", (e) => {
      if (e.target === panel || e.target === topRow) runAction("drag", false, e);
    });
    // Pressing a button, the FFWD mark or the time left and then dragging moves the overlay too; a press without
    // movement is still a click. The click that ends a drag is swallowed here, before the button hears it.
    const video = this.video;
    panel.addEventListener("mousedown", (e) => {
      if (e.button === 0 && e.target.closest && e.target.closest("button, .ffwdMark, .left, #controls")) handleHoldDrag(video, panel, e);
    }, true);
    this.stopFollowing = followOverlay(video, panel);
    panel.addEventListener("click", (e) => {
      if (panel.ffwdMoved) {
        panel.ffwdMoved = false;
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    }, true);
    panel.addEventListener("dblclick", (e) => {
      if (panel.ffwdMovedAt && Date.now() - panel.ffwdMovedAt < 600) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    }, true);

    shadow.querySelectorAll("button").forEach(function (button) {
      button.addEventListener(
        "click",
        (e) => {
          runAction(
            e.target.dataset["action"],
            getKeyBindings(e.target.dataset["action"]),
            e
          );
          e.stopPropagation();
        },
        true
      );
    });

    panel.addEventListener("click", (e) => e.stopPropagation(), false);
    panel.addEventListener("mousedown", (e) => e.stopPropagation(), false);

    // Idle shows the speed without trailing zeros (1.5×); hovering or dragging shows two decimals (1.50×), so the
    // width holds still while it changes.
    this.speedIndicator = {
      get textContent() { return long.textContent.replace("×", ""); },
      set textContent(t) { const n = Number(t); long.textContent = n.toFixed(2) + "×"; short.textContent = smallSpeed.textContent = Number(n.toFixed(2)) + "×"; }
    };
    this.speedIndicator.textContent = speed;
    var fragment = document.createDocumentFragment();
    fragment.appendChild(wrapper);

    if (feedSite) {
      wrapper.classList.remove("vsc-nosource");
      wrapper.style.cssText = "position:fixed;z-index:2147483647;width:0;height:0";
      panel.style.top = panel.style.left = "0px";
      return wrapper;
    }
    // A site's page can lack the elements its own placement expects (a player still being built): the overlay then
    // goes where it goes everywhere else.
    try {
      switch (true) {
        case location.hostname == "www.amazon.com":
        case /hbogo\./.test(location.hostname):
          // insert before parent to bypass overlay
          this.parent.parentElement.insertBefore(fragment, this.parent);
          break;
        case onNetflix: {
          // Netflix's player lays its controls and a full-size click layer over the video's box, and the video's own
          // container takes no pointer events, so an overlay in there could not be hovered, clicked or dragged. It
          // goes on top of the whole player instead, below the back arrow, and takes pointer events itself.
          const player = this.video.closest(NETFLIX_PLAYER);
          if (!player) { this.parent.insertBefore(fragment, this.parent.firstChild); break; }
          wrapper.style.setProperty("position", "absolute", "important");
          wrapper.style.setProperty("top", "70px", "important");
          wrapper.style.setProperty("left", "0", "important");
          wrapper.style.setProperty("z-index", "2147483647", "important");
          wrapper.style.setProperty("pointer-events", "auto", "important");
          panel.style.top = panel.style.left = "0px";
          player.appendChild(fragment);
          break;
        }
        case location.hostname == "www.facebook.com":
          // this is a monstrosity but new FB design does not have *any*
          // semantic handles for us to traverse the tree, and deep nesting
          // that we need to bubble up from to get controller to stack correctly
          let p = this.parent.parentElement.parentElement.parentElement
            .parentElement.parentElement.parentElement.parentElement;
          p.insertBefore(fragment, p.firstChild);
          break;
        case location.hostname == "tv.apple.com":
          // insert after parent for correct stacking context
          this.parent.getRootNode().querySelector(".scrim").prepend(fragment);
        default:
          // Note: when triggered via a MutationRecord, it's possible that the
          // target is not the immediate parent. This appends the controller as
          // the first element of the target, which may not be the parent.
          this.parent.insertBefore(fragment, this.parent.firstChild);
      }
    } catch (e) {
      log("Overlay placed in the video's parent: " + e, 3);
      if (wrapper.parentNode === fragment) this.parent.insertBefore(wrapper, this.parent.firstChild);
    }
    liftAboveYoutubeControls(this.video, wrapper, panel, document);
    return wrapper;
  };
}

// YouTube's newer embedded player draws its controls in a layer of their own over the whole frame, outside the
// player, and marks the player ytp-autohide for good: an overlay inside the player sat under that layer, hidden and
// not clickable. Once that layer is there (it can come after the video), the overlay goes above it, pinned to the
// frame, and its home is the video's top left corner, below the video's title. Settings' place, or a place the user
// dragged it to, is then measured from there again (see placeOverlay).
function liftAboveYoutubeControls(video, wrapper, panel, doc) {
  if (!/(^|\.)youtube(-nocookie)?\.com$/.test(location.hostname) || !/^\/embed\//.test(location.pathname)) return;
  const win = doc.defaultView;
  const home = () => {
    if (!wrapper.isConnected || panel.ffwdUserMoved || panel.classList.contains("dragging") || panel.classList.contains("scrubbing")) return;
    const r = video.getBoundingClientRect();
    panel.style.left = Math.max(0, Math.round(r.left)) + "px";
    panel.style.top = Math.max(0, Math.round(r.top)) + 50 + "px";
    panel.ffwdHome = null;
    placeOverlay(video, panel);
  };
  const lift = () => {
    if (!wrapper.isConnected || !doc.getElementById("player-control-overlay") || !doc.body) return false;
    for (const [k, v] of [["position", "fixed"], ["top", "0"], ["left", "0"], ["z-index", "2147483647"], ["pointer-events", "auto"]])
      wrapper.style.setProperty(k, v, "important");
    doc.body.appendChild(wrapper);
    home();
    win.addEventListener("resize", home);
    return true;
  };
  if (lift()) return;
  const watch = new win.MutationObserver(() => { if (lift()) watch.disconnect(); });
  watch.observe(doc, { childList: true, subtree: true });
  setTimeout(() => watch.disconnect(), 30000);
}

const matchOperatorsRe = /[|\\{}()[\]^$+*?.]/g;
function escapeStringRegExp(str) {
  return str.replace(matchOperatorsRe, "\\$&");
}

// A blocklist line in /pattern/flags form, as Settings describes it, is a regular expression with those flags.
// Other lines that start with a slash (such as /watch) are read as a pattern the way they always were. The g flag is
// dropped, so test() does not remember where it last matched.
function toRegExp(line) {
  const m = /^\/(.*)\/([gimsuy]*)$/.exec(line);
  return m ? new RegExp(m[1], m[2].replace(/g/g, "")) : new RegExp(line);
}

function isBlacklisted() {
  return tc.settings.blacklist.split("\n").some((match) => {
    match = match.replace(regStrip, "");
    if (match.length == 0) return false;
    let regexp;
    try {
      regexp = match.startsWith("/") ? toRegExp(match) : new RegExp(escapeStringRegExp(match));
    } catch (err) {
      return false;
    }
    return regexp.test(location.href);
  });
}

// The speed the user chose in this page, by any means. A player that plays one video after another (YouTube Shorts,
// the next video on a watch page) goes on at it, and with "Remember playback speed" on, at the one kept for the site.
var pageSpeed = 0;
function wantedSpeed(video) {
  if (tc.settings.rememberSpeed) return tc.settings.lastSpeed;
  return pageSpeed || tc.settings.speeds[video.currentSrc] || 1.0;
}

// Players such as YouTube put the speed back to 1x as they load the next video. A change this extension did not
// make, in the first seconds of a new source, is that reset: the chosen speed goes back on, and the reset is not
// saved as the user's speed. A change at any other time (the site's own speed menu) is the user's.
function siteReset(video) {
  const rate = Number(video.playbackRate.toFixed(2));
  if (rate === video.ffwdOwnRate || !video.ffwdLoadAt || performance.now() - video.ffwdLoadAt > 3000) return false;
  if (!tc.settings.rememberSpeed && !pageSpeed) return false;
  const want = wantedSpeed(video);
  if (!(want > 0) || Math.abs(want - rate) < 0.005) return false;
  video.ffwdOwnRate = want;
  video.playbackRate = want;
  return true;
}

var coolDown = false;
function refreshCoolDown() {
  log("Begin refreshCoolDown", 5);
  if (coolDown) {
    clearTimeout(coolDown);
  }
  coolDown = setTimeout(function () {
    coolDown = false;
  }, 1000);
  log("End refreshCoolDown", 5);
}

// The last speed is written to the synced settings a moment after the speed settles, not on every change: dragging
// the speed changes it dozens of times a second, and the browser allows only so many synced writes a minute.
var lastSpeedTimer = null;
function saveLastSpeed() {
  clearTimeout(lastSpeedTimer);
  lastSpeedTimer = setTimeout(flushLastSpeed, 800);
}
function flushLastSpeed() {
  if (!lastSpeedTimer) return;
  clearTimeout(lastSpeedTimer);
  lastSpeedTimer = null;
  const speed = tc.settings.lastSpeed;
  chrome.storage.sync.set({ lastSpeed: speed }, function () {
    log("Speed setting saved: " + speed, 5);
  });
}
// A speed changed just before the tab closes or is hidden is not lost.
addEventListener("pagehide", flushLastSpeed);
document.addEventListener("visibilitychange", () => { if (document.hidden) flushLastSpeed(); });

// Each document gets one ratechange listener, on itself: a rate change in a frame's document does not reach the
// page above it.
var listeningDocs = new WeakSet();
function setupListener(doc) {
  if (listeningDocs.has(doc)) return;
  listeningDocs.add(doc);
  /**
   * This function is run whenever a video speed rate change occurs.
   * It is used to update the speed that shows up in the display as well as save
   * that latest speed into the local storage.
   *
   * @param {*} video The video element to update the speed indicators for.
   */
  function updateSpeedFromEvent(video) {
    // It's possible to get a rate change on a VIDEO/AUDIO that doesn't have
    // a video controller attached to it.  If we do, ignore it.
    if (!video.vsc)
      return;
    if (siteReset(video)) return;
    var speedIndicator = video.vsc.speedIndicator;
    var src = video.currentSrc;
    var speed = Number(video.playbackRate.toFixed(2));
    pageSpeed = speed;

    log("Playback rate changed to " + speed, 4);

    log("Updating controller with new speed", 5);
    speedIndicator.textContent = speed.toFixed(2);
    tc.settings.speeds[src] = speed;
    log("Storing lastSpeed in settings for the rememberSpeed feature", 5);
    tc.settings.lastSpeed = speed;
    log("Syncing chrome settings for lastSpeed", 5);
    saveLastSpeed();
    saveSiteSpeed(speed);
    // show the controller for 1000ms if it's hidden.
    runAction("blink", null, null);
  }

  doc.addEventListener(
    "ratechange",
    function (event) {
      if (coolDown) {
        log("Speed event propagation blocked", 4);
        event.stopImmediatePropagation();
      }
      var video = event.target;

      /**
       * If the last speed is forced, only update the speed based on events created by
       * video speed instead of all video speed change events.
       */
      if (tc.settings.forceLastSavedSpeed) {
        if (event.detail && event.detail.origin === "videoSpeed") {
          video.playbackRate = event.detail.speed;
          updateSpeedFromEvent(video);
        } else {
          video.playbackRate = tc.settings.lastSpeed;
        }
        event.stopImmediatePropagation();
      } else {
        updateSpeedFromEvent(video);
      }
    },
    true
  );
}

function initializeWhenReady(document) {
  log("Begin initializeWhenReady", 5);
  if (isBlacklisted()) {
    return;
  }
  window.addEventListener('load', () => {
    initializeNow(window.document);
  });
  if (document) {
    if (document.readyState === "complete") {
      initializeNow(document);
    } else {
      document.onreadystatechange = () => {
        if (document.readyState === "complete") {
          initializeNow(document);
        }
      };
    }
  }
  log("End initializeWhenReady", 5);
}
// Safari has no requestIdleCallback: a short timeout does the same job there.
function idleCallback(cb, options) {
  if (window.requestIdleCallback) return window.requestIdleCallback(cb, options);
  return setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 0 }), 1);
}

function inIframe() {
  try {
    return window.self !== window.top;
  } catch (e) {
    return true;
  }
}
function getShadow(parent) {
  let result = [];
  function getChild(parent) {
    if (parent.firstElementChild) {
      var child = parent.firstElementChild;
      do {
        result.push(child);
        getChild(child);
        if (child.shadowRoot) {
          result.push(getShadow(child.shadowRoot));
        }
        child = child.nextElementSibling;
      } while (child);
    }
  }
  getChild(parent);
  return result.flat(Infinity);
}

function initializeNow(document) {
  log("Begin initializeNow", 5);
  if (!tc.settings.enabled) return;
  // enforce init-once due to redundant callers
  if (!document.body || document.body.classList.contains("vsc-initialized")) {
    return;
  }
  setupListener(document);
  document.body.classList.add("vsc-initialized");
  log("initializeNow: vsc-initialized added to document body", 5);

  if (document === window.document) {
    defineVideoController();
  } else {
    // As text, not by address (see initializeControls).
    const style = document.createElement("style");
    extensionCss("inject.css").then((css) => { style.textContent = css; });
    (document.head || document.documentElement).appendChild(style);
  }
  var docs = Array(document);
  try {
    if (inIframe()) docs.push(window.top.document);
  } catch (e) {}

  docs.forEach(function (doc) {
    // Ahead of the page's own key listeners (see onKeys).
    const win = doc.defaultView || window;
    for (const type of ["keydown", "keypress", "keyup"]) onKeys(win, type, holdBackKey);
    win.addEventListener("blur", () => heldKeys.clear()); // a key let go in another window sends no keyup here
    if (doc !== document) win.addEventListener("ffwd-held-key", () => heardHeldKey(win));
    onKeys(
      win,
      "keydown",
      function (event) {
        // Only a key the user pressed: a page could fake one to reach players in other sites' frames.
        if (!event.isTrusted) return;
        // Option (Alt) with a key is a shortcut of its own, as in the FFWD app (Option-P: picture in picture).
        const { keyCode, alt } = keyOf(event);
        log("Processing keydown event: " + keyCode, 6);

        // Ignore if following modifier is active (Option only counts with a key that has an Option shortcut).
        if (
          !event.getModifierState ||
          (alt && !tc.settings.keyBindings.some((item) => item.alt && item.key === keyCode)) ||
          event.getModifierState("Control") ||
          event.getModifierState("Fn") ||
          event.getModifierState("Meta") ||
          event.getModifierState("Hyper") ||
          event.getModifierState("OS")
        ) {
          log("Keydown event ignored due to active modifier: " + keyCode, 5);
          return;
        }

        // Ignore keydown event if typing in an input box. An input inside a web component's shadow root shows up
        // here as the component itself, so the first element on the event's path is the one looked at.
        const typed = (event.composedPath && event.composedPath()[0]) || event.target;
        if (
          typed.nodeName === "INPUT" ||
          typed.nodeName === "TEXTAREA" ||
          typed.nodeName === "SELECT" ||
          typed.isContentEditable
        ) {
          return false;
        }

        // Ignore keydown event if typing in a page without vsc
        if (!tc.mediaElements.length) {
          // No video in this page itself: T and ` go to a player in an embedded frame, if there is one.
          if (window === window.top) {
            const it = bindingFor(event);
            if (it && (it.action === "ambient" || it.action === "theatre")) askFrames(it.action === "ambient", keyStampOf(event));
            if (it && it.action === "pip") { const stamp = keyStampOf(event); setTimeout(() => { if (document.documentElement.getAttribute("data-ffwd-key") !== stamp) tellFrames({ pip: true }); }, 0); }
            // Any other shortcut goes to a player in an embedded frame from another site (a YouTube embed that
            // started from a click on the page, so the keys are still the page's), unless a copy of this script in
            // a frame of the same site has acted on it already.
            else if (it && it.action !== "ambient" && it.action !== "theatre") {
              const stamp = keyStampOf(event), root = document.documentElement;
              setTimeout(() => { if (root.getAttribute("data-ffwd-acted") !== stamp && root.getAttribute("data-ffwd-key") !== stamp) tellFrames({ key: { action: it.action, value: it.value } }); }, 0);
            }
          }
          return false;
        }

        const item = bindingFor(event);
        if (item) {
          keyStamp = keyStampOf(event);
          try { runAction(item.action, item.value); } finally { markActed(keyStamp); keyStamp = null; }
          // With the YouTube override on, FFWD's theatre mode replaces the site's, so the site must not see the key.
          if (item.force === "true" || (item.action === "theatre" && tc.settings.theatreOverride)) {
            // disable websites key bindings
            holdKey(event);
          }
        }

        return false;
      }
    );
  });

  function checkForVideo(node, parent, added) {
    // A video on its way to or from the floating player keeps its controller.
    if (node.ffwdInPip) return;
    // Only proceed with supposed removal if node is missing from DOM
    if (!added && document.body.contains(node)) {
      return;
    }
    if (
      node.nodeName === "VIDEO" ||
      (node.nodeName === "AUDIO" && tc.settings.audioBoolean)
    ) {
      if (added) {
        node.vsc = new tc.videoController(node, parent);
      } else {
        if (node.vsc) {
          node.vsc.remove();
        }
      }
    } else if (node.children != undefined) {
      for (var i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        checkForVideo(child, child.parentNode || parent, added);
      }
    }
  }

  var observer = new MutationObserver(function (mutations) {
    // Process the DOM nodes lazily
    idleCallback(
      (_) => {
        let ariaDone = false;
        mutations.forEach(function (mutation) {
          switch (mutation.type) {
            case "childList":
              mutation.addedNodes.forEach(function (node) {
                if (typeof node === "function") return;
                checkForVideo(node, node.parentNode || mutation.target, true);
              });
              mutation.removedNodes.forEach(function (node) {
                if (typeof node === "function") return;
                checkForVideo(node, node.parentNode || mutation.target, false);
              });
              break;
            case "attributes":
              // Once per batch, and only for a first video whose controller is missing or was taken out of the
              // page: a healthy one keeps its place and state (menus and tooltips set aria-hidden all the time).
              if (
                !ariaDone &&
                mutation.target.attributes["aria-hidden"] &&
                mutation.target.attributes["aria-hidden"].value == "false"
              ) {
                ariaDone = true;
                var flattenedNodes = getShadow(document.body);
                var node = flattenedNodes.filter(
                  (x) => x.tagName == "VIDEO"
                )[0];
                if (node && !(node.vsc && node.vsc.div && node.vsc.div.isConnected)) {
                  if (node.vsc)
                    node.vsc.remove();
                  checkForVideo(node, node.parentNode || mutation.target, true);
                }
              }
              break;
          }
        });
      },
      { timeout: 1000 }
    );
  });
  observer.observe(document, {
    attributeFilter: ["aria-hidden"],
    childList: true,
    subtree: true
  });

  if (tc.settings.audioBoolean) {
    var mediaTags = document.querySelectorAll("video,audio");
  } else {
    var mediaTags = document.querySelectorAll("video");
  }

  mediaTags.forEach(function (video) {
    video.vsc = new tc.videoController(video);
  });

  var frameTags = document.getElementsByTagName("iframe");
  Array.prototype.forEach.call(frameTags, function (frame) {
    // Ignore frames we don't have permission to access (different origin).
    try {
      var childDocument = frame.contentDocument;
    } catch (e) {
      return;
    }
    initializeWhenReady(childDocument);
  });
  log("End initializeNow", 5);
}

// The playback speeds this extension sets: Chrome allows 0.0625 to 16
// (https://cs.chromium.org/chromium/src/third_party/blink/renderer/core/html/media/html_media_element.cc?gsn=kMinRate&l=165).
const MIN_SPEED = 0.07, MAX_SPEED = 16;
function clampSpeed(s) {
  return Math.min(MAX_SPEED, Math.max(MIN_SPEED, s));
}

function setSpeed(video, speed) {
  log("setSpeed started: " + speed, 5);
  var speedvalue = speed.toFixed(2);
  if (feedSite) setFeedRate(video, Number(speedvalue));
  else if (tc.settings.forceLastSavedSpeed) {
    video.dispatchEvent(
      new CustomEvent("ratechange", {
        detail: { origin: "videoSpeed", speed: speedvalue }
      })
    );
  } else {
    video.ffwdOwnRate = Number(speedvalue);
    video.playbackRate = Number(speedvalue);
  }
  pageSpeed = Number(speedvalue);
  var speedIndicator = video.vsc.speedIndicator;
  speedIndicator.textContent = speedvalue;
  tc.settings.lastSpeed = speed;
  refreshCoolDown();
  log("setSpeed finished: " + speed, 5);
}

function runAction(action, value, e) {
  log("runAction Begin", 5);

  const throughNetflix = netflixSkips(action);
  if (seekOff() && SEEK_ACTIONS.test(action) && !throughNetflix) return;
  if (action === "theatre") return toggleTheatre(false);
  if (action === "ambient") return toggleTheatre(true);
  if (action === "pip") return togglePip();

  var mediaTags = tc.mediaElements;

  // Get the controller that was used if called from a button press event e
  if (e) {
    var targetController = e.target.getRootNode().host;
  }

  const mute = action === "muted" ? muteChange() : null;

  mediaTags.forEach(function (v) {
    if (!v.vsc) return;
    var controller = v.vsc.div;

    // Don't change video speed if the video has a different controller
    if (e && !(targetController == controller)) {
      return;
    }

    // One player only: a leftover preview would otherwise skip a second time.
    if (throughNetflix && !v.ffwdInPip && !v.closest(NETFLIX_PLAYER)) return;

    showController(controller);

    if (throughNetflix) {
      netflixSkip(v, action === "rewind" ? -value : value);
    } else if (action === "rewind") {
      log("Rewind", 5);
      v.currentTime -= value;
    } else if (action === "advance") {
      log("Fast forward", 5);
      v.currentTime += value;
    } else if (action === "faster") {
      log("Increase speed", 5);
      setSpeed(v, clampSpeed((v.playbackRate < 0.1 ? 0.0 : v.playbackRate) + value));
    } else if (action === "slower") {
      log("Decrease speed", 5);
      setSpeed(v, clampSpeed(v.playbackRate - value));
    } else if (action === "reset") {
      log("Reset speed", 5);
      resetSpeed(v, 1.0);
    } else if (action === "display") {
      log("Showing controller", 5);
      controller.classList.add("vsc-manual");
      controller.classList.toggle("vsc-hidden");
      // A panel that was hidden could not be measured: put it where Settings say now that it shows.
      placeOverlay(v, v.vsc.panel);
    } else if (action === "blink") {
      log("Showing controller momentarily", 5);
      // if vsc is hidden, show it briefly to give the use visual feedback that the action is excuted.
      if (
        controller.classList.contains("vsc-hidden") ||
        controller.blinkTimeOut !== undefined
      ) {
        clearTimeout(controller.blinkTimeOut);
        controller.classList.remove("vsc-hidden");
        placeOverlay(v, v.vsc.panel);
        controller.blinkTimeOut = setTimeout(
          () => {
            controller.classList.add("vsc-hidden");
            controller.blinkTimeOut = undefined;
          },
          value ? value : 1000
        );
      }
    } else if (action === "drag") {
      handleDrag(v, e);
    } else if (action === "scrub") {
      handleScrub(v, e);
    } else if (action === "fast") {
      resetSpeed(v, value);
    } else if (action === "pause") {
      pause(v);
    } else if (action === "muted") {
      setMuted(v, mute);
    } else if (action === "mark") {
      setMark(v);
    } else if (action === "jump") {
      jumpToMark(v);
    } else if (action === "frameBack" || action === "frameForward") {
      frameStep(v, action === "frameForward" ? 1 : -1);
    }
  });
  log("runAction End", 5);
}

function pause(v) {
  if (v.paused) {
    log("Resuming video", 5);
    v.play();
  } else {
    log("Pausing video", 5);
    v.pause();
  }
}

// Reset (D) and Preferred speed (R) toggle: pressing the key again goes back
// to the speed the video had before the first press.
function resetSpeed(v, target) {
  const vsc = v.vsc || v;
  if (v.playbackRate === target && vsc.speedBeforeToggle !== undefined) {
    const back = vsc.speedBeforeToggle;
    vsc.speedBeforeToggle = undefined;
    log("Toggling playback speed back to " + back, 4);
    setSpeed(v, back);
  } else if (v.playbackRate !== target) {
    vsc.speedBeforeToggle = v.playbackRate;
    log("Toggling playback speed to " + target, 4);
    setSpeed(v, target);
  }
}

// What the mute key does now: the video being watched decides. With sound, everything in the page goes quiet; silent,
// it alone gets its sound back, so a muted advert or preview beside it stays muted.
function muteChange() {
  const list = tc.mediaElements, video = theatreVideo() || list.find((v) => !v.paused && !v.muted) || list.find((v) => !v.paused) || list[0];
  return { video, on: !!video && !video.muted };
}

function setMuted(v, change) {
  if (!change.on && v !== change.video) return;
  // YouTube's player keeps its own note of the sound (its speaker icon, the next video), so its own button is pressed.
  const button = v.muted !== change.on && v.closest && v.closest(".html5-video-player")?.querySelector(".ytp-mute-button");
  if (button) button.click();
  if (v.muted !== change.on) v.muted = change.on;
  v.ffwdMuted = change.on; // so a key from the page around an embedded player still finds it (see m.key)
  if (v === change.video && v.localName === "video") swipeNote(v, change.on ? "Muted" : "Sound on");
}

function setMark(v) {
  log("Adding marker", 5);
  v.vsc.mark = v.currentTime;
}

function jumpToMark(v) {
  log("Recalling marker", 5);
  if (v.vsc.mark && typeof v.vsc.mark === "number") {
    v.currentTime = v.vsc.mark;
  }
}

// Moving the overlay by hand: from where it was when the press began, by how far the pointer has gone. It stays
// inside the video. The pointer is followed in the overlay's own window (a frame's page, or the page a video in the
// floating window came from). Where it is dropped becomes its place on every video (see rememberOverlayPlace).
function startMove(video, panel) {
  const top0 = parseFloat(panel.style.top || 0), left0 = parseFloat(panel.style.left || 0);
  // Where the site's own rules put it, for a drag back to the top left corner.
  if (!panel.ffwdHome) panel.ffwdHome = [panel.style.left, panel.style.top];
  let moved = false;
  const moveBy = (dx, dy) => {
    moved = true;
    panel.ffwdUserMoved = true;
    panel.style.left = left0 + dx + "px";
    panel.style.top = top0 + dy + "px";
    keepInVideo(video, panel);
  };
  // Called when the press ends: saved once per drag, not while it moves (synced settings allow few writes a minute).
  moveBy.done = () => { if (moved) rememberOverlayPlace(video, panel); };
  return moveBy;
}

// The place the overlay was dropped, as Settings › Overlay position holds it (0 to 1 across and down the video), so
// every video on every site, and Firefox on the user's other computers through Sync, puts it there too.
function rememberOverlayPlace(video, panel) {
  const v = overlayBox(video), p = panel.getBoundingClientRect();
  if (v.width < 120 || v.height < 60 || !p.width) return;
  // The reverse of placeOverlay's reckoning, so the overlay does not jump when it is placed from the saved value.
  const across = (p.left - v.left - 15) / Math.max(1, v.width - p.width - 25);
  const down = (p.top - v.top - 10) / Math.max(1, v.height - p.height - 20);
  const x = Math.round(clampTo(across, 0, 1) * 1000) / 1000, y = Math.round(clampTo(down, 0, 1) * 1000) / 1000;
  tc.settings.overlayX = x;
  tc.settings.overlayY = y;
  // From here on it follows the video from that place, as one put there by Settings does.
  panel.ffwdUserMoved = false;
  placeOverlay(video, panel);
  chrome.storage.sync.set({ overlayX: x, overlayY: y });
}

function handleDrag(video, e) {
  const shadowController = video.vsc.panel;
  const win = shadowController.ownerDocument.defaultView;

  shadowController.classList.add("dragging");

  const initialMouseXY = [e.clientX, e.clientY];
  const moveBy = startMove(video, shadowController);

  const startDragging = (e) => {
    // The release was missed (e.g. the page started its own drag): let go.
    if (e.buttons === 0) return stopDragging();
    moveBy(e.clientX - initialMouseXY[0], e.clientY - initialMouseXY[1]);
  };

  const stopDragging = () => {
    win.removeEventListener("mousemove", startDragging, true);
    win.removeEventListener("mouseup", stopDragging, true);
    win.removeEventListener("blur", stopDragging);
    win.removeEventListener("dragstart", blockDrag, true);
    win.removeEventListener("dragend", stopDragging, true);

    shadowController.classList.remove("dragging");
    moveBy.done();
  };

  const blockDrag = (ev) => ev.preventDefault();
  win.addEventListener("dragstart", blockDrag, true);
  win.addEventListener("dragend", stopDragging, true);
  win.addEventListener("mouseup", stopDragging, true);
  win.addEventListener("blur", stopDragging);
  win.addEventListener("mousemove", startDragging, true);
  e.preventDefault();
}

// A press on one of the overlay's buttons that turns into a drag (5 px or more) moves the overlay.
function handleHoldDrag(video, panel, e) {
  const x0 = e.clientX, y0 = e.clientY, moveBy = startMove(video, panel), win = panel.ownerDocument.defaultView;
  let moving = false;
  panel.ffwdMoved = false;
  const move = (ev) => {
    if (ev.buttons === 0) return stop();
    const dx = ev.clientX - x0, dy = ev.clientY - y0;
    if (!moving) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return;
      moving = true;
      panel.ffwdMoved = true;
      panel.classList.add("dragging");
    }
    ev.preventDefault();
    moveBy(dx, dy);
  };
  const stop = () => {
    win.removeEventListener("mousemove", move, true);
    win.removeEventListener("mouseup", stop, true);
    win.removeEventListener("blur", stop);
    panel.classList.remove("dragging");
    if (moving) {
      moveBy.done();
      panel.ffwdMovedAt = Date.now();
      // If no click follows (released outside the button), don't swallow the next real one.
      setTimeout(() => { panel.ffwdMoved = false; }, 50);
    }
  };
  win.addEventListener("mousemove", move, true);
  win.addEventListener("mouseup", stop, true);
  win.addEventListener("blur", stop);
}

// The box the overlay's place is reckoned in: the video, or in a feed, where the overlay stays in the window as posts
// scroll past, the part of it that shows.
function overlayBox(video) {
  const r = video.getBoundingClientRect();
  if (!feedSite) return r;
  pinFeedOverlay(video);
  const win = video.ownerDocument.defaultView;
  const left = Math.max(0, r.left), top = Math.max(0, r.top), right = Math.min(win.innerWidth, r.right), bottom = Math.min(win.innerHeight, r.bottom);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

// The overlay's place on the video, as chosen in Settings, until the user drags it somewhere on this page.
// The panel's own margins (10 px above and below, 15 px left, 10 px right) keep it off the edges.
function placeOverlay(video, panel) {
  if (!panel || panel.ffwdUserMoved || panel.classList.contains("dragging") || panel.classList.contains("scrubbing")) return;
  const x = tc.settings.overlayX, y = tc.settings.overlayY;
  if (!x && !y) {
    // Top left is where each site's own rules put it: back to that.
    if (panel.ffwdHome) { panel.style.left = panel.ffwdHome[0]; panel.style.top = panel.ffwdHome[1]; panel.ffwdHome = null; }
    return;
  }
  const v = overlayBox(video), p = panel.getBoundingClientRect();
  if (v.width < 120 || v.height < 60 || !p.width) return;
  // Not before the panel's own styles have loaded: until then it sits in the page's flow and cannot be moved.
  if (video.ownerDocument.defaultView.getComputedStyle(panel).position !== "absolute") {
    panel.ffwdTries = (panel.ffwdTries || 0) + 1;
    if (panel.ffwdTries < 60) setTimeout(() => placeOverlay(video, panel), 100);
    return;
  }
  if (!panel.ffwdHome) panel.ffwdHome = [panel.style.left, panel.style.top];
  // Measured, not computed: the panel starts from wherever the page's layout has put its wrapper.
  const left = v.left + 15 + x * Math.max(0, v.width - p.width - 25), top = v.top + 10 + y * Math.max(0, v.height - p.height - 20);
  panel.style.left = Math.round(parseFloat(panel.style.left || 0) + left - p.left) + "px";
  panel.style.top = Math.round(parseFloat(panel.style.top || 0) + top - p.top) + "px";
}

// Keeps the overlay where Settings put it as the video changes size, and inside the video while it is open (it
// grows when the pointer is on it). Returns what stops it, for when the controller is taken away.
function followOverlay(video, panel) {
  const place = () => placeOverlay(video, panel);
  const win = video.ownerDocument.defaultView;
  win.requestAnimationFrame(place);
  video.addEventListener("loadedmetadata", place);
  const ro = win.ResizeObserver ? new win.ResizeObserver(place) : null;
  if (ro) ro.observe(video);
  let timer = null;
  const settle = (then) => {
    clearInterval(timer);
    const t0 = Date.now();
    timer = setInterval(() => { then(); if (Date.now() - t0 > 320) clearInterval(timer); }, 30);
  };
  panel.addEventListener("mouseenter", () => { if (panel.ffwdHome && !panel.ffwdUserMoved) settle(() => keepInVideo(video, panel)); });
  panel.addEventListener("mouseleave", () => { if (panel.ffwdHome && !panel.ffwdUserMoved) settle(place); });
  return () => {
    if (ro) ro.disconnect();
    video.removeEventListener("loadedmetadata", place);
    clearInterval(timer);
  };
}

// Nudge the overlay back inside the video's box after it has been moved.
function keepInVideo(video, panel) {
  const v = overlayBox(video), p = panel.getBoundingClientRect();
  if (v.width < p.width || v.height < p.height) return;
  const dx = p.left < v.left ? v.left - p.left : p.right > v.right ? Math.max(v.left - p.left, v.right - p.right) : 0;
  const dy = p.top < v.top ? v.top - p.top : p.bottom > v.bottom ? Math.max(v.top - p.top, v.bottom - p.bottom) : 0;
  if (dx) panel.style.left = parseFloat(panel.style.left || 0) + dx + "px";
  if (dy) panel.style.top = parseFloat(panel.style.top || 0) + dy + "px";
}

// Drag the speed left or right: one step (Settings › Drag step, 0.2 by default) for every 12 px.
function handleScrub(video, e) {
  const panel = video.vsc.panel, win = panel.ownerDocument.defaultView;
  const x0 = e.clientX, y0 = e.clientY, s0 = video.playbackRate, step = tc.settings.dragStep || 0.2;
  const moveBy = startMove(video, panel);
  let mode = null; // decided by the first few pixels: left/right changes the speed, up/down moves the overlay
  panel.classList.add("scrubbing");
  const move = (ev) => {
    if (ev.buttons === 0) return stop();
    const dx = ev.clientX - x0, dy = ev.clientY - y0;
    if (!mode) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return;
      mode = Math.abs(dy) > Math.abs(dx) ? "move" : "speed";
      if (mode === "move") panel.classList.add("dragging");
    }
    ev.preventDefault();
    // Started up or down: from then on the overlay follows the pointer freely (still inside the video).
    if (mode === "move") return moveBy(dx, dy);
    const s = clampSpeed(s0 + Math.round((ev.clientX - x0) / 12) * step);
    if (Math.abs(s - video.playbackRate) > 0.001) setSpeed(video, s);
  };
  const stop = () => {
    win.removeEventListener("mousemove", move, true);
    win.removeEventListener("mouseup", stop, true);
    win.removeEventListener("blur", stop);
    panel.classList.remove("scrubbing", "dragging");
    if (mode === "move") moveBy.done();
  };
  win.addEventListener("mousemove", move, true);
  win.addEventListener("mouseup", stop, true);
  win.addEventListener("blur", stop);
  e.preventDefault();
}

// Each controller keeps its own timer: a key press shows every video's overlay, and each must hide again.
function showController(controller) {
  log("Showing controller", 4);
  controller.classList.add("vcs-show");
  clearTimeout(controller.showTimer);
  controller.showTimer = setTimeout(function () {
    controller.classList.remove("vcs-show");
    controller.showTimer = null;
    log("Hiding controller", 5);
  }, 2000);
}

// Theatre mode: T dims the page around the video; ` (backquote) dims it with a glow of the video's colours (ambient).
// YouTube has its own theatre mode: unless Settings › Use FFWD theatre mode on YouTube is on, its T runs as usual
// and FFWD only adds the dimming around the player while YouTube's theatre mode is on.
var theatre = null;

function youTubeTheatre() {
  return !tc.settings.theatreOverride && document.querySelector("ytd-watch-flexy");
}

// The video in YouTube's player, which is what its theatre mode is about.
function youTubePlayerVideo() {
  return document.querySelector("#movie_player video") || theatreVideo();
}

// Big enough to be the player, not an advert or a thumbnail.
function playerSized(video) {
  const r = video.getBoundingClientRect();
  return r.width * r.height >= 20000;
}

function theatreVideo() {
  let best = null, bestScore = -1;
  for (const v of tc.mediaElements) {
    if (v.localName !== "video" || !v.isConnected) continue;
    const r = v.getBoundingClientRect();
    const w = v.ownerDocument.defaultView || window;
    const area = Math.max(0, Math.min(w.innerWidth, r.right) - Math.max(0, r.left)) * Math.max(0, Math.min(w.innerHeight, r.bottom) - Math.max(0, r.top));
    const score = area + (v.paused ? 0 : 1e9);
    if (area > 0 && score > bestScore) { best = v; bestScore = score; }
  }
  return best;
}

var wantAmbient = false;
function toggleTheatre(ambient) {
  if (youTubeTheatre()) {
    // YouTube's own T resizes the player into its theatre mode, and the observer below dims around it. The ambient
    // key only dims and glows, at the player's current size; in YouTube's theatre mode it
    // switches the glow on and off.
    if (!ambient) return;
    const flexy = document.querySelector("ytd-watch-flexy");
    const video = youTubePlayerVideo();
    if (flexy && flexy.hasAttribute("theater")) {
      wantAmbient = !(theatre && theatre.ambient);
      stopTheatre(true); startTheatre(video, wantAmbient);
    } else if (theatre) stopTheatre();
    else { startTheatre(video, true); theatre && (theatre.own = true); }
    return;
  }
  if (insidePip()) return; // nothing to dim around in the floating window
  // One key press is heard by every copy of this script that can see the page (each same-site frame has one):
  // the copy that already runs theatre mode answers it, otherwise the first one with a video.
  if (!theatre && !remote && foreignLayer()) return;
  if (!claimKey()) return;
  // A video in an embedded frame: the page around it does the dimming and the glow (see "Embedded players").
  const video = theatreVideo();
  if (remote || (theatre && theatre.far) || (video && video.ownerDocument.defaultView !== window.top)) {
    const same = (remote && remote.ambient === ambient) || (theatre && theatre.far && theatre.ambient === ambient);
    stopRemote(true);
    if (theatre && theatre.far) stopTheatre(true);
    if (!same && video) { if (video.ownerDocument.defaultView === window.top) startTheatre(video, ambient); else startRemote(video, ambient); }
    return;
  }
  // Same key again turns it off; the other one switches between plain and ambient.
  if (theatre && theatre.ambient === ambient) stopTheatre();
  else { stopTheatre(true); startTheatre(video, ambient); }
}

// Whether two boxes overlap or lie within gap pixels of each other.
function nearBox(a, b, gap) {
  return a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap;
}

// The area left undimmed: the video plus FFWD's overlay, and on YouTube the whole player (its controls, and the
// overlay, can sit outside the letterboxed video element).
function theatreBox(video) {
  if (video.ffwdRemote && video.ffwdRemote.w > 0) {
    // An embedded player: the picture as its frame reports it, kept inside the frame's own box.
    const p = pictureRect(video), b = video.getBoundingClientRect();
    const left = Math.max(b.left, p.left), top = Math.max(b.top, p.top);
    const right = Math.min(b.right, p.left + p.width), bottom = Math.min(b.bottom, p.top + p.height);
    if (right > left && bottom > top) return { left, top, width: right - left, height: bottom - top, radius: 0 };
  }
  const rects = [video.getBoundingClientRect()];
  const player = video.closest("#movie_player, .html5-video-player");
  if (player) rects.push(player.getBoundingClientRect());
  // The overlay, where it sits on the player or at its edge. Anywhere else (a page that moved it, or a feed scrolled
  // since it was last put in place) it must not stretch the lit area over the page.
  const panel = video.vsc && video.vsc.panel;
  if (panel) { const p = panel.getBoundingClientRect(); if (p.width && p.height && rects.some((r) => nearBox(p, r, 24))) rects.push(p); }
  const left = Math.min(...rects.map((x) => x.left)), top = Math.min(...rects.map((x) => x.top));
  const right = Math.max(...rects.map((x) => x.right)), bottom = Math.max(...rects.map((x) => x.bottom));
  // The largest corner radius among the video and its nearest few containers (players often round a wrapper).
  let radius = 0;
  for (let el = video, i = 0; el && el.nodeType === 1 && i < 4; el = el.parentElement, i++)
    radius = Math.max(radius, parseFloat(video.ownerDocument.defaultView.getComputedStyle(el).borderTopLeftRadius) || 0);
  return { left, top, width: right - left, height: bottom - top, radius };
}

// Where the picture itself sits inside the video element (without the letterbox bars), in the window.
function pictureRect(video) {
  const e = video.getBoundingClientRect(), far = video.ffwdRemote;
  // An embedded player: where its frame says the picture is, inside the frame's box.
  if (far) return { left: e.left + video.clientLeft + far.x, top: e.top + video.clientTop + far.y, width: far.w, height: far.h };
  const sw = video.videoWidth, sh = video.videoHeight;
  if (!sw || !sh) return null;
  let w = e.width, h = e.height;
  if (video.ownerDocument.defaultView.getComputedStyle(video).objectFit !== "fill") { const s = Math.min(e.width / sw, e.height / sh); w = sw * s; h = sh * s; }
  return { left: e.left + (e.width - w) / 2, top: e.top + (e.height - h) / 2, width: w, height: h };
}

// Ambient colours come from the picture's edges only, spread outwards like rays from the picture's centre: the
// frame is drawn many times, largest first, each copy a little smaller about the centre, so all that stays visible
// of each copy is its outer rim. Every point of the window ends up with the colour of the edge point that lies
// between it and the centre. No straight bands, and no seams at the corners. The rim is measured on the picture,
// not the element, so letterbox bars don't turn the glow black.
function drawRays(ctx, src, video, kx, ky, ox, oy) {
  const pic = pictureRect(video), far = video.ffwdRemote;
  if (!pic || (far && !far.has)) return;
  const cx = (pic.left + pic.width / 2 + ox) * kx, cy = (pic.top + pic.height / 2 + oy) * ky, hw = (pic.width * kx) / 2, hh = (pic.height * ky) / 2;
  if (hw <= 0 || hh <= 0) return;
  // A small copy of the frame: cheap to redraw many times, and already averaged.
  const sctx = src.getContext("2d");
  sctx.drawImage(far ? far.video || far.canvas : video, 0, 0, src.width, src.height);
  const CW = ctx.canvas.width, CH = ctx.canvas.height;
  let s = Math.max(1, cx / hw, (CW - cx) / hw, cy / hh, (CH - cy) / hh);
  const step = Math.max(1.04, Math.pow(s, 1 / 70));
  ctx.clearRect(0, 0, CW, CH);
  for (;;) {
    ctx.drawImage(src, cx - hw * s, cy - hh * s, 2 * hw * s, 2 * hh * s);
    if (s <= 1) break;
    s = Math.max(1, s / step);
  }
}

function pageColor(document) {
  for (const el of [document.documentElement, document.body]) {
    const c = el && document.defaultView.getComputedStyle(el).backgroundColor;
    if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c;
  }
  return null;
}
// Within a few shades of the page colour: sites paint panels in near-identical tones (#0f0f0f, #000, #121212...).
function nearColor(m, base) {
  const b = base && base.match(/[\d.]+/g);
  if (!b) return false;
  const d = Math.max(Math.abs(m[0] - b[0]), Math.abs(m[1] - b[1]), Math.abs(m[2] - b[2]));
  return d <= 24;
}
// The elements that paint the page's background: html and body, plus any opaque, plain-coloured element at least
// 200 px square painted in the same colour as the page (column wrappers, comment sections...). Cards and thumbnails
// in other colours are left alone. Called again every 2 s, as pages load more while you scroll.
function clearBackdrops(video, list) {
  // The video's own page: this script can be running in a frame other than the one the video is in (a same-origin
  // frame's script also looks after videos in the top page), and that frame may be tiny or hidden.
  const document = video.ownerDocument, win = document.defaultView, getComputedStyle = (el) => win.getComputedStyle(el);
  list = list || [];
  if (!list.base) list.base = pageColor(document);
  const have = new Set(list.map((x) => x.el)), W = win.innerWidth, H = win.innerHeight, v = video.getBoundingClientRect();
  const take = (el, prop = "background-color", value = "transparent") => {
    have.add(el);
    list.push({ el, prop, bg: el.style.getPropertyValue(prop), pri: el.style.getPropertyPriority(prop), color: getComputedStyle(el).backgroundColor });
    el.style.setProperty(prop, value, "important");
  };
  // A site's own glow behind its player (YouTube's ambient mode: an opaque canvas scaled well past the player, which
  // would cover ours) is hidden while ours is on: any click-through canvas that extends beyond the video all round.
  for (const c of document.querySelectorAll("canvas")) {
    if (have.has(c) || c.closest(".ffwd-theatre, .ffwd-glow, .vsc-controller")) continue;
    const r = c.getBoundingClientRect();
    if (r.left < v.left - 20 && r.top < v.top - 20 && r.right > v.right + 20 && r.bottom > v.bottom + 20 && getComputedStyle(c).pointerEvents === "none")
      take(c, "visibility", "hidden");
  }
  for (const el of [document.documentElement, document.body]) if (el && !have.has(el)) take(el);
  // An element turned down once is not looked at again in this pass: the answer would be the same at every point.
  const seen = new Set();
  for (let x = 0.03; x < 1; x += 0.08) for (let y = 0.03; y < 1; y += 0.08)
    for (const el of document.elementsFromPoint(x * W, y * H)) {
      if (have.has(el) || seen.has(el)) continue;
      seen.add(el);
      if (el.closest(".ffwd-theatre, .vsc-controller")) continue;
      const cs = getComputedStyle(el);
      if (cs.backgroundImage !== "none") continue;
      const m = cs.backgroundColor.match(/[\d.]+/g);
      if (!m || (m[3] !== undefined && Number(m[3]) < 0.9)) continue;
      const r = el.getBoundingClientRect();
      // Leave the player itself alone (its black letterbox), but not the page shells that merely contain it.
      if (el.contains(video) && r.width * r.height < v.width * v.height * 1.5) continue;
      // Cards, banners and pop-ups (rounded, shadowed, or pinned to the window) keep their background, whatever
      // its colour: seeing through them would make them unreadable.
      if (parseFloat(cs.borderTopLeftRadius) > 0 || cs.boxShadow !== "none" || cs.position === "fixed" || cs.position === "sticky") continue;
      const pageWide = r.width >= W * 0.6 && r.height >= H * 0.5;
      if (pageWide || (r.width >= 200 && r.height >= 200 && nearColor(m, list.base))) take(el);
    }
  if (!list.base) list.base = (list.find((x) => x.el !== document.documentElement && x.el !== document.body) || {}).color || "#000";
  return list;
}

function restoreBackdrops(list) {
  for (const x of list) {
    if (x.bg) x.el.style.setProperty(x.prop, x.bg, x.pri);
    else x.el.style.removeProperty(x.prop);
  }
}

// Page backgrounds a session that is fading out still has to give back (see stopTheatre).
var pendingBackdrops = null;

function startTheatre(video, ambient) {
  if (!video || theatre) return;
  // Give back what a session still fading out took, before this one notes the page's own backgrounds: otherwise it
  // would note them see-through, and the late give-back would cover the new glow.
  if (pendingBackdrops) { clearTimeout(pendingBackdrops.timer); restoreBackdrops(pendingBackdrops.list); pendingBackdrops = null; }
  if (video.ownerDocument.querySelector(".ffwd-theatre:not(.ffwd-out)")) return; // another copy of this script has it
  // Everything is built in the video's own page and timed by its window (see clearBackdrops).
  const document = video.ownerDocument, win = document.defaultView;
  const requestAnimationFrame = (f) => win.requestAnimationFrame(f);
  const layer = document.createElement("div");
  layer.className = "ffwd-theatre";
  layer.style.cssText = "position:fixed;inset:0;z-index:2147483646;pointer-events:none;background:rgba(0,0,0," + (ambient ? ".7" : ".86") + ");opacity:0;transition:opacity .25s ease";
  const canvas = document.createElement("canvas");
  canvas.width = 64; canvas.height = 36;
  // The glow goes behind the page: the page-wide background layers (html, body and the big wrappers that paint the
  // site's background colour) turn see-through while it is on, and the glow, on the site's own background colour,
  // sits below them all. Cards, thumbnails and buttons keep their own backgrounds, so they stay on top of it.
  canvas.style.cssText = "position:absolute;left:0;top:0;opacity:0;transition:opacity .25s ease";
  const glow = document.createElement("div");
  glow.className = "ffwd-glow";
  glow.style.cssText = "position:fixed;left:0;top:0;z-index:-1;pointer-events:none;overflow:hidden;transform:none";
  // An embedded video from another site: its colours are kept where the page's own scripts cannot read them.
  const hidden = video.ffwdRemote && !video.ffwdRemote.video;
  (hidden ? glow.attachShadow({ mode: "closed" }) : glow).append(canvas);
  let backdrops = [];
  if (ambient) {
    backdrops = clearBackdrops(video);
    glow.style.background = "#000"; // until the first frame is drawn, and where a video can't be drawn (DRM)
    // On <html>, not <body>: a site that transforms or contains its body would otherwise move and clip the glow.
    (document.fullscreenElement || document.documentElement).append(glow);
    requestAnimationFrame(() => (canvas.style.opacity = "1"));
  }
  // On <html> too: a transformed or contained <body> would move and clip the layer, and its cut-out would miss the
  // video.
  (document.fullscreenElement || document.documentElement).append(layer);
  requestAnimationFrame(() => (layer.style.opacity = "1"));
  // No CSS blur: Firefox renders one over a window-sized element only in part. The glow is drawn tiny and scaled
  // up smoothly instead, which spreads it just as softly.
  const ctx = canvas.getContext("2d"), edges = document.createElement("canvas"), ectx = edges.getContext("2d"),
    mid = document.createElement("canvas"), mctx = mid.getContext("2d"),
    ring = document.createElement("canvas"), rctx = ring.getContext("2d"), src = document.createElement("canvas");
  src.width = 64; src.height = 36;
  let last = 0, frame = 0;
  let rescan = 0, lastClip = "";
  const tick = (t) => {
    if (!theatre) return;
    if (ambient && t - rescan > 2000) { rescan = t; clearBackdrops(video, backdrops); }
    if (!video.isConnected) return stopTheatre();
    pinFeedOverlay(video); // with the video in every frame, so the lit area doesn't stretch as the page scrolls
    const r = theatreBox(video), W = win.innerWidth, H = win.innerHeight;
    // Everything but the video's own box: the even-odd rule cuts the video out of the dim layer.
    // Rounded like the player, so its corners don't show dark wedges of the dim layer.
    const k = Math.min(r.radius || 0, r.width / 2, r.height / 2), w = r.width - 2 * k, h = r.height - 2 * k;
    const clip = `path(evenodd, "M0 0H${W}V${H}H0Z M${r.left + k} ${r.top}h${w}a${k} ${k} 0 0 1 ${k} ${k}v${h}a${k} ${k} 0 0 1 ${-k} ${k}h${-w}a${k} ${k} 0 0 1 ${-k} ${-k}v${-h}a${k} ${k} 0 0 1 ${k} ${-k}Z")`;
    // Set only when the video has moved: the same value again still costs a repaint of the whole window.
    if (clip !== lastClip) { layer.style.clipPath = clip; lastClip = clip; }
    if (ambient) {
      const k = 1 / 16, cw = Math.ceil(W * 1.1 * k), ch = Math.ceil(H * 1.1 * k);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; frame = 0; }
      // Sized in pixels each frame (not vw/vh, which some pages resolve differently): the window plus 5% each side.
      const gs = glow.style, cs = canvas.style;
      if (gs.width !== W + "px" || gs.height !== H + "px") {
        gs.width = W + "px"; gs.height = H + "px";
        cs.left = -W * 0.05 + "px"; cs.top = -H * 0.05 + "px"; cs.width = W * 1.1 + "px"; cs.height = H * 1.1 + "px";
      }
      // As many frames a second as the setting says (10 unless changed), and none while paused. A cross-origin frame can be drawn (never read), so this
      // works on embedded players; DRM video draws black.
      const far = video.ffwdRemote;
      if (t - last > 1000 / tc.settings.ambientFps - 2 && (far ? far.fresh : !video.paused || !frame)) {
        last = t; frame++;
        if (far) far.fresh = false;
        try {
          // The rays are drawn small, shrunk to one cell per ~200 px of window, then scaled up in three smooth
          // steps (twice here, and by the browser to the window): that blurs them without any filter.
          const ew = Math.max(8, Math.ceil(cw / 12)), eh = Math.max(6, Math.ceil(ch / 12));
          if (edges.width !== ew || edges.height !== eh) { edges.width = ew; edges.height = eh; }
          const mw = ew * 3, mh = eh * 3;
          if (mid.width !== mw || mid.height !== mh) { mid.width = mw; mid.height = mh; }
          const rw = ew * 4, rh = eh * 4;
          if (ring.width !== rw || ring.height !== rh) { ring.width = rw; ring.height = rh; }
          drawRays(rctx, src, video, rw / (W * 1.1), rh / (H * 1.1), W * 0.05, H * 0.05);
          ectx.imageSmoothingEnabled = mctx.imageSmoothingEnabled = ctx.imageSmoothingEnabled = true;
          ectx.imageSmoothingQuality = mctx.imageSmoothingQuality = ctx.imageSmoothingQuality = "high";
          ectx.clearRect(0, 0, ew, eh);
          ectx.drawImage(ring, 0, 0, ew, eh);
          mctx.clearRect(0, 0, mw, mh);
          mctx.drawImage(edges, 0, 0, mw, mh);
          ctx.clearRect(0, 0, cw, ch);
          ctx.drawImage(mid, 0, 0, cw, ch);
        } catch (e) {}
      }
    }
    theatre.raf = requestAnimationFrame(tick);
  };
  const onKey = (e) => { if (e.key === "Escape") stopTheatre(); };
  document.addEventListener("keydown", onKey, true);
  theatre = { layer, onKey, ambient, document, win, canvas: ambient ? glow : null, backdrops, raf: requestAnimationFrame(tick) };
  // Built in another window's page (the top page, from a frame's copy of this script): when this frame goes away,
  // its timers stop with it, so it takes the dimming down on its way out rather than leave the page dark.
  if (win !== window) {
    theatre.onGone = () => stopTheatre(true);
    window.addEventListener("pagehide", theatre.onGone, { once: true });
  }
}

function stopTheatre(now) {
  if (!theatre) return;
  const { layer, onKey, raf, canvas, backdrops, document, win, onGone } = theatre;
  if (onGone) window.removeEventListener("pagehide", onGone);
  if (theatre.far) {
    if (theatre.far.video) clearInterval(theatre.far.timer);
    else {
      tellFrames({ stop: theatre.far.token });
      // Rects the frame sent before it heard the stop must not start it again.
      knownTokens.delete(theatre.far.token);
    }
    delete theatre.far.frame.ffwdRemote;
  }
  // At once when asked (a new session may be about to note the page's backgrounds, or this page is going away and
  // a timer would never run); otherwise after the fade, which a new session cuts short (see startTheatre).
  if (backdrops && backdrops.length) {
    if (now) restoreBackdrops(backdrops);
    else {
      const p = { list: backdrops };
      p.timer = setTimeout(() => { restoreBackdrops(p.list); if (pendingBackdrops === p) pendingBackdrops = null; }, 260);
      pendingBackdrops = p;
    }
  }
  if (canvas) { if (now) canvas.remove(); else { canvas.style.opacity = "0"; setTimeout(() => canvas.remove(), 260); } }
  theatre = null;
  win.cancelAnimationFrame(raf);
  document.removeEventListener("keydown", onKey, true);
  if (now) return layer.remove();
  layer.classList.add("ffwd-out");
  layer.style.opacity = "0";
  setTimeout(() => layer.remove(), 260);
}

// Follow YouTube's own theatre mode: dim (and glow) around its player while it is on.
(function watchYouTubeTheatre() {
  if (!/(^|\.)youtube\.com$/.test(location.hostname) || window !== window.top) return;
  const sync = () => {
    if (tc.settings.theatreOverride || !tc.settings.enabled) return;
    const flexy = document.querySelector("ytd-watch-flexy");
    const on = !!flexy && flexy.hasAttribute("theater") && !document.fullscreenElement;
    if (on && !theatre) startTheatre(youTubePlayerVideo(), wantAmbient);
    else if (!on) {
      if (theatre && !theatre.own) stopTheatre();
      // Also when Escape already took the dimming down: YouTube's next theatre mode starts plain again.
      wantAmbient = false;
    }
  };
  new MutationObserver(sync).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["theater"] });
  document.addEventListener("yt-navigate-finish", sync);
  document.addEventListener("fullscreenchange", sync);
})();


// --- Picture in picture ----------------------------------------------------------------------------------------
// The browser's own floating window, for players that offer no button for it (or forbid it).
function pipDocs() {
  const docs = new Set([document]);
  for (const v of tc.mediaElements) docs.add(v.ownerDocument);
  return [...docs];
}
// A message to the extension's background page. It may be gone for a moment (the extension was just updated):
// nothing to do then.
function toExtension(message) {
  try { const p = chrome.runtime.sendMessage(message); if (p && p.catch) p.catch(() => {}); } catch (e) {}
}
function tellPip(what) {
  toExtension({ ffwdPip: what });
}

var pip = null; // the floating player window this script opened: { win, video }

// True in the copy of this script that the browser starts inside the floating window itself. That copy gives the
// window the usual speed overlay, shortcuts and swipes; the copy in the page that opened it owns the window.
function insidePip() {
  try { return window.top.document.documentElement.hasAttribute("data-ffwd-pip"); } catch (e) { return false; }
}

function togglePip(asked) {
  if (insidePip()) { window.top.close(); return; }
  if (!claimKey()) return;
  if (pip) { if (pip.close) pip.close(); else pip.win.close(); return; }
  for (const d of pipDocs()) {
    if (d.pictureInPictureElement) { const p = d.exitPictureInPicture(); if (p && p.catch) p.catch(() => {}); return; }
  }
  const video = theatreVideo() || tc.mediaElements.find((v) => v.localName === "video" && v.isConnected && v.readyState > 0);
  if (!video) return;
  // An advert or thumbnail in a frame is not what a key pressed elsewhere on the page was meant for.
  if (asked && !playerSized(video)) return;
  // A window of our own where the browser has one (it can hold the speed controls, be pinched to a new size and
  // hear the shortcut that closes it); only a top page may open it. Otherwise the browser's plain floating video.
  const win = video.ownerDocument.defaultView;
  if (tc.settings.pipControls && win === win.top && win.documentPictureInPicture && typeof win.documentPictureInPicture.requestWindow === "function")
    openPip(video).catch((e) => { log("Floating player refused: " + e, 3); if (!pip) plainPip(video, asked); });
  else plainPip(video, asked);
}

// The picture in picture shortcut as Settings show it (Option-P unless changed).
function pipKeyLabel() {
  const b = tc.settings.keyBindings.find((x) => x.action === "pip");
  return b ? (b.alt ? "Option-" : "") + String.fromCharCode(b.key) : "the shortcut";
}

// asked: the key was pressed in the page around this frame, not in it.
function plainPip(video, asked) {
  // Firefox has no picture in picture a page can ask for, only its own button on the video.
  if (typeof video.requestPictureInPicture !== "function") return swipeNote(video, "Use the browser's picture-in-picture button");
  if (video.disablePictureInPicture) { video.disablePictureInPicture = false; video.removeAttribute("disablepictureinpicture"); }
  const p = video.requestPictureInPicture();
  // The browser's window takes the keyboard as it opens; the tab gets it back so the shortcuts go on working.
  if (p && p.then) p.then(() => toExtension({ ffwdPipFocus: true }), () => {});
  if (p && p.catch) p.catch((e) => {
    log("Picture in picture refused: " + e, 3);
    // A key pressed in the page around an embedded player does not count as a press inside it.
    if (asked && e && e.name === "NotAllowedError") swipeNote(video, "Click the video, then press " + pipKeyLabel());
  });
}

// The video itself moves into the floating window (a copy would stop when the tab is hidden) and comes back to
// its place, held open meanwhile, when the window closes.
async function openPip(video) {
  const doc = video.ownerDocument, win = doc.defaultView, box = video.getBoundingClientRect();
  const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : box.width / Math.max(1, box.height) || 16 / 9;
  const width = Math.round(Math.min(640, Math.max(320, box.width / 2))), height = Math.round(width / aspect);
  const pw = await win.documentPictureInPicture.requestWindow({ width, height });
  const playing = !video.paused, saved = { style: video.getAttribute("style"), controls: video.controls, parent: video.parentNode, next: video.nextSibling };
  const hold = doc.createElement("div");
  hold.className = "ffwd-pip-hold";
  hold.style.cssText = "box-sizing:border-box;width:" + box.width + "px;height:" + box.height + "px;max-width:100%;display:flex;align-items:center;justify-content:center;" +
    "background:#000;color:rgba(255,255,255,.6);font:500 14px/1.3 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;text-align:center";
  hold.textContent = "Playing in picture in picture";
  video.ffwdInPip = true;
  saved.parent.insertBefore(hold, video);
  const pd = pw.document;
  pd.documentElement.setAttribute("data-ffwd-pip", "");
  if (seekOff()) pd.documentElement.setAttribute("data-ffwd-no-seek", "");
  pd.title = doc.title;
  // Whether the browser has started this script inside the window too (Firefox does): it then has its own overlay
  // and shortcuts. Chrome and Edge do not, and the page's overlay is lent to the window instead (see lend below).
  const ours = video.vsc && video.vsc.div;
  const twin = () => [...pd.querySelectorAll(".vsc-controller")].some((w) => w !== ours);
  const style = pd.createElement("style");
  style.textContent = `
    html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
    video { position: fixed; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #000; }
    #bar { position: fixed; left: 0; right: 0; bottom: 0; padding: 18px 10px 8px; display: flex; flex-direction: column; gap: 6px; color: #ededed;
      font: 600 13px/18px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; font-variant-numeric: tabular-nums;
      background: linear-gradient(transparent, rgba(0,0,0,.72)); opacity: 0; transition: opacity .2s ease; }
    body.show #bar { opacity: 1; }
    body:not(.show) { cursor: none; }
    #row { display: flex; align-items: center; gap: 4px; }
    #time { margin-left: auto; opacity: .8; font-weight: 500; }
    button { all: unset; min-width: 26px; height: 26px; padding: 0 4px; border-radius: 6px; text-align: center; cursor: pointer; }
    button:hover { background: rgba(255,255,255,.16); }
    button:focus-visible { outline: 2px solid #ff7a5c; }
    #speed { min-width: 50px; }
    #seek { width: 100%; height: 14px; margin: 0; accent-color: #ff7a5c; cursor: pointer; }
    @media (prefers-reduced-motion: reduce) { #bar { transition: none; } }`;
  pd.head.append(style);
  pd.body.append(video);
  video.removeAttribute("style");
  video.controls = false;
  if (playing) video.play().catch(() => {});

  const el = (tag, id, text, title) => { const n = pd.createElement(tag); if (id) n.id = id; if (text) n.textContent = text; if (title) { n.title = title; n.setAttribute("aria-label", title); } return n; };
  const bar = el("div", "bar"), seek = el("input", "seek"), row = el("div", "row");
  seek.type = "range"; seek.min = 0; seek.max = 1000; seek.step = 1; seek.setAttribute("aria-label", "Position");
  const play = el("button", "play", "", "Play or pause"), slower = el("button", "", "−", "Slower"), speed = el("button", "speed", "", "Speed; click to reset"),
    faster = el("button", "", "+", "Faster"), time = el("span", "time"), back = el("button", "", "↗", "Back to the tab");
  for (const b of [play, slower, speed, faster, back]) b.type = "button";
  row.append(play, slower, speed, faster, time, back);
  bar.append(seek, row);
  pd.body.append(bar);
  const step = (action) => Number(getKeyBindings(action)) || 0.1;
  const rate = (to) => setSpeed(video, clampSpeed(Number(to.toFixed(2))));
  const togglePlay = () => (video.paused ? video.play().catch(() => {}) : video.pause());
  const draw = () => {
    play.textContent = video.paused ? "\u25B6" : "\u2016";
    speed.textContent = video.playbackRate.toFixed(2) + "×";
    const d = video.duration;
    time.textContent = isFinite(d) && d > 0 ? clock(video.currentTime) + " / " + clock(d) : clock(video.currentTime);
    if (isFinite(d) && d > 0 && pd.activeElement !== seek) seek.value = Math.round((video.currentTime / d) * 1000);
  };
  const events = ["play", "pause", "ratechange", "timeupdate", "durationchange", "seeked"];
  for (const n of events) video.addEventListener(n, draw);
  // When it last played: some browsers pause the video as the window closes, before this script hears of it.
  let playedAt = 0;
  const played = () => { if (!video.paused) playedAt = Date.now(); };
  video.addEventListener("timeupdate", played);
  draw();
  play.addEventListener("click", togglePlay);
  slower.addEventListener("click", () => rate(video.playbackRate - step("slower")));
  faster.addEventListener("click", () => rate(video.playbackRate + step("faster")));
  speed.addEventListener("click", () => rate(1));
  // Whether it was playing when this script closed the window: some browsers (Chrome, Edge) pause the video as the
  // window goes, before the page hears of it. Closed by the window's own close button, the guess below is used.
  let closedPlaying = null;
  const closeWindow = () => { closedPlaying = !video.paused; pw.close(); };
  back.addEventListener("click", closeWindow);
  if (seekOff()) seek.disabled = true;
  seek.addEventListener("input", () => { if (!seekOff() && isFinite(video.duration)) video.currentTime = (seek.value / 1000) * video.duration; });
  // Taken off again when the video goes back to the page, where the site's own player handles clicks.
  const clickToggle = () => togglePlay();
  video.addEventListener("click", clickToggle);
  // The controls show while the pointer moves and go again when it rests.
  let idle = null;
  const wake = () => { pd.body.classList.add("show"); clearTimeout(idle); idle = setTimeout(() => { if (!bar.matches(":hover")) pd.body.classList.remove("show"); }, 1800); };
  pd.addEventListener("mousemove", wake);
  pd.addEventListener("mouseleave", () => pd.body.classList.remove("show"));
  wake();
  // With no copy of this script in the window, the page's own overlay goes in with the video and comes back with it.
  // If a copy turns up late after all, the page's goes back, so there is only ever one.
  let lent = null;
  const lend = () => {
    const vsc = video.vsc;
    if (lent || twin() || !vsc || !ours || !vsc.panel || !pw.document) return;
    const panel = vsc.panel;
    lent = { parent: ours.parentNode, next: ours.nextSibling, style: ours.getAttribute("style"), left: panel.style.left, top: panel.style.top, home: panel.ffwdHome, moved: panel.ffwdUserMoved };
    if (vsc.stopFollowing) vsc.stopFollowing();
    extensionCss("inject.css").then((css) => { const s = pd.createElement("style"); s.textContent = css; pd.head.append(s); });
    ours.style.cssText = "position:fixed;left:0;top:0;z-index:2147483646";
    pd.body.append(ours); // after the bar, so the overlay stays in front of it
    panel.style.left = "0px";
    panel.style.top = "0px";
    panel.ffwdHome = null;
    panel.ffwdUserMoved = false;
    setupListener(pd); // the speed shown follows the video's rate changes, which now happen in this window
    vsc.stopFollowing = followOverlay(video, panel);
  };
  const giveBack = () => {
    const vsc = video.vsc;
    if (!lent || !vsc) return;
    const l = lent;
    lent = null;
    if (vsc.stopFollowing) vsc.stopFollowing();
    try { if (l.parent.isConnected) l.parent.insertBefore(ours, l.next && l.next.parentNode === l.parent ? l.next : null); } catch (x) {}
    if (l.style === null) ours.removeAttribute("style"); else ours.setAttribute("style", l.style);
    vsc.panel.style.left = l.left;
    vsc.panel.style.top = l.top;
    vsc.panel.ffwdHome = l.home;
    vsc.panel.ffwdUserMoved = l.moved;
    vsc.stopFollowing = followOverlay(video, vsc.panel);
  };
  // With a speed overlay in the window, the bar's own speed buttons would only repeat it.
  setTimeout(() => {
    if (!twin()) lend();
    if (twin() || lent) for (const b of [slower, speed, faster]) b.style.display = "none";
  }, 600);
  const watchTwin = new pw.MutationObserver(() => { if (lent && twin()) giveBack(); });
  watchTwin.observe(pd.body, { childList: true });

  // The same shortcuts as on the page, so the one that opened the window also closes it; Escape closes it too.
  pd.addEventListener("keydown", (e) => {
    if (!e.isTrusted || e.ctrlKey || e.metaKey) return;
    const alt = e.altKey, item = bindingFor(e);
    if ((item && item.action === "pip") || (!alt && e.key === "Escape")) { e.preventDefault(); return closeWindow(); }
    if (!alt && !item && e.key === " " && e.target === pd.body) { e.preventDefault(); wake(); return togglePlay(); }
    if (twin()) return wake(); // the copy inside the window acts on its own shortcuts
    if (item && item.action !== "theatre" && item.action !== "ambient" && item.action !== "display") { e.preventDefault(); wake(); return runAction(item.action, item.value); }
  }, true);

  // Pinch in or spread out: the window shrinks or grows, keeping the video's shape. A page may not resize its
  // window from a pinch, so the size goes to the extension, which may.
  let want = null, sent = 0;
  pd.addEventListener("wheel", (e) => {
    if (!e.isTrusted) return;
    if (!e.ctrlKey) { if (!twin()) onSwipe(e); return; } // two fingers: seek and volume, as on the page
    e.preventDefault();
    const frame = [pw.outerWidth - pw.innerWidth, pw.outerHeight - pw.innerHeight], shape = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : aspect;
    const from = want && Date.now() - sent < 400 ? want : pw.innerWidth;
    want = Math.min(Math.max(240, from * Math.exp(-e.deltaY * 0.01)), Math.max(320, pw.screen.availWidth), Math.max(180, pw.screen.availHeight - frame[1]) * shape);
    sent = Date.now();
    const size = [Math.round(want + frame[0]), Math.round(want / shape + frame[1])];
    tellPip({ resize: size, size: [pw.outerWidth, pw.outerHeight] });
    try { pw.resizeTo(size[0], size[1]); } catch (x) {} // allowed where the window was just clicked
  }, { passive: false });

  pip = { win: pw, video, close: closeWindow };
  tellPip({ opened: true, size: [pw.outerWidth, pw.outerHeight] });
  pw.addEventListener("pagehide", () => {
    const wasPlaying = closedPlaying !== null ? closedPlaying : !video.paused || Date.now() - playedAt < 600;
    watchTwin.disconnect();
    giveBack();
    for (const n of events) video.removeEventListener(n, draw);
    video.removeEventListener("timeupdate", played);
    video.removeEventListener("click", clickToggle);
    // Back to its place: before the placeholder, or where it was, or (the page rebuilt its player) nowhere.
    try {
      if (hold.isConnected) hold.parentNode.insertBefore(video, hold);
      else if (saved.parent.isConnected) saved.parent.insertBefore(video, saved.next && saved.next.parentNode === saved.parent ? saved.next : null);
    } catch (x) {}
    hold.remove();
    if (saved.style === null) video.removeAttribute("style"); else video.setAttribute("style", saved.style);
    video.controls = saved.controls;
    // Some players (YouTube) pause a video that leaves and returns: play again, more than once if need be.
    const resume = () => { if (wasPlaying && video.isConnected && video.paused) video.play().catch(() => {}); };
    resume(); setTimeout(resume, 200); setTimeout(resume, 800);
    setTimeout(() => { video.ffwdInPip = false; }, 500);
    pip = null;
    tellPip({ closed: true });
  });
}

// --- Swipes ---------------------------------------------------------------------------------------------------
// Two fingers on a video, as in the FFWD app: left/right seeks, up/down changes the volume. The volume swipe
// stops the page scrolling while the pointer is over a video, as the owner wants; a setting keeps the scrolling
// instead, and then the volume swipe only works in full screen, in theatre or ambient mode, or where nothing scrolls.
var swipe = { at: 0, axis: null, video: null, acc: 0 };

// The wheel listener goes on a page only once it has a video or audio player: a listener that may stop scrolling
// makes the browser wait for this script before it scrolls, and pages without video need not pay for that.
var swipeDocs = new WeakSet();
function ensureSwipeListener(doc) {
  if (!doc || swipeDocs.has(doc)) return;
  swipeDocs.add(doc);
  doc.addEventListener("wheel", onSwipe, { capture: true, passive: false });
}

function swipeVideo(e) {
  const doc = e.target && e.target.ownerDocument;
  let best = null, area = 0;
  for (const v of tc.mediaElements) {
    if (v.localName !== "video" || v.ownerDocument !== doc || !(v.duration > 0 || v.readyState > 0)) continue;
    const r = v.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom || r.width < 200 || r.height < 110) continue;
    if (r.width * r.height > area) { best = v; area = r.width * r.height; }
  }
  return best;
}

function volumeSwipeAllowed(doc) {
  if (doc.fullscreenElement || theatre || remote) return true;
  // In a feed of reels or posts, up/down is how the next one comes: the page keeps it.
  if (feedSite) return false;
  if (!tc.settings.swipeKeepScroll) return true;
  const win = doc.defaultView, root = doc.scrollingElement || doc.documentElement;
  return win === win.top && root.scrollHeight <= win.innerHeight + 1;
}

function swipeNote(video, text) {
  const doc = video.ownerDocument, r = video.getBoundingClientRect();
  let n = swipe.note;
  if (!n || !n.isConnected || n.ownerDocument !== doc) {
    n = swipe.note = doc.createElement("div");
    n.className = "ffwd-note";
    n.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;transform:translate(-50%,0);padding:6px 12px;border-radius:8px;" +
      "background:rgba(20,20,20,.78);color:#fff;font:600 14px/1.2 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-variant-numeric:tabular-nums;transition:opacity .2s ease";
    (doc.fullscreenElement || doc.body || doc.documentElement).append(n);
  }
  n.textContent = text;
  n.style.left = r.left + r.width / 2 + "px";
  n.style.top = Math.max(8, r.top) + 16 + "px";
  n.style.opacity = "1";
  clearTimeout(swipe.hide);
  swipe.hide = setTimeout(() => { n.style.opacity = "0"; swipe.hide = setTimeout(() => n.remove(), 220); }, 700);
}

function onSwipe(e) {
  if (!e.isTrusted || !tc.settings.enabled || (!tc.settings.swipeSeek && !tc.settings.swipeVolume) || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  // A new swipe after a pause: which video, and which way. It keeps that way until the fingers stop.
  const now = performance.now();
  if (now - swipe.at > 250) {
    swipe.axis = null; swipe.video = null;
    if (!e.deltaX && !e.deltaY) return;
    const video = swipeVideo(e);
    if (video) {
      const axis = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? "x" : "y";
      if (axis === "x" ? tc.settings.swipeSeek && !seekOff() && isFinite(video.duration) && video.duration > 0 : tc.settings.swipeVolume && volumeSwipeAllowed(video.ownerDocument)) { swipe.axis = axis; swipe.video = video; }
    }
    swipe.pass = !swipe.video; // not ours: the page scrolls as usual until the fingers stop
  }
  swipe.at = now;
  if (swipe.pass || !swipe.video) return;
  e.preventDefault(); e.stopPropagation();
  const video = swipe.video, lines = e.deltaMode !== 0, turn = tc.settings.swipeReverse ? -1 : 1;
  if (swipe.axis === "x") {
    if (!e.deltaX) return;
    // Fingers right = forward (with natural scrolling, the content follows the fingers, so deltaX is negative).
    // As in the app: about one and a half video widths of travel cross the whole video, within 0.05-0.5 s a
    // point; a mouse's sideways wheel steps 5 s a notch.
    // Chrome and Safari report a mouse wheel in pixels too (about 100 a notch), so no one event moves more than a
    // notch would.
    const right = -e.deltaX * turn, width = Math.max(200, video.getBoundingClientRect().width);
    const step = lines ? Math.sign(right) * 5 : Math.max(-5, Math.min(5, right * Math.min(0.5, Math.max(0.05, video.duration / (width * 1.5)))));
    const to = Math.min(Math.max(0, video.currentTime + step), Math.max(0, video.duration - 0.05));
    video.currentTime = to;
    swipeNote(video, clock(to) + " / " + clock(video.duration));
  } else {
    if (!e.deltaY) return;
    // Fingers up = louder.
    // At most 5% an event, as for a mouse wheel's notch (see above).
    const up = e.deltaY * turn;
    const volume = Math.min(1, Math.max(0, (video.muted ? 0 : video.volume) + (lines ? Math.sign(up) * 0.05 : Math.max(-0.05, Math.min(0.05, up * 0.003)))));
    if (volume > 0 && video.muted) video.muted = false;
    video.volume = volume;
    swipeNote(video, "Volume " + Math.round(volume * 100) + "%");
  }
}

// --- Embedded players -------------------------------------------------------------------------------------------
// A video inside an embedded frame (Dailymotion, embedded Vimeo...) cannot dim or light the page around its frame.
// So its frame only reports: where the picture is, by a plain message to the frame above (no picture data), and
// a tiny copy of the picture, through the extension itself, which page scripts cannot read. The top page then runs
// theatre mode with the frame's box in the video's place.
var remote = null; // in the video's frame: { token, ambient, timer }
var lastRemote = null; // the token of the one before
// In the top page: tokens announced through the extension, each with the frame (the iframe element on this page)
// whose rects it may come in, fixed by the first one that arrives. A page script can see a token on its way up, but
// cannot then use it from a frame of its own.
var knownTokens = new Map(); // token -> { frame }

// The key press being handled, the same for every copy of this script that hears it.
var keyStamp = null;
function keyStampOf(event) { return event.timeStamp + ":" + event.keyCode; }
function topRoot() {
  try { return window.top.document.documentElement; } catch (e) { return document.documentElement; }
}
// That a copy of this script has acted on this key press, for the top page (see the keydown listener).
// Only a copy with a video worth the name says so (one at least 200 px wide, or audio): a small or hidden video in a
// same-site widget must not keep the key from the player in a frame from another site.
function markActed(stamp) {
  if (!tc.mediaElements.some((v) => v.localName === "audio" || v.getBoundingClientRect().width >= 200)) return;
  try { topRoot().setAttribute("data-ffwd-acted", stamp); } catch (e) {}
}
function claimKey() {
  if (!keyStamp) return true;
  const root = topRoot();
  if (root.getAttribute("data-ffwd-key") === keyStamp) return false;
  root.setAttribute("data-ffwd-key", keyStamp);
  return true;
}
// Theatre mode run by another copy of this script, in a page this one can see.
function foreignLayer() {
  return !!topRoot().ownerDocument.querySelector(".ffwd-theatre:not(.ffwd-out)");
}

// T or ` in a top page that has no video of its own.
function askFrames(ambient, stamp) {
  // After every copy that heard the key has had its turn: one of them may have answered it already.
  setTimeout(() => {
    if (document.documentElement.getAttribute("data-ffwd-key") === stamp) return;
    if (theatre && theatre.far) {
      // This page is showing an embedded frame's video: off, or over to the other mode in the same frame.
      const token = theatre.far.token, same = theatre.ambient === ambient;
      stopTheatre(!same);
      if (!same) tellFrames({ ask: ambient, to: token });
      return;
    }
    tellFrames({ ask: ambient, off: foreignLayer() });
  }, 0);
}

function tellFrames(what) {
  toExtension({ ffwdAmbient: what });
}

// The part of a rectangle that lies inside a box W by H whose corner is the origin.
function clipRect(r, W, H) {
  const x = Math.max(0, r.x), y = Math.max(0, r.y);
  return { x, y, w: Math.max(0, Math.min(W, r.x + r.w) - x), h: Math.max(0, Math.min(H, r.y + r.h) - y) };
}

function startRemote(video, ambient) {
  const win = video.ownerDocument.defaultView;
  if (!playerSized(video)) return; // an advert or a thumbnail, not the player
  // Frames this script can see into (same site) need no messages: climb through them, adding up where each sits.
  let top = win, outer = null;
  const climb = () => {
    let x = 0, y = 0, w = win;
    for (;;) {
      let fe = null;
      try { fe = w !== w.top && w.frameElement; } catch (e) {}
      if (!fe) break;
      const b = fe.getBoundingClientRect();
      x += b.left + fe.clientLeft; y += b.top + fe.clientTop; w = w.parent; outer = fe;
    }
    top = w;
    return { x, y };
  };
  climb();
  if (top === top.top && outer) {
    // All the way up: this script runs theatre mode in the top page itself, around the outermost frame.
    const frame = outer;
    const far = (frame.ffwdRemote = { frame, video, has: true, fresh: true });
    const place = () => {
      if (!video.isConnected || !frame.isConnected) { if (theatre && theatre.far === far) stopTheatre(); return; }
      const o = climb(), r = pictureRect(video) || video.getBoundingClientRect(), b = frame.getBoundingClientRect();
      // Measured from the outermost frame's own corner, as an embedded frame would report it.
      Object.assign(far, { x: o.x + r.left - b.left - frame.clientLeft, y: o.y + r.top - b.top - frame.clientTop, w: r.width, h: r.height });
      if (!video.paused) far.fresh = true;
    };
    place();
    startTheatre(frame, ambient);
    if (theatre) { theatre.far = far; far.timer = setInterval(place, Math.max(16, 1000 / tc.settings.ambientFps)); }
    else delete frame.ffwdRemote;
    return;
  }
  const token = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const c = document.createElement("canvas");
  c.width = 48; c.height = 27;
  const cx = c.getContext("2d", { willReadFrequently: true });
  let sent = false;
  const tick = () => {
    if (!remote || remote.token !== token) return;
    if (!video.isConnected) return stopRemote(true);
    const r = pictureRect(video) || video.getBoundingClientRect(), o = climb();
    const c = clipRect({ x: r.left, y: r.top, w: r.width, h: r.height }, win.innerWidth, win.innerHeight);
    top.parent.postMessage({ ffwdAmbientRect: { token, ambient, playing: !video.paused, x: o.x + c.x, y: o.y + c.y, w: c.w, h: c.h } }, "*");
    if (!ambient || (video.paused && sent)) return;
    try {
      cx.drawImage(video, 0, 0, c.width, c.height);
      const d = cx.getImageData(0, 0, c.width, c.height).data; // refused for a video this frame may not read
      let text = "";
      for (let i = 0; i < d.length; i += 4) text += String.fromCharCode(d[i], d[i + 1], d[i + 2]);
      tellFrames({ frame: token, w: c.width, h: c.height, px: btoa(text) });
      sent = true;
    } catch (e) {}
  };
  const onKey = (e) => { if (e.key === "Escape") stopRemote(true); };
  document.addEventListener("keydown", onKey, true);
  remote = { token, ambient, onKey, timer: setInterval(tick, Math.max(16, 1000 / tc.settings.ambientFps)) };
  tellFrames({ hello: token });
  tick();
}

function stopRemote(tell) {
  if (!remote) return;
  clearInterval(remote.timer);
  document.removeEventListener("keydown", remote.onKey, true);
  if (tell) tellFrames({ end: remote.token });
  lastRemote = remote.token;
  remote = null;
}

// Where an embedded frame says its picture is. A frame in between adds its own position and passes it up; the top
// page starts (or keeps up) theatre mode around the frame.
window.addEventListener("message", (e) => {
  const m = e.data && e.data.ffwdAmbientRect;
  if (!m || typeof m.token !== "string" || ![m.x, m.y, m.w, m.h].every(Number.isFinite) || !tc.settings.enabled) return;
  // The message comes from the frame that has the video, which can sit inside a frame of its own site (posting for
  // it): the frame on this page is the one it lies in.
  let s = e.source;
  try {
    while (s && s !== s.parent && s.parent !== window) s = s.parent;
  } catch (x) { return; }
  if (!s || s.parent !== window) return;
  const frame = [...document.querySelectorAll("iframe, frame")].find((f) => f.contentWindow === s);
  if (!frame) return;
  if (window !== window.top) {
    // Only the part this frame shows, placed where the frame sits here.
    const b = frame.getBoundingClientRect(), c = clipRect(m, frame.clientWidth, frame.clientHeight);
    return window.parent.postMessage({ ffwdAmbientRect: { ...m, x: c.x + b.left + frame.clientLeft, y: c.y + b.top + frame.clientTop, w: c.w, h: c.h } }, "*");
  }
  // Only a frame this extension is running in may switch it on: its token came through the extension first, and
  // stays tied to the frame it first came from.
  const known = knownTokens.get(m.token);
  if (!known) return;
  if (!known.frame) known.frame = frame;
  else if (known.frame !== frame) return;
  if (theatre && (!theatre.far || theatre.far.token !== m.token)) {
    // One at a time. When several frames answer the same key press, the playing, larger video wins.
    const now = theatre.far, better = now && !now.video && Date.now() - now.since < 1500 &&
      (!!m.playing !== !!now.playing ? !!m.playing : m.w * m.h > now.w * now.h * 1.2);
    if (!better) { knownTokens.delete(m.token); return tellFrames({ stop: m.token }); }
    stopTheatre(true);
  }
  if (frame.ffwdRemote && frame.ffwdRemote.token !== m.token) delete frame.ffwdRemote;
  const far = frame.ffwdRemote || (frame.ffwdRemote = { token: m.token, frame, has: false, fresh: false, since: Date.now(), canvas: document.createElement("canvas") });
  Object.assign(far, { x: m.x, y: m.y, w: m.w, h: m.h, playing: !!m.playing, seen: Date.now() });
  if (!theatre) {
    startTheatre(frame, !!m.ambient);
    if (theatre) {
      theatre.far = far;
      // The frame went away or stopped reporting: let go.
      far.watch = setInterval(() => { if (!theatre || theatre.far !== far) return clearInterval(far.watch); if (Date.now() - far.seen > 2500) stopTheatre(); }, 1000);
    }
  }
});

var lastRelayedKey = 0; // when this frame last acted on a key from the top page (see below)
chrome.runtime.onMessage.addListener((message) => {
  const m = message && message.ffwdAmbient;
  if (!m) return;
  if (m.key) {
    // A shortcut pressed in the top page, which has no video. Every frame hears it; one acts if its video is the one
    // being watched: playing with sound, at least 200 px wide (muted adverts that play by themselves do not count),
    // or muted with FFWD's own key, or the frame acted on a key in the last 15 s (so frame steps and speed changes
    // still reach a video the user just paused).
    if (window === window.top || !tc.settings.enabled || typeof m.key.action !== "string") return;
    const watched = tc.mediaElements.some((v) => !v.paused && (v.muted ? v.ffwdMuted : v.volume > 0) && v.getBoundingClientRect().width >= 200);
    const recent = Date.now() - lastRelayedKey < 15000 && tc.mediaElements.some((v) => v.currentTime > 0 && v.getBoundingClientRect().width >= 200);
    if (!watched && !recent) return;
    lastRelayedKey = Date.now();
    runAction(m.key.action, Number(m.key.value));
  } else if (m.pip) {
    // P in a top page with no video of its own: the frame with the player answers.
    if (window !== window.top && tc.settings.enabled && tc.mediaElements.length) togglePip(true);
  } else if (m.hello) {
    if (window === window.top && typeof m.hello === "string") {
      // Old tokens go, but never the one theatre mode is following.
      if (knownTokens.size > 50) {
        const keep = theatre && theatre.far && theatre.far.token, entry = keep && knownTokens.get(keep);
        knownTokens.clear();
        if (entry) knownTokens.set(keep, entry);
      }
      if (!knownTokens.has(m.hello)) knownTokens.set(m.hello, { frame: null });
    }
  } else if (m.ask !== undefined) {
    // The top page was asked for T or ` and has no video of its own: a frame that has one answers.
    if (window === window.top || !tc.settings.enabled) return;
    const ambient = !!m.ask, mine = remote || theatre;
    if (m.to) { if ((remote ? remote.token : lastRemote) === m.to) { const v = theatreVideo(); stopRemote(false); if (v) startRemote(v, ambient); } }
    else if (m.off ? mine : !mine && tc.mediaElements.length && theatreVideo()) toggleTheatre(ambient);
  } else if (m.stop) {
    if (remote && remote.token === m.stop) stopRemote(false);
    knownTokens.delete(m.stop);
  } else if (m.end) {
    if (theatre && theatre.far && theatre.far.token === m.end) { theatre.far.ended = true; stopTheatre(); }
    knownTokens.delete(m.end);
  } else if (m.frame) {
    const far = theatre && theatre.far;
    if (!far || far.token !== m.frame || typeof m.px !== "string" || !(m.w > 0 && m.w <= 64 && m.h > 0 && m.h <= 64)) return;
    try {
      const raw = atob(m.px);
      if (raw.length !== m.w * m.h * 3) return;
      const img = new ImageData(m.w, m.h);
      for (let i = 0, j = 0; i < raw.length; i += 3, j += 4) { img.data[j] = raw.charCodeAt(i); img.data[j + 1] = raw.charCodeAt(i + 1); img.data[j + 2] = raw.charCodeAt(i + 2); img.data[j + 3] = 255; }
      far.canvas.width = m.w; far.canvas.height = m.h;
      far.canvas.getContext("2d").putImageData(img, 0, 0);
      far.has = far.fresh = true;
    } catch (e) {}
  }
});

// ---------------------------------------------------------------------------------------------------------------
// Extras: frame stepping, time left, speed per site, resume, and watch statistics.
// Everything here stays in this browser (chrome.storage.local). Nothing is sent anywhere. Page addresses are not
// stored: resume positions are filed under a one-way hash of the address. The speed per site is kept under the
// site's name (such as www.youtube.com). In a private window none of this is written.
// ---------------------------------------------------------------------------------------------------------------

// A private (incognito) window: what is watched there leaves nothing behind. Saved speeds and positions are still
// read.
const privateWindow = !!(chrome.extension && chrome.extension.inIncognitoContext);

function siteHost() {
  try { return window.top.location.hostname; } catch (e) { return location.hostname; }
}

var siteSpeedTimer = null;
function saveSiteSpeed(speed) {
  if (!tc.settings.rememberSpeed || privateWindow) return;
  clearTimeout(siteSpeedTimer);
  siteSpeedTimer = setTimeout(() => {
    chrome.storage.local.get({ siteSpeeds: {} }, (local) => {
      const all = local.siteSpeeds || {}, host = siteHost();
      delete all[host]; // re-added last, so the oldest sites are the first to go
      all[host] = speed;
      const keys = Object.keys(all);
      for (const k of keys.slice(0, Math.max(0, keys.length - 500))) delete all[k];
      chrome.storage.local.set({ siteSpeeds: all });
    });
  }, 500);
}

// --- Frame stepping ---------------------------------------------------------------------------------------------
// The length of a frame is measured from the video itself while it plays (the shortest gap between two frames);
// until that is known, 1/30 s.
function measureFrames(v) {
  // A player that reuses its video element (YouTube) gives it a new source: measure again.
  if (v.ffwdFrames && v.ffwdFrames.src !== v.currentSrc) v.ffwdFrames = null;
  if (v.ffwdFrames || !v.requestVideoFrameCallback) return;
  const m = (v.ffwdFrames = { last: -1, len: 0, n: 0, src: v.currentSrc });
  const on = (now, meta) => {
    if (v.currentSrc !== m.src) { if (v.ffwdFrames === m) v.ffwdFrames = null; return; }
    const d = meta.mediaTime - m.last;
    m.last = meta.mediaTime;
    if (d > 1 / 130 && d < 0.2) { m.len = m.len ? Math.min(m.len, d) : d; m.n++; }
    if (m.n < 40 && v.isConnected) v.requestVideoFrameCallback(on);
  };
  v.requestVideoFrameCallback(on);
}

function frameStep(v, dir) {
  if (!v.paused) v.pause();
  const len = (v.ffwdFrames && v.ffwdFrames.len) || 1 / 30;
  const t = v.currentTime + dir * len;
  v.currentTime = Math.max(0, isFinite(v.duration) ? Math.min(v.duration, t) : t);
}

// --- Time left --------------------------------------------------------------------------------------------------
function clock(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
}

function showTimeLeft(v) {
  const el = v.vsc && v.vsc.timeLeft;
  if (!el) return;
  const ok = isFinite(v.duration) && v.duration > 0;
  const text = ok ? clock((v.duration - v.currentTime) / (v.playbackRate || 1)) + " left" : "";
  if (el.textContent !== text) el.textContent = text;
}

// --- Resume -----------------------------------------------------------------------------------------------------
function hashText(text) {
  let a = 2166136261, b = 5381;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

// One-way key for "this video on this page": the address (YouTube: the video id) plus the video's length.
function resumeKey(v) {
  if (!isFinite(v.duration) || v.duration < 120) return null;
  let id;
  try {
    const u = new URL(location.href);
    const yt = /(^|\.)youtube\.com$/.test(u.hostname) && u.searchParams.get("v");
    if (yt) id = "yt:" + yt;
    else { u.hash = ""; for (const p of ["t", "start", "time_continue"]) u.searchParams.delete(p); id = u.href; }
  } catch (e) { return null; }
  return hashText(id + "|" + Math.round(v.duration));
}

function resumeCheck(v) {
  const key = resumeKey(v);
  if (!key || v.ffwdResumeKey === key) return;
  v.ffwdResumeKey = key;
  if (!tc.settings.resumePlayback || seekOff()) return;
  chrome.storage.local.get({ resume: {} }, (local) => {
    const e = (local.resume || {})[key];
    // Only when the site has not already put the video somewhere itself.
    if (e && v.ffwdResumeKey === key && v.currentTime < 5 && e.t > 30 && e.t < v.duration - 15) v.currentTime = Math.max(0, e.t - 2);
  });
}

function resumeSave() {
  if (!tc.settings.resumePlayback || privateWindow) return;
  const changes = [];
  for (const v of tc.mediaElements) {
    const key = v.ffwdResumeKey;
    if (!key || key !== resumeKey(v) || (v.paused && !v.ended && v.ffwdResumeSaved === v.currentTime)) continue;
    const nearEnd = v.ended || v.duration - v.currentTime < Math.max(20, v.duration * 0.03);
    if (nearEnd) changes.push([key, null]);
    else if (v.currentTime > 30) changes.push([key, v.currentTime]);
    v.ffwdResumeSaved = v.currentTime;
  }
  if (!changes.length) return;
  chrome.storage.local.get({ resume: {} }, (local) => {
    const all = local.resume || {}, now = Date.now();
    for (const [key, t] of changes) { delete all[key]; if (t != null) all[key] = { t: Math.round(t), d: now }; }
    const keys = Object.keys(all).filter((k) => { if (now - all[k].d > 90 * 864e5) { delete all[k]; return false; } return true; });
    for (const k of keys.slice(0, Math.max(0, keys.length - 300))) delete all[k];
    chrome.storage.local.set({ resume: all });
  });
}

// --- Statistics -------------------------------------------------------------------------------------------------
// Seconds watched and seconds saved (by playing faster than 1×), added up per day.
var statsPending = [0, 0], statsLast = 0;

function statsTick(now) {
  const dt = Math.min((now - statsLast) / 1000, 70);
  statsLast = now;
  let playing = false;
  for (const v of tc.mediaElements) {
    const is = !v.paused && !v.ended && !v.muted && v.readyState > 2;
    // Counted once per page, for the fastest video playing with sound, and only if it was already playing a tick ago.
    if (is && v.ffwdWasPlaying && !playing && dt > 0) {
      playing = true;
      statsPending[0] += dt;
      statsPending[1] += dt * (v.playbackRate - 1);
    }
    v.ffwdWasPlaying = is;
  }
}

function statsFlush() {
  const [w, s] = statsPending;
  if (w < 1) return;
  statsPending = [0, 0];
  if (privateWindow) return;
  const d = new Date(), day = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  chrome.storage.local.get({ stats: { days: {}, older: [0, 0] } }, (local) => {
    const st = local.stats || {};
    st.days = st.days || {}; st.older = st.older || [0, 0];
    const cur = st.days[day] || [0, 0];
    st.days[day] = [cur[0] + w, cur[1] + s];
    // Days more than 400 back are folded into one all-time figure.
    const cut = new Date(d.getTime() - 400 * 864e5).toISOString().slice(0, 10);
    for (const k of Object.keys(st.days)) if (k < cut) { st.older[0] += st.days[k][0]; st.older[1] += st.days[k][1]; delete st.days[k]; }
    chrome.storage.local.set({ stats: st });
  });
}

// The once-a-second clock for time left, resume and stats runs only while the page has a video or audio player:
// most pages (and the many ad and analytics frames on them) have none, and a timer that wakes every second in each of
// them costs battery for nothing. It stops again when the last player is gone.
var extrasTimer = null, extrasListening = false;
function startExtras() {
  if (extrasTimer) return;
  let n = 0;
  statsLast = Date.now();
  const leave = () => { statsTick(Date.now()); resumeSave(); statsFlush(); };
  extrasTimer = setInterval(() => {
    if (!tc.mediaElements.length) { clearInterval(extrasTimer); extrasTimer = null; leave(); return; }
    n++;
    for (const v of tc.mediaElements) { measureFrames(v); showTimeLeft(v); resumeCheck(v); }
    statsTick(Date.now());
    // Saved every few seconds: a page that is closing often can't finish a save any more.
    if (n % 5 === 0) { resumeSave(); statsFlush(); }
  }, 1000);
  if (extrasListening) return;
  extrasListening = true;
  addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", () => { if (document.hidden) leave(); });
}

})();
