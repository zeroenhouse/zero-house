# プレビュー用コピー（preview/、.gitignore対象）を作る。サーバーなしで開けるよう、ディレクトリへのリンクを index.html 付きに書き換える。
# 使い方: npm run build のあと python3 scripts/make-preview.py
import os,re,shutil,sys
root='preview'; shutil.rmtree(root,ignore_errors=True); shutil.copytree('dist',root)
for d,_,fs in os.walk(root):
    for f in fs:
        if f.endswith('.html'):
            p=os.path.join(d,f); s=open(p).read()
            s=re.sub(r'href="((?:\.\./|\./)*(?:[^":#?]*/)?)"',lambda m: 'href="%sindex.html"'%m.group(1) if not m.group(1).startswith(('http','//')) else m.group(0),s)
            s=re.sub(r'href="((?:\.\./)*[^":#?]*/)([#?][^"]*)"',r'href="\1index.html\2"',s)
            open(p,'w').write(s)
R=[('assets/compare.js',"new URL('slot/machines/', base)","new URL('slot/machines/index.html', base)"),
   ('assets/compare.js',"new URL(m.url.replace(/^\\//, ''), base)","new URL(m.url.replace(/^\\//, '') + 'index.html', base)"),
   ('assets/search.js',"new URL(h.d.u.replace(/^\\//, ''), base)","new URL(h.d.u.replace(/^\\//, '') + 'index.html', base)"),
   ('assets/site.js',"'../compare/?ids='","'../compare/index.html?ids='")]
for f,a,b in R:
    p=os.path.join(root,f); s=open(p).read(); assert a in s,(f,a); open(p,'w').write(s.replace(a,b))
os.remove(os.path.join(root,'_headers'))
