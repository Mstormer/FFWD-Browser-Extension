// Executed in every frame after a handoff FFWD accepted: pauses the chosen video in the frame that picked it.
(() => {
  const best = globalThis.__FFWD_BEST, pick = globalThis.__ffwdPick;
  delete globalThis.__ffwdPick;
  if (pick && pick.score === best) { pick.el.pause(); return true; }
  return false;
})();
