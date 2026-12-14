import json, shutil, zipfile
from pathlib import Path
root=Path(__file__).resolve().parent
# Public key that pins the Chrome extension ID to icfbghdedlfaeogfbjflhgoibpfninje (native/Install.command registers that ID).
CHROME_KEY='MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA2o9FekOyIbrFjezZuhEpKrvgcGTqFgbn6NDrj4I/QC6tB+xScH961XDNEP4OWvZftt9Hu12Wa5hKlt6FKL0kRW3/rbX/D1h2vJZHE3WXvlqH5BKkOjYilRPUGMaeASYATB7/AhwFyfmuBuRWADR51iLTkppMo26yGTi/nwF9dkURnf6oIZh1j5s88dmh5vWQdcyR64pIS68oEu0S/FyhltzK2yzBOoAPd7Pnj19PZtAxs+E9byO7jSg/L0BkUasXF4IkPczKNQ0dham+mBSez3O8UqStriTkheM8Sgapy4C9VcJwNYMDfiva5PedltBViSRIItliaE/OwA4rmMvYMwIDAQAB'
# AMO never takes a version number twice; 0.5.0 was signed unlisted, so the listed Firefox build is ahead.
FIREFOX_VERSION='0.5.3'
for browser in ['Firefox','Chrome','Safari']:
    dst=root/'build'/browser
    dst.mkdir(parents=True,exist_ok=True)
    m=json.loads((root/'manifest.json').read_text())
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
        for file in ['handoff.js','background.js','worker.js','inject.js','feeds.js','playing.js','pause.js','inject.css','shadow.css','options.html','options.css','options.js','popup.html','popup.js','popup.css','LICENSE']+[str(p.relative_to(root)) for p in (root/'icons').glob('*.png')]:
            (dst/file).parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(root/file,dst/file)
            z.write(dst/file,file)
        (dst/'manifest.json').write_text(json.dumps(m,indent=2))
        z.write(dst/'manifest.json','manifest.json')
# The Chrome Web Store takes no "key" (it gives the item its own ID): the same Chrome build without it, made every time
# so the store zip is never behind the source.
m=json.loads((root/'build'/'Chrome'/'manifest.json').read_text()); m.pop('key')
store=root/'build'/f"FFWD-Chrome-WebStore-{m['version']}.zip"
with zipfile.ZipFile(store,'w',zipfile.ZIP_DEFLATED) as z:
    for p in sorted((root/'build'/'Chrome').rglob('*')):
        if p.is_file() and p.name not in ('manifest.json','.DS_Store'): z.write(p,str(p.relative_to(root/'build'/'Chrome')))
    z.writestr('manifest.json',json.dumps(m,indent=2))
