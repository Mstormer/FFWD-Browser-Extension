#!/bin/bash
# Installs the FFWD helper that the browser extensions use to open videos in FFWD.
# Usage: Install.command [--firefox] [--chrome] [--all]
#   No flags: Firefox, plus Chrome if Google Chrome is installed (no questions asked).
set -eu
cd "$(dirname "$0")"
/usr/bin/python3 - "$@" <<'PY'
import json, pathlib, shutil, sys
args=set(sys.argv[1:])
unknown=args-{'--firefox','--chrome','--all'}
if unknown: raise SystemExit('Unknown option: '+' '.join(sorted(unknown))+'\nUsage: Install.command [--firefox] [--chrome] [--all]')
CHROME_ID='icfbghdedlfaeogfbjflhgoibpfninje'   # fixed by the "key" in the Chrome manifest (build.py)
FIREFOX_ID='vsc-feeds@ericlouw.local'
if not args:
    args={'--firefox'}|({'--chrome'} if pathlib.Path('/Applications/Google Chrome.app').exists() else set())
if '--all' in args: args|={'--firefox','--chrome'}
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
if '--firefox' in args:
    install('Mozilla',allowed_extensions=[FIREFOX_ID]); print('Firefox helper installed.')
if '--chrome' in args:
    install('Google/Chrome',allowed_origins=['chrome-extension://'+CHROME_ID+'/']); print('Chrome helper installed.')
PY
