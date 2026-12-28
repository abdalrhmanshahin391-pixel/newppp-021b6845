import json,pathlib,time,numpy as np,onnx,soundfile as sf
from onnx import helper,TensorProto
m=onnx.load('en.onnx'); g=m.graph; src='/If_output_0'
i=[i for i,n in enumerate(g.node) if n.name=='/decoder/Unsqueeze'][0]
for n in g.node:
    if n.name in('/decoder/Unsqueeze','/decoder/generator/Unsqueeze'): n.input[0]='f0_used'
g.node.insert(i,helper.make_node('Add',[src,'delta'],['f0_used'],name='add_delta'))
g.input.append(helper.make_tensor_value_info('delta',TensorProto.FLOAT,None)); g.output.append(helper.make_tensor_value_info(src,TensorProto.FLOAT,None))
onnx.save(m,'ja_f0.onnx')
from control import *
S_=json.load(open(HERE/'samples.json'))
VO={'jf_alpha':ST['jf_alpha'],'jf_mix4':sum(ST[n] for n in ST.files if n[:2]=='jf')/4,'jm_mix':(2*ST['jm_kumo']+ST['jf_alpha'])/3,'jf_calm':(ST['jf_alpha']+ST['jf_nezumi']+ST['jf_tebukuro'])/3}
def P(k,a,pause=False,soft=None):
    import re
    m=re.findall('[ァ-ヶー][ァィゥェォャュョ]?',k); return dict(moras=m,accent=a,flat=a==0,pause=pause,question=False,words=[(k,k,a,'')],soft=[False]*len(m))
LEADS={'cut':[],'tsugi':[P('ツギワ',2,True)],'kotoba':[P('ツギノ',2),P('コトバワ',3,True)],'long':[P('ミナサン',2,True),P('ツギノ',2),P('コトバヲ',3),P('キイテクダサイ',1,True)]}
def fade(w,a,b,r=24000):
    x=np.asarray(w).ravel()[max(0,int(a*r)):int(b*r)].copy(); n=int(.008*r); x[:n]*=np.linspace(0,1,n); m=int(.05*r); x[-m:]*=np.linspace(1,0,m); return np.concatenate([np.zeros(int(.1*r)),x,np.zeros(int(.15*r))]).astype(np.float32)
for n,st in VO.items():
  for ln,lead in LEADS.items():
    d=pathlib.Path('out')/f'kw_{n}_{ln}'; d.mkdir(parents=True,exist_ok=True); T={}
    for i,o in enumerate(S_):
        if o['kind']!='word': continue
        w,t=say(lead+o['phrases'],st); t=t[len(lead):]; a,b=t[0][0][0],t[-1][-1][1]
        if lead:
            # begin at the quietest moment of the pause before the word
            x=np.abs(np.asarray(w).ravel()); lo=int(max(0,a-.12)*24000); hi=int((a+.02)*24000); k=240; e=[x[q:q+k].mean() for q in range(lo,hi-k,120)]; a=(lo+120*int(np.argmin(e)))/24000 if e else a
        else: a=a-.06
        b=b+.05; sf.write(d/f'{i:03d}.wav',fade(w,a,b),24000); T[i]=[[[float(x-a+.1),float(y-a+.1)] for x,y in p] for p in t]
    json.dump(T,open(d/'times.json','w')); print(n,ln,flush=True)
