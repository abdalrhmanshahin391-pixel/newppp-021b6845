import json,re,pathlib,numpy as np,onnxruntime as ort
HERE=pathlib.Path(__file__).parent
V=json.load(open(HERE.parent.parent/'public/voice-engine/en.json'))['vocab']
IPA=json.load(open(HERE/'kana_ipa.json')); IPA.update({'ヴ':'vɯ','ヲ':'o','ヱ':'e','ヰ':'i'})
ST=np.load(HERE/'ja_styles.npz')
so=ort.SessionOptions(); so.intra_op_num_threads=4
S=ort.InferenceSession('ja_f0.onnx',so,providers=['CPUExecutionProvider'])
FR=600
def ipa(moras,i):
    m=moras[i]; nx=moras[i+1] if i+1<len(moras) else None
    if m=='ー': return 'ː'
    if m=='ッ': return 'ʔ'
    if m=='ン':
        t=IPA.get(nx,'') if nx else ''
        if t[:1] and t[0] in 'mpb': return 'm'
        if t[:1] and t[0] in 'kɡ': return 'ŋ'
        if t[:1] and t[0] in 'ɲʨʥ': return 'ɲ'
        if t[:1] and t[0] in 'ntdɾz': return 'n'
        return 'ɴ'
    return IPA.get(m) or ''.join(IPA.get(c,'') for c in m)
def symbols(phrases):
    """-> list of (symbol, phrase index or -1, mora index)"""
    out=[]
    for pi,p in enumerate(phrases):
        k=0
        wl=[len(re.findall('[ァ-ヶー][ァィゥェォャュョヮ]?',re.sub(r'[^ァ-ヶー]','',w[1]))) for w in p['words']]
        ends=set(np.cumsum(wl)[:-1].tolist())
        for mi in range(len(p['moras'])):
            if mi in ends and p['moras'][mi] not in 'ー': out.append((' ',pi,mi))
            for s in ipa(p['moras'],mi): out.append((s,pi,mi))
        last=pi==len(phrases)-1
        if last: out.append(('?' if p['question'] else '.',-1,-1))
        elif p['pause']: out+= [(',',-1,-1),(' ',-1,-1)]
        else: out.append((' ',-1,-1))
    return [o for o in out if o[0] in V]
def run(sym,style,delta=None,speed=1.0):
    ids=np.array([[0,*[V[s[0]] for s in sym],0]],np.int64)
    d=np.zeros((1,1),np.float32) if delta is None else delta
    w,dur,f0=S.run(None,{'input_ids':ids,'style':style[len(sym)-1][None],'speed':np.array([speed],np.float32),'delta':d})
    return w,dur,f0
