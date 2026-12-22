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
      best={score,url:url || web(location.href),direct,time:Number.isFinite(v.currentTime)?v.currentTime:0,rate:Number.isFinite(v.playbackRate)&&v.playbackRate>0?v.playbackRate:1,el:v};
    }
    for (const el of root.querySelectorAll("*")) if (el.shadowRoot) scan(el.shadowRoot);
  }
  scan(document);
  if (!best) return null;
  globalThis.__ffwdPick={el:best.el,score:best.score};   // paused later by pause.js, only after FFWD took the video
  const {el,...row}=best;
  // a name for FFWD's window and info panel: the page's own title for its video when it is about this address (sites that change
  // video without a page load leave the first one's behind), else the tab's title without its unread count
  const meta=p=>document.querySelector(`meta[property="${p}"]`)?.content || "";
  let own=false;
  try { const a=new URL(meta("og:url")), b=new URL(location.href);
        own=a.pathname===b.pathname && a.searchParams.get("v")===b.searchParams.get("v"); } catch {}
  const name=(own && meta("og:title")) || (document.title || "").replace(/^\(\d+\)\s*/,"") || "";
  row.title=Array.from(name.trim()).slice(0,300).join("");   // whole characters: half an emoji broke the native host
  return row;
})();
