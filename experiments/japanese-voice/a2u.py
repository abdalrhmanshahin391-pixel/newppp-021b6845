import json,collections
from accents import *
import userdict; userdict.load()
T=json.load(open('ja.json')); C=collections.Counter(); out=[]
for t in T:
    ph,how=accents(t['text'],t['pieces']); C[how.split(' ')[0]]+=1
    out.append(dict(key=t['key'],text=t['text'],kind=t['kind'],level=t['level'],how=how,phrases=ph))
json.dump(out,open('acc2.json','w'),ensure_ascii=False)
print(C, sum(len(p['moras']) for o in out for p in o['phrases'])/7/3600,'h')
for o in out:
    if o['how'].startswith('WRONG'): print(o['kind'],o['level'],o['text'],o['how'])
