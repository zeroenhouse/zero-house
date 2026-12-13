# ちょんぼりすたの検索で見つからなかった機種の対応ページ（導入日・メーカー名を目視で確認済み）
import json,re,sys
sys.argv=['x','none']
src=open('./scripts/crosscheck/crawl.py').read()
ns={}; exec(src.split('out={}')[0],ns)
M={'s0003':'https://chonborista.com/slot/universal-slot/200140/','s0041':'https://chonborista.com/slot/kitadenshi/263127/','s0007':'https://chonborista.com/slot/enta-slot/234002/','s0008':'https://chonborista.com/slot/sankyo-slot/222563/',
's0010':'https://chonborista.com/slot/sankyo-slot/208363/','s0011':'https://chonborista.com/slot/sansei-slot/270768/',
's0013':'https://chonborista.com/slot/bisty-slot/202486/','s0015':'https://chonborista.com/slot/sankyo-slot/252081/',
's0016':'https://chonborista.com/slot/daito-slot/175043/','s0033':'https://chonborista.com/slot/daito-slot/256112/',
's0035':'https://chonborista.com/slot/orinpia-slot/256147/','s0038':'https://chonborista.com/slot/bisty-slot/267113/',
's0039':'https://chonborista.com/slot/daito-slot/268864/','s0045':'https://chonborista.com/slot/kitadenshi/103087/',
's0053':'https://chonborista.com/slot/daito-slot/229898/','s0056':'https://chonborista.com/slot/amute/198299/',
's0057':'https://chonborista.com/slot/oizumi-slot/226056/','s0059':'https://chonborista.com/slot/universal-slot/228995/',
's0075':'https://chonborista.com/slot/sankyo-slot/182657/','s0090':'https://chonborista.com/slot/orinpia-slot/234136/'}
out={}
for k,u in M.items():
    p=ns['get'](u); v,raw=ns['parse_table'](p)
    h1=re.search(r'<h1[^>]*>(.*?)</h1>',p,re.S); t=ns['text'](re.sub(r'(?s)<(script|style).*?</\1>','',p)); t=re.sub(r'\s+',' ',t)
    intro=re.search(r'導入(?:開始)?日\s*[:：]?\s*(\S{0,20})',t)
    out[k]=dict(url=u,title=ns['text'](h1.group(1)).strip() if h1 else '',values=v,intro=intro.group(1) if intro else None,maker=(re.search(r'メーカー\s*[:：]?\s*(\S{0,20})',t) or [None,None])[1])
    print(k,out[k]['title'][:40],'|',out[k]['intro'],out[k]['maker'],'|',v,flush=True)
json.dump(out,open('./work/crosscheck/chon_alt_vals.json','w'),ensure_ascii=False,indent=0)
