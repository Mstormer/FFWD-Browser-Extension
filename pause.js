// Executed in every frame after a handoff FFWD accepted: pauses the chosen video in the frame that picked it. If the scan's
// note is gone (the page swapped its player, or the note didn't survive between injections), the video is found again: a
// playing one whose score (visible area, as playing.js counts it) is the one sent, or whose address is the one sent.
(() => {
  const best = globalThis.__FFWD_BEST, src = globalThis.__FFWD_SRC, pick = globalThis.__ffwdPick;
  delete globalThis.__ffwdPick; delete globalThis.__FFWD_BEST; delete globalThis.__FFWD_SRC;
  if (pick && pick.score === best && pick.el.isConnected !== false) { pick.el.pause(); return true; }
  if (pick && pick.score !== best) return false;   // this frame's pick was not the one sent
  const vids = [];
  (function scan(root) {
    for (const v of root.querySelectorAll("video")) vids.push(v);
    for (const el of root.querySelectorAll("*")) if (el.shadowRoot) scan(el.shadowRoot);
  })(document);
  for (const v of vids) {
    if (v.paused || v.ended || v.checkVisibility?.({opacityProperty:true,visibilityProperty:true}) === false) continue;
    const r = v.getBoundingClientRect();
    const w = Math.min(innerWidth,r.right) - Math.max(0,r.left), h = Math.min(innerHeight,r.bottom) - Math.max(0,r.top);
    if ((src && (v.currentSrc || v.src) === src) || (w > 0 && h > 0 && 1e10 + w*h === best)) { v.pause(); return true; }
  }
  return false;
})();
