(function () {
function ffwdChallengeFrame(loc) {
  return /(^|\.)challenges\.cloudflare\.com$/.test(loc.hostname) || loc.pathname.indexOf("/cdn-cgi/challenge-platform/") === 0;
}
try {
  if (ffwdChallengeFrame(location)) return;
  // about:blank and srcdoc frames inherit their parent's origin, so the parent can be read.
  if (/^(about|blob|data):/.test(location.protocol) && window.parent !== window && ffwdChallengeFrame(window.parent.location)) return;
} catch (e) {}
// Runs at document_start, before any of the page's scripts, so that FFWD's key listeners are the first on the
// window's capture phase. A page's own listeners there would otherwise see a key FFWD overrides before FFWD can hold
// it back: Prime Video and Reddit put theirs on while the page loads, and content.js starts only once it has loaded.
// content.js hands its key listeners to this gate (onKeys in inject.js); until it does, the gate does nothing.
if (typeof window.ffwdKeyGate !== "function") {
  const listeners = { keydown: [], keypress: [], keyup: [] };
  window.ffwdKeyGate = (type, fn) => { if (!listeners[type].includes(fn)) listeners[type].push(fn); };
  for (const type of Object.keys(listeners)) {
    window.addEventListener(type, (event) => {
      // A listener that holds the key back stops the rest, as stopImmediatePropagation would among separate ones.
      for (const fn of listeners[type]) { fn(event); if (event.ffwdHeld) break; }
    }, true);
  }
}
// Vimeo's player loads a long video in more pieces than a page's list of loaded files keeps (250), and a video opened after
// that would be missing from it. Open in FFWD finds the video's address there (see playing.js).
if (/(^|\.)vimeo\.com$/.test(location.hostname)) try { performance.setResourceTimingBufferSize(5000); } catch (e) {}
})();
