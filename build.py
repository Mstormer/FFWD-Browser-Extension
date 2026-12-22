import json, shutil, subprocess, zipfile
from pathlib import Path
root=Path(__file__).resolve().parent
# Public key that pins the Chrome extension ID to icfbghdedlfaeogfbjflhgoibpfninje (native/Install.command registers that ID).
CHROME_KEY='MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA2o9FekOyIbrFjezZuhEpKrvgcGTqFgbn6NDrj4I/QC6tB+xScH961XDNEP4OWvZftt9Hu12Wa5hKlt6FKL0kRW3/rbX/D1h2vJZHE3WXvlqH5BKkOjYilRPUGMaeASYATB7/AhwFyfmuBuRWADR51iLTkppMo26yGTi/nwF9dkURnf6oIZh1j5s88dmh5vWQdcyR64pIS68oEu0S/FyhltzK2yzBOoAPd7Pnj19PZtAxs+E9byO7jSg/L0BkUasXF4IkPczKNQ0dham+mBSez3O8UqStriTkheM8Sgapy4C9VcJwNYMDfiva5PedltBViSRIItliaE/OwA4rmMvYMwIDAQAB'
# AMO never takes a version number twice; 0.5.0 was signed unlisted, so the listed Firefox build is ahead.
FIREFOX_VERSION='0.6.3'
# Both content scripts stay out of Cloudflare's challenge frames (Turnstile), which the manifest also excludes: about:blank
# and srcdoc frames inside one are not matched by the manifest's patterns.
SKIP_CHALLENGE='''function ffwdChallengeFrame(loc) {
  return /(^|\\.)challenges\\.cloudflare\\.com$/.test(loc.hostname) || loc.pathname.indexOf("/cdn-cgi/challenge-platform/") === 0;
}
try {
  if (ffwdChallengeFrame(location)) return;
  // about:blank and srcdoc frames inherit their parent's origin, so the parent can be read.
  if (/^(about|blob|data):/.test(location.protocol) && window.parent !== window && ffwdChallengeFrame(window.parent.location)) return;
} catch (e) {}
'''
CONTENT_HEAD='''(function () {
'''+SKIP_CHALLENGE+'''if (window.__ffwdContentLoaded) return;
window.__ffwdContentLoaded = true;
'''
for browser in ['Firefox','Chrome','Safari']:
    dst=root/'build'/browser
    dst.mkdir(parents=True,exist_ok=True)
    m=json.loads((root/'manifest.json').read_text())
    for cs in m['content_scripts']:
        if 'inject.js' in cs['js']: cs['js']=['content.js']
    if browser=='Firefox':
        m['version']=FIREFOX_VERSION
        # activeTab covers only the top page; players in cross-origin iframes need host access to be found.
        m['permissions']+=['http://*/*','https://*/*','file:///*']
    if browser!='Firefox':
        m.pop('browser_specific_settings')
        m['background']={'service_worker':'worker.js'} if browser=='Chrome' else dict(scripts=['handoff.js','background.js'],persistent=False)
        m['manifest_version']=3
        m['action']=m.pop('browser_action')
        m['permissions'].append('scripting')
        m['host_permissions']=['http://*/*','https://*/*','file:///*']
        m['web_accessible_resources']=[dict(resources=m['web_accessible_resources'],matches=['<all_urls>'])]
        if browser=='Chrome': m['key']=CHROME_KEY
    with zipfile.ZipFile(dst.with_suffix('.zip'),'w',zipfile.ZIP_DEFLATED) as z:
        # feeds.js and inject.js ship as one content.js, wrapped in a function so that a second run in the same
        # frame (Safari can inject twice) never redeclares their top-level names, and so that they stay out of
        # Cloudflare's challenge frames (Turnstile), which the manifest also excludes.
        (dst/'content.js').write_text(CONTENT_HEAD+(root/'feeds.js').read_text()+'\n'+(root/'inject.js').read_text()+'\n})();\n')
        z.write(dst/'content.js','content.js')
        (dst/'key-gate.js').write_text('(function () {\n'+SKIP_CHALLENGE+(root/'key-gate.js').read_text()+'})();\n')
        z.write(dst/'key-gate.js','key-gate.js')
        for file in ['handoff.js','background.js','worker.js','playing.js','pause.js','inject.css','shadow.css','options.html','options.css','options.js','popup.html','popup.js','popup.css','LICENSE']+[str(p.relative_to(root)) for p in (root/'icons').glob('*.png')]:
            (dst/file).parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(root/file,dst/file)
            z.write(dst/file,file)
        (dst/'manifest.json').write_text(json.dumps(m,indent=2))
        z.write(dst/'manifest.json','manifest.json')
# The Chrome Web Store takes no "key" (it gives the item its own ID): the same Chrome build without it, made every time
# so the store zip is never behind the source.
m=json.loads((root/'build'/'Chrome'/'manifest.json').read_text()); m.pop('key')
store=root/'build'/f"FFWD-Chrome-WebStore-{m['version']}.zip"
# A store zip already committed is a released package: it is left as it is, so newer code never goes out under an old number.
def committed(p):
    try: return subprocess.run(['git','cat-file','-e','HEAD:'+p.relative_to(root).as_posix()],cwd=root,capture_output=True).returncode==0
    except OSError: return False
if store.exists() and committed(store):
    print(f'Kept {store.name} as committed. Raise the version in manifest.json for a new store package.')
else:
  with zipfile.ZipFile(store,'w',zipfile.ZIP_DEFLATED) as z:
    for p in sorted((root/'build'/'Chrome').rglob('*')):
        if p.is_file() and p.name not in ('manifest.json','.DS_Store'): z.write(p,str(p.relative_to(root/'build'/'Chrome')))
    z.writestr('manifest.json',json.dumps(m,indent=2))
