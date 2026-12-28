import re
H=str.maketrans({chr(c):chr(c+0x60) for c in range(0x3041,0x3097)})
def kata(s): return s.translate(H)
def reading(t): return kata(''.join(r or w for w,r in t['pieces']))
def norm(k):
    k=re.sub(r'[^ァ-ヶー]','',k)
    k=k.replace('ヲ','オ').replace('ヅ','ズ').replace('ヂ','ジ').replace('ヶ','カ')
    return k
def longless(k):
    # vowels: turn ー and doubled vowels into the vowel
    V={}
    for row,v in ((u'アカサタナハマヤラワガザダバパャァヮ','ア'),(u'イキシチニヒミリギジビピィ','イ'),(u'ウクスツヌフムユルグズブプュゥヴ','ウ'),(u'エケセテネヘメレゲゼデベペェ','エ'),(u'オコソトノホモヨロヲゴゾドボポョォ','オ')):
        for c in row: V[c]=v
    out=''
    for c in k:
        if c=='ー' and out:
            c=V.get(out[-1],'ー')
        out+=c
    out=re.sub(r'(?<=[オコソトノホモヨロゴゾドボポョォ])ウ','オ',out)
    out=re.sub(r'(?<=[エケセテネヘメレゲゼデベペェ])イ','エ',out)
    return out
