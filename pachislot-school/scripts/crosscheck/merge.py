import csv,json,re,os,unicodedata,sys
X='./work/crosscheck/'
P='./'
rows=list(csv.DictReader(open(P+'data/masters/slot_payout.csv')))
L=lambda f: json.load(open(X+f)) if os.path.exists(X+f) else {}
chon,pt,pw,p7=L('chon.json'),L('pt.json'),L('pw.json'),L('p7.json')
def norm(s):
    s=unicodedata.normalize('NFKC',s or '').lower()
    s=re.sub(r'\s+',' ',s).strip()
    prev=None
    while prev!=s:
        prev=s; s=re.sub(r'^(スマスロ|パチスロ|スロット|lパチスロ|l|s)(?=\s|[^a-z0-9])\s*','',s)
    for a,b in [('ⅰ','i'),('ⅱ','ii'),('ⅲ','iii'),('ⅳ','iv'),('ⅴ','v'),('ⅵ','vi'),('ⅶ','vii'),('ⅷ','viii')]: s=s.replace(a,b)
    return re.sub(r'[\s・:：!！?？~〜\-－_()（）「」『』.,、。☆★♪＆&\'"]','',s)
def strict(title,name):
    t=norm(title); n=norm(name)
    # title may carry trailing descriptors (chonborista: "スロット 天井 スペック..."); require name at start and next char not a continuation
    if not t.startswith(n): return False
    nxt=t[len(n):len(n)+1]
    return not re.match(r'[ivx0-9a-zぁ-んァ-ヶ一-龥ー]',nxt) or t[len(n):].startswith(('スロット','パチスロ','天井','スペック','設定','解析','新台','機械割'))
def rng(s):
    m=re.findall(r'([0-9.]+)\s*%',s or '');return (float(m[0]),float(m[1])) if len(m)==2 else None
OK_CHON={'s0003','s0041','s0007','s0008','s0010','s0011','s0013','s0015','s0016','s0033','s0035','s0038','s0039','s0045','s0053','s0056','s0057','s0059','s0075','s0090','s0001','s0014','s0019','s0021','s0027','s0029','s0030','s0032','s0034','s0042','s0067','s0069'}
OK_PT={'s0003','s0001','s0008','s0011','s0015','s0016','s0021','s0029','s0033','s0035','s0041','s0042','s0056','s0057','s0059','s0069','s0090'}
report=[];stats={'B':0,'C':0}
for r in rows:
    i=r['id'];name=r['name']
    full=[];ranges=[];notes=[]
    c=chon.get(i,{})
    if c.get('values') and (i in OK_CHON or strict(c.get('title',''),name)): full.append(('ちょんぼりすた',c['url'],{int(k):v for k,v in c['values'].items()}))
    q=p7.get(i,{})
    if q.get('values'): full.append(('パチ7',q['url'],{int(k):v for k,v in q['values'].items()}))
    w=pw.get(i,{})
    if w.get('range'): ranges.append(('P-WORLD',w['url'],rng(w['range'])))
    d=pt.get(i,{})
    if d.get('range') and (i in OK_PT or strict(d.get('h1') or d.get('title',''),name)): ranges.append(('DMMぱちタウン',d['url'],rng(d['range'])))
    vals={}
    conflict=False
    for s in range(1,7):
        vs=[(src,f[s]) for src,u,f in full if s in f and f[s] is not None]
        nums=set(v for _,v in vs)
        if len(nums)>1: conflict=True;notes.append(f'設定{s}不一致{vs}')
        vals[s]=vs[0][1] if vs else None
    present=[s for s in range(1,7) if isinstance(vals[s],float)]
    support={s:0 for s in present}
    for s in present:
        support[s]=sum(1 for _,_,f in full if f.get(s)==vals[s])
    if present:
        lo,hi=min(vals[s] for s in present),max(vals[s] for s in present)
        for src,u,rg in ranges:
            if not rg: continue
            if abs(rg[0]-lo)<0.051 and abs(rg[1]-hi)<0.051:
                for s in present:
                    if vals[s] in (lo,hi): support[s]+=1
            else: conflict=True;notes.append(f'{src}範囲{rg}≠{lo}-{hi}')
    ok = bool(full) and not conflict and present and all(support[s]>=2 for s in present)
    lvl='B' if ok else 'C'
    stats[lvl]+=1
    old=[r['s%d'%s] for s in range(1,7)]
    report.append(dict(id=i,name=name,level=lvl,vals=vals,support=support,full=[f[0] for f in full],ranges=[(a,c) for a,b,c in ranges],old=old,notes=notes,pw_maker=w.get('maker'),pw_model=w.get('model'),pw_kentei=w.get('kentei'),pw_start=w.get('start'),pw_type=w.get('type'),pt_maker=d.get('maker'),pt_model=d.get('model'),srcs=[(a,b) for a,b,_ in full]+[(a,b) for a,b,_ in ranges]))
json.dump(report,open(X+'merge_report.json','w'),ensure_ascii=False,indent=1)
print(stats)
