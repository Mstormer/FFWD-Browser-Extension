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
