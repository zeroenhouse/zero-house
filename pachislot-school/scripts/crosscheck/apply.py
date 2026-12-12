import csv,json,re
P='./data/masters/'
X='./work/crosscheck/'
rep={x['id']:x for x in json.load(open(X+'merge_report.json'))}
rows=list(csv.DictReader(open(P+'slot_payout.csv')))
import datetime,os
TODAY=os.environ.get('CHECK_DATE') or datetime.date.today().isoformat()
# 既存の照合日は、判定・照合資料が変わらない限り引き継ぐ
OLDSRC={(o['machine_id'],o['url']):o['checked_date'] for o in csv.DictReader(open(P+'slot_payout_sources.csv'))} if os.path.exists(P+'slot_payout_sources.csv') else {}
COLS=['id','name','maker','category','game_type','model_no','kentei_no','release_date','s1','s2','s3','s4','s5','s6','source_url','verify_note','confidence','checked_date','public_note']
SC=['machine_id','source','url','kind','checked_date']
out=[];src=[]
def date(s):
    m=re.match(r'(\d{4})年(\d{2})月(\d{2})日',s or '');return f'{m[1]}-{m[2]}-{m[3]}' if m else ''
for r in rows:
    x=rep[r['id']];n=dict(r)
    if x['pw_maker']: n['maker']=x['pw_maker']
    t=x['pw_type'] or ''
    if t: n['category']='スマスロ' if 'スマスロ' in t else 'メダル機'
    for g in ['ノーマル','AT','ART','RT']:
        if g in t.split('、'): n['game_type']=g;break
    n['model_no']=x['pw_model'] or r['model_no']
    n['kentei_no']=x['pw_kentei'] or ''
    n['release_date']=date(x['pw_start'])
    for s in range(1,7):
        v=x['vals'].get(str(s))
        old=r['s%d'%s]
        if isinstance(v,(int,float)): n['s%d'%s]=f'{v:.1f}'
        elif v=='x' or (v is None and old=='非搭載' and x['full']): n['s%d'%s]='非搭載'
        else: n['s%d'%s]='未確認'
    full=x['full'];rng=[a for a,_ in x['ranges']]
    if x['level']=='B':
        parts=[]
        if len(full)>=2: parts.append('全設定を'+'・'.join(full)+'の2資料で照合')
        else: parts.append('全設定を'+full[0]+'で確認')
        if rng: parts.append('最低・最高値を'+'・'.join(rng)+'で照合')
        n['verify_note']='、'.join(parts)+'（メーカー公式未照合）'
    else:
        why='資料間で値が一致しない' if x['notes'] else '照合できる資料が不足している'
        n['verify_note']=f'{why}ため確認作業中'
    n['confidence']=x['level']
    n['source_url']=x['srcs'][0][1] if x['srcs'] else ''
    same=(n['confidence']==r['confidence'] and n['verify_note']==r['verify_note'] and n['source_url']==r['source_url'] and r['checked_date'])
    n['checked_date']=(r['checked_date'] if same else TODAY) if x['srcs'] else ''
    out.append(n)
    for a,b in x['srcs']:
        kind='全設定の機械割' if a in ('ちょんぼりすた','パチ7') else '機械割の範囲（最低・最高）・機種情報'
        src.append(dict(machine_id=r['id'],source=a,url=b,kind=kind,checked_date=OLDSRC.get((r['id'],b),TODAY)))
def w(path,cols,data):
    with open(path,'w',newline='') as f:
        wr=csv.DictWriter(f,fieldnames=cols,lineterminator='\n');wr.writeheader();wr.writerows(data)
w(P+'slot_payout.csv',COLS,out);w(P+'slot_payout_sources.csv',SC,src)
print(sum(1 for o in out if o['confidence']=='B'),len(src))
