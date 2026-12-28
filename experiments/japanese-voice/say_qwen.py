import json,pathlib,time,torch,numpy as np,soundfile as sf
from qwen_tts import Qwen3TTSModel
torch.set_num_threads(4)
M=Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice',device_map='cpu',dtype=torch.float32); print(M.get_supported_speakers())
S=json.load(open(pathlib.Path(__file__).parent/'samples.json')); d=pathlib.Path('out/qwen_ono'); d.mkdir(parents=True,exist_ok=True); t0=time.time(); sec=0
order=sorted(range(len(S)),key=lambda i:len(S[i]['text']))
for g in range(0,len(order),8):
    ix=order[g:g+8]; tx=[S[i]['text'].replace(' ','') for i in ix]; tx=[t if t[-1] in '。？！' else t+'。' for t in tx]; torch.manual_seed(g)
    w,r=M.generate_custom_voice(text=tx,language=['Japanese']*len(tx),speaker=['Ono_Anna']*len(tx),non_streaming_mode=True,max_new_tokens=max(map(len,tx))*4+60)
    for i,x in zip(ix,w): sf.write(d/f'{i:03d}.wav',np.asarray(x),r); sec+=len(x)/r
    print(g,f'{sec:.0f}s of sound in {time.time()-t0:.0f}s',flush=True)
