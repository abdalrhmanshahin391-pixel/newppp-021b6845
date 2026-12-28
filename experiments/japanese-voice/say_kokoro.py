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
S_=json.load(open(HERE/'samples.json')); A=ST['jf_alpha']
VO={n:ST[n] for n in ST.files}; VO['jf_mix']=(ST['jf_alpha']+ST['jf_nezumi'])/2; VO['jf_mix4']=sum(ST[n] for n in ST.files if n[:2]=='jf')/4; VO['jm_mix']=(2*ST['jm_kumo']+ST['jf_alpha'])/3
for n,st in VO.items():
  for mode in ('plain','accent') if n in('jf_alpha','jm_kumo') else ('accent',):
    d=pathlib.Path('out')/f"kokoro_{n}{'_plain' if mode=='plain' else ''}"; d.mkdir(parents=True,exist_ok=True); T={}; t0=time.time(); sec=0
    for i,o in enumerate(S_):
        w,t=say(o['phrases'],st,mode); sf.write(d/f'{i:03d}.wav',np.asarray(w).ravel(),24000); T[i]=t; sec+=w.size/24000
    json.dump(T,open(d/'times.json','w')); print(n,mode,f'{sec:.0f}s of sound in {time.time()-t0:.0f}s',flush=True)
