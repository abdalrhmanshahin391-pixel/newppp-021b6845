import re,pyopenjtalk
H=str.maketrans({chr(c):chr(c+0x60) for c in range(0x3041,0x3097)})
V={}
for row,v in (('アカサタナハマヤラワガザダバパャァヮ','ア'),('イキシチニヒミリギジビピィ','イ'),('ウクスツヌフムユルグズブプュゥヴ','ウ'),('エケセテネヘメレゲゼデベペェ','エ'),('オコソトノホモヨロヲゴゾドボポョォ','オ')):
    for c in row: V[c]=v
def fold(k):
    k=re.sub(r'[^ァ-ヶー]','',k.translate(H)).replace('ヲ','オ').replace('ヅ','ズ').replace('ヂ','ジ').replace('ヶ','カ'); out=''
    for c in k: out+=V.get(out[-1],'ー') if c=='ー' and out else c
    out=re.sub(r'(?<=[オコソトノホモヨロゴゾドボポョォ])ウ','オ',out); return re.sub(r'(?<=[エケセテネヘメレゲゼデベペェ])イ','エ',out)
def kana_of(text): return fold(''.join(w['pron'] for w in pyopenjtalk.run_frontend(text))) if text.strip() else ''
def slips(a,b):
    row=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        last,row[0]=row[0],i
        for j,y in enumerate(b,1): last,row[j]=row[j],min(row[j]+1,row[j-1]+1,last+(x!=y and (x,y) not in(('ハ','ワ'),('ヘ','エ'))))
    return row[-1]
