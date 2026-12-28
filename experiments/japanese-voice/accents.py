"""Japanese text + the course's readings -> accent phrases: [{moras:[..kata..], accent:int, pause:bool, question:bool}]"""
import re, pyopenjtalk
from a1lib import longless, norm, kata
SMALL='ァィゥェォャュョヮ'
def moras(p):
    out=[]
    for c in p:
        if c in SMALL and out: out[-1]+=c
        else: out.append(c)
    return out
def frontend(text):
    phrases=[]; cur=None
    for w in pyopenjtalk.run_frontend(text):
        pron=re.sub(r'[^ァ-ヶー]','',w['pron'])
        if w['pos']=='記号' or not pron or w['mora_size']==0:
            if phrases and w['string'] in ('？','?'): phrases[-1]['question']=True
            if phrases and w['string'] not in ('・','　',' ') : phrases[-1]['pause']=True
            cur=None; continue
        m=moras(pron)
        if cur is None or w['chain_flag']!=1:
            cur=dict(moras=[],accent=w['acc'],pause=False,question=False,words=[]); phrases.append(cur)
        cur['moras']+=m; cur['words'].append((w['string'],w['pron'],w['acc'],w['pos']))
    for p in phrases:
        n=len(p['moras'])
        # an accent of 0 (flat) is written as the last mora + "flat"
        p['flat']=p['accent']==0 or p['accent']>n
    return phrases
def said(ph): return longless(norm(''.join(''.join(p['moras']) for p in ph)))
def same(a,b): return len(a)==len(b) and all(x==y or (x,y) in (('ワ','ハ'),('エ','ヘ')) for x,y in zip(a,b))
def want(pieces): return longless(norm(kata(''.join(r or w for w,r in pieces))))
def digits(s): return bool(re.search(r'\d',s))
def accents(text,pieces):
    """-> phrases, how: 'as is' | 'kana: ..' | 'WRONG'"""
    plain=text.replace('\u200b','')
    ps=[(w.replace('\u200b',''),r) for w,r in pieces]
    ph=frontend(plain); target=want(pieces)
    if same(said(ph),target): return ph,'as is'
    kan=[i for i,(w,r) in enumerate(ps) if r]
    import itertools
    for k in range(1,min(4,len(kan))+1):
        for combo in itertools.combinations(kan,k):
            t=''.join(r if i in combo else w for i,(w,r) in enumerate(ps))
            p2=frontend(t)
            if same(said(p2),target): return p2,'kana: '+' '.join(ps[i][0]+'='+ps[i][1] for i in combo)
    return ph,'WRONG want '+target+' got '+said(ph)
