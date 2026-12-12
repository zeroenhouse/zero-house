import csv,json,re,sys,time,html,unicodedata,urllib.parse,urllib.request,os
SRC=sys.argv[1]; OUT=f'./work/crosscheck/{SRC}.json'
X7='./work/crosscheck/p7_urls.json'
rows=list(csv.DictReader(open('./data/masters/slot_payout.csv')))
UA={'User-Agent':'Mozilla/5.0 (compatible; research-check)'}
last=[0]
def get(u):
    w=3-(time.time()-last[0])
    if w>0: time.sleep(w)
    last[0]=time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=25) as r: return r.read().decode('utf-8','replace')
    except Exception as e: return ''
def text(s): return html.unescape(re.sub(r'<[^>]+>',' ',s))
def norm(s):
    s=unicodedata.normalize('NFKC',s).lower()
    s=re.sub(r'^(スマスロ|パチスロ|ﾊﾟﾁｽﾛ|lパチスロ|l|s)\s*','',s)
    s=s.replace('ⅰ','i').replace('ⅱ','ii').replace('ⅲ','iii').replace('ⅳ','iv').replace('ⅴ','v').replace('ⅵ','vi').replace('ⅶ','vii').replace('ⅷ','viii')
    return re.sub(r'[\s・:：!！?？~〜\-－_()（）「」『』.,、。☆★♪＆&\'"]','',s)
def core(name):
    n=norm(name); return n
def match(title,name):
    t=norm(title); n=core(name)
    if not n: return False
    if n in t:
        # avoid V matching VI etc.: next char after match must not be roman/digit
        i=t.find(n); nxt=t[i+len(n):i+len(n)+1]
        return not re.match(r'[ivx0-9]',nxt)
    return False
NUM=r'(\d{2,3}\.\d)\s*[%％]'
def parse_table(page,keys=('出玉率','機械割')):
    for m in re.finditer(r'(?s)<table.*?</table>',page):
        t=m.group(0)
        if not any(k in t for k in keys): continue
        res={}
        for tr in re.findall(r'(?s)<tr.*?</tr>',t):
            cells=[re.sub(r'\s+',' ',unicodedata.normalize('NFKC',text(c))).strip() for c in re.findall(r'(?s)<t[hd][^>]*>(.*?)</t[hd]>',tr)]
            if not cells: continue
            mm=re.match(r'^(?:設定)?([1-6])$',cells[0].replace(' ',''))
            if not mm: continue
            # payout cell = last cell with a %
            pv=None
            for c in reversed(cells[1:]):
                x=re.search(r'(\d{2,3}(?:\.\d+)?)\s*%',c)
                if x: pv=float(x.group(1)); break
                if c in('-','ー','－','―','—'): pv='x'; break
            if pv is None:
                # 数値と「%」が別のセル・別のタグに分かれている表に対応
                xs=re.findall(r'(?<![\d/.])(\d{2,3}\.\d+)\s*%',' '.join(cells[1:]))
                if xs: pv=float(xs[-1])
            res[int(mm.group(1))]=pv
        if res: return res, re.sub(r'\s+',' ',text(t))[:300]
    return None,None
out={}
if os.path.exists(OUT): out=json.load(open(OUT))
ONLY=set(filter(None,os.environ.get('ONLY','').split(',')))
for r in rows:
    if ONLY and r['id'] not in ONLY: continue
    if r['id'] in out and not ONLY: continue
    name=r['name']; q=urllib.parse.quote(name); rec={'name':name}
    if SRC=='chon':
        js=get(f'https://chonborista.com/wp-json/wp/v2/search?search={q}&per_page=10')
        try: cands=json.loads(js)
        except: cands=[]
        if not cands:
            q2=urllib.parse.quote(core(name)[:12]); cands=json.loads(get(f'https://chonborista.com/wp-json/wp/v2/search?search={q2}&per_page=10') or '[]')
        for c in cands:
            if match(c['title'],name):
                p=get(c['url']); v,raw=parse_table(p)
                rec.update(url=c['url'],title=c['title'],values=v,raw=raw)
                if v: break
    elif SRC=='p7':
        m=json.load(open(X7)).get(r['id'])
        if m is None: continue
        if m.get('url'):
            pg=get(m['url']); v,raw=parse_table(pg)
            h1=re.search(r'<h1[^>]*>(.*?)</h1>',pg,re.S)
            rec.update(url=m['url'],title=text(h1.group(1)).strip() if h1 else m.get('title'),values=v,raw=raw)
    elif SRC=='pt':
        p=get(f'https://p-town.dmm.com/machines/search?keyword={q}')
        links=re.findall(r'href="(?:https://p-town\.dmm\.com)?(/machines/\d+)"[^>]*>(.*?)</a>',p,re.S)
        seen=set()
        for u,t in links:
            if u in seen: continue
            seen.add(u); t=re.sub(r'\s+',' ',text(t)).strip()
            if match(t,name):
                pg=get('https://p-town.dmm.com'+u); tt=re.sub(r'\s+',' ',text(re.sub(r'(?s)<(script|style).*?</\1>','',pg)))
                h1=re.search(r'<h1[^>]*>(.*?)</h1>',pg,re.S)
                g=lambda pat: (re.search(pat,tt) or [None,None])[1]
                rec.update(url='https://p-town.dmm.com'+u,title=t,h1=text(h1.group(1)).strip() if h1 else '',
                  model=g(r'型式名\s+(\S+)'),maker=g(r'メーカー名\s+(\S+)'),range=g(r'機械割\s+([0-9.]+%\s*〜\s*[0-9.]+%)'),start=g(r'導入開始日\s+(\d{4}年\d{2}月\d{2}日)'))
                break
    elif SRC=='pw':
        p=get(f'https://www.p-world.co.jp/machine/search?name={q}')
        links=re.findall(r'href="(https://www\.p-world\.co\.jp/machine/database/\d+)"[^>]*>([^<]*)<',p)
        best=None
        for u,t in links:
            if norm(t)==core(name): best=(u,t); break
        if not best:
            for u,t in links:
                if norm(t) in (core(name), core('スマスロ'+name)) or re.sub(r'^(スマスロ|パチスロ)','',norm(t))==core(name): best=(u,t); break
        rec['cands']=[t for u,t in links][:8]
        if best:
            pg=get(best[0]); tt=re.sub(r'\s+',' ',text(re.sub(r'(?s)<(script|style).*?</\1>','',pg)))
            g=lambda pat: (re.search(pat,tt) or [None,None])[1]
            rec.update(url=best[0],title=best[1],maker=g(r'メーカー ： (\S+)'),type=g(r'タイプ ： (\S+)'),range=g(r'機械割 ： ([0-9.]+% ～ [0-9.]+%)'),kentei=g(r'検定番号 ：(\S+)'),model=g(r'型式名 ： (\S+)'),start=g(r'導入開始 ： (\d{4}年\d{2}月\d{2}日)'))
    out[r['id']]=rec
    json.dump(out,open(OUT,'w'),ensure_ascii=False,indent=0)
    print(r['id'],name,'->',rec.get('title'),rec.get('values') or rec.get('range'),flush=True)
print('DONE',SRC)
