#!/bin/bash
set -eu
cd "$(dirname "$0")"
/usr/bin/python3 - <<'PY'
import json, pathlib, shutil, re
base=pathlib.Path.home()/'Library/Application Support'
host=base/'FFWD Browser Bridge/host.py'
host.parent.mkdir(exist_ok=True)
shutil.copyfile('host.py',host)
host.chmod(0o700)
def install(folder,**access):
    name='com.amplifyinteractions.ffwd'
    dest=base/folder/'NativeMessagingHosts'
    dest.mkdir(parents=True,exist_ok=True)
    (dest/(name+'.json')).write_text(json.dumps(dict(name=name,description='Open web videos in FFWD',path=str(host),type='stdio',**access),indent=2))
install('Mozilla',allowed_extensions=['vsc-feeds@ericlouw.local'])
print('Firefox helper installed.')
cid=input('Optional Chrome extension ID from chrome://extensions (Return to skip): ').strip()
if cid:
    if not re.fullmatch('[a-p]{32}',cid): raise SystemExit('Invalid Chrome ID')
    install('Google/Chrome',allowed_origins=['chrome-extension://'+cid+'/'])
    print('Chrome helper installed.')
PY
