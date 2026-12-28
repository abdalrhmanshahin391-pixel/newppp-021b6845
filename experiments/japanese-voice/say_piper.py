import json,pathlib,time,numpy as np,soundfile as sf,onnxruntime as ort
from huggingface_hub import hf_hub_download
from piper_plus.phonemize.japanese import _apply_n_phoneme_rules
from piper_plus.phonemize.token_mapper import map_sequence
C={}
for row,c in (('カキクケコ','k'),('ガギグゲゴ','g'),('サ スセソ','s'),('ザ ズゼゾ','z'),('タ  テト','t'),('ダ  デド','d'),('ナニヌネノ','n'),('ハヒフヘホ','h'),('バビブベボ','b'),('パピプペポ','p'),('マミムメモ','m'),('ラリルレロ','r'),('ヤ ユ ヨ','y'),('アイウエオ',''),('ワ    ','w')):
    for k,v in zip(row,'aiueo'):
        if k!=' ': C[k]=[c,v] if c else [v]
C.update({'シ':['sh','i'],'ジ':['j','i'],'チ':['ch','i'],'ツ':['ts','u'],'フ':['f','u'],'ヲ':['o'],'ヅ':['z','u'],'ヂ':['j','i'],'ン':['N'],'ッ':['cl'],'ヴ':['v','u']})
Y={'キ':'ky','ギ':'gy','ニ':'ny','ヒ':'hy','ビ':'by','ピ':'py','ミ':'my','リ':'ry','シ':'sh','ジ':'j','チ':'ch'}
for k,c in Y.items():
    for s,v in zip('ャュョェ','auoe'): C[k+s]=[c,v]
for s,v in zip('ァィェォ','aieo'): C['フ'+s]=['f',v]; C['ヴ'+s]=['v',v]; C['ツ'+s]=['ts',v]
C.update({'ウィ':['w','i'],'ウェ':['w','e'],'ウォ':['w','o'],'ティ':['t','i'],'ディ':['d','i'],'トゥ':['t','u'],'ドゥ':['d','u'],'デュ':['dy','u'],'フュ':['f','u']})
def tokens(ph):
    out=['^']; where=[None]; q=False
    for pi,p in enumerate(ph):
        n=len(p['moras']); acc=0 if p['flat'] else p['accent']; prev='a'
        for mi,m in enumerate(p['moras']):
            un=[prev] if m=='ー' else list(C[m])
            if un[-1] in 'aiueo': prev=un[-1]
            if p['soft'][mi] and un[-1] in 'iu': un[-1]=un[-1].upper()
            out+=un; where+=[(pi,mi)]*len(un)
            if mi+1==acc and mi+1<n: out.append(']'); where.append(None)
            if mi==0 and n>1 and acc!=1: out.append('['); where.append(None)
        if pi<len(ph)-1: out.append('_' if p['pause'] else '#'); where.append(None)
    out.append('?' if ph[-1]['question'] else '$'); where.append(None)
    return map_sequence(_apply_n_phoneme_rules(out)),where
S=json.load(open(pathlib.Path(__file__).parent/'samples.json'))
for name,repo,file,conf in (('css10','ayousanz/piper-plus-css10-ja-6lang','css10-ja-6lang-fp16.onnx','config.json'),('tsukuyomi','ayousanz/piper-plus-tsukuyomi-chan','releases/zs-v1/tsukuyomi.onnx','releases/zs-v1/config.json')):
    M=json.load(open(hf_hub_download(repo,conf)))['phoneme_id_map']; s=ort.InferenceSession(hf_hub_download(repo,file)); I={i.name for i in s.get_inputs()}
    for ls in (1.0,1.2):
        d=pathlib.Path('out')/f'piper_{name}_{ls}'; d.mkdir(parents=True,exist_ok=True); T={}; t0=time.time(); sec=0
        for i,o in enumerate(S):
            tk,wh=tokens(o['phrases']); ids=[]; wi=[]
            for t,w in zip(tk,wh):
                for k in M[t]: ids.append(k); wi.append(w)
                if t not in('$','?'): ids.append(0); wi.append(w)
            x=np.array([ids],np.int64); f={'input':x,'input_lengths':np.array([x.shape[1]],np.int64),'scales':np.array([0.4,ls,0.5],np.float32),'lid':np.array([0],np.int64),'prosody_features':np.zeros((1,x.shape[1],3),np.int64),'speaker_embedding':np.zeros((1,256),np.float32),'speaker_embedding_mask':np.zeros((1,1),np.int64)}
            w,du=s.run(None,{k:v for k,v in f.items() if k in I}); w=w.ravel(); du=du.ravel(); b=np.cumsum([0,*du])*256/22050
            sf.write(d/f'{i:03d}.wav',w,22050); sec+=len(w)/22050
            sp={}
            for k,q in enumerate(wi):
                if q: sp[q]=(sp.get(q,(b[k],0))[0],b[k+1])
            T[i]=[[[float(z) for z in sp[(pi,mi)]] for mi in range(len(p['moras']))] for pi,p in enumerate(o['phrases'])]
        json.dump(T,open(d/'times.json','w')); print(name,ls,f'{sec:.0f}s of sound in {time.time()-t0:.0f}s',flush=True)
