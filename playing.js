// Executed on demand in accessible frames. Return only the best visible player.
(() => {
  function web(raw) {
    if (!raw) return null;
    try {
      const u = new URL(raw, location.href);
      if (/^https?:$/.test(u.protocol) && !u.username && !u.password) return u.href;
    } catch {}
    return null;
  }
  let best = null;
  function scan(root) {
    for (const v of root.querySelectorAll("video")) {
      const r = v.getBoundingClientRect();
      const w = Math.min(innerWidth,r.right) - Math.max(0,r.left);
      const h = Math.min(innerHeight,r.bottom) - Math.max(0,r.top);
      if (w<=0 || h<=0 || v.ended || v.checkVisibility?.({opacityProperty:true,visibilityProperty:true})===false) continue;
      const score = (v.paused ? 0 : 1e10) + w*h;
      if (best && best.score >= score) continue;
      let url = web(v.currentSrc || v.src);
      const direct = !!url;
      for (let el=v; !url && el; el=el.parentElement || el.getRootNode().host) {
        if (el.localName==="shreddit-post") { url=web(el.getAttribute("permalink")); if (url) break; }
        if (!url && el.matches('article,[role="article"],shreddit-post')) {
          const link=el.querySelector('a[href*="/reel/"],a[href*="/reels/"],a[href*="/comments/"],a[href*="/videos/"]');
          if (link && link.origin===location.origin) url=web(link.href);
          break;
        }
      }
      best={score,url:url || web(location.href),direct,time:Number.isFinite(v.currentTime)?v.currentTime:0,el:v};
    }
    for (const el of root.querySelectorAll("*")) if (el.shadowRoot) scan(el.shadowRoot);
  }
  scan(document);
  if (!best) return null;
  globalThis.__ffwdPick={el:best.el,score:best.score};   // paused later by pause.js, only after FFWD took the video
  const {el,...row}=best;
  return row;
})();
