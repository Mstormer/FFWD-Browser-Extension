#!/usr/bin/python3
import json,struct,subprocess,sys
import math
from urllib.parse import urlsplit,urlencode,quote

def dispatch(msg,run=subprocess.run):
    def web(u):
        if not isinstance(u,str) or any(ord(c)<33 for c in u) or '\\' in u: return False
        try: parts=urlsplit(u)
        except ValueError: return False
        return parts.scheme in ('http','https') and bool(parts.hostname) and parts.username is None
    url=msg['url']
    if not web(url): return False
    def num(v,lo,hi): return isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v) and lo<v<hi
    q={'url':url}
    t,r=msg.get('time'),msg.get('rate')
    if num(t,0,1e7): q['t']=f'{t:.3f}'          # FFWD continues from where the browser paused
    if num(r,0,17): q['r']=f'{r:g}'    # at the browser's speed, 1x too (FFWD would use its own saved speed)
    n=msg.get('title')
    if isinstance(n,str) and n.strip(): q['title']=''.join(c for c in n.strip()[:300] if ord(c)>=32 and not 0xD800<=ord(c)<0xE000)   # the page's title, as FFWD's name for it
    if web(msg.get('page')): q['page']=msg['page']   # url is a stream that expires; this is the page it came from
    target='ffwd://open?'+urlencode(q,quote_via=quote) if len(q)>1 else url
    return run(['/usr/bin/open','-b','com.amplifyinteractions.ffwd',target],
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
