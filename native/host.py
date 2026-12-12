#!/usr/bin/python3
import json,struct,subprocess,sys
from urllib.parse import urlsplit

def dispatch(msg,run=subprocess.run):
    url=msg['url']
    if not isinstance(url,str) or any(ord(c)<33 for c in url) or '\\' in url:
        return False
    parts=urlsplit(url)
    if parts.scheme not in ('http','https') or not parts.hostname or parts.username is not None:
        return False
    return run(['/usr/bin/open','-b','com.amplifyinteractions.ffwd',url],
               stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10).returncode==0

if __name__=='__main__':
    try:
        stream=sys.stdin.buffer
        size,=struct.unpack('=I',stream.read(4))
        ok=0<size<=131072 and dispatch(json.loads(stream.read(size)))
    except Exception:
        ok=False
    out=json.dumps({'ok':ok}).encode()
    sys.stdout.buffer.write(struct.pack('=I',len(out))+out)
