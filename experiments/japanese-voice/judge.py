"""What two listening programs hear, and whether the pitch does what the accent asks. ears: one = Whisper large v3 turbo, two = NVIDIA parakeet (ja)."""
import sys,json,pathlib,subprocess,collections,base64,time
import numpy as np,soundfile as sf
from hear import kana_of,slips
from pitch import *
S=json.load(open(pathlib.Path(__file__).parent/'samples.json')); out=pathlib.Path('out'); ears=sys.argv[1]
import fnmatch
voices=sorted(d.name for d in out.iterdir() if d.is_dir() and any(fnmatch.fnmatch(d.name,a) for a in sys.argv[2:] or ['*']))
def conv(p):
    q=str(p).replace('.wav','.ear.wav'); subprocess.run(['ffmpeg','-v','error','-y','-i',str(p),'-af','adelay=500:all=1,apad=pad_dur=0.5','-ar','16000','-ac','1',q],check=True); return q
if ears=='one':
    from faster_whisper import WhisperModel
    W=WhisperModel('large-v3-turbo',device='cpu',compute_type='int8',cpu_threads=4)
    def listen(files): return [''.join(s.text for s in W.transcribe(f,language='ja',beam_size=3,vad_filter=False,condition_on_previous_text=False)[0]) for f in files]
else:
    import nemo.collections.asr as na,logging; logging.disable(logging.WARNING)
    M=na.models.ASRModel.from_pretrained('nvidia/parakeet-tdt_ctc-0.6b-ja')
    def listen(files):
        r=M.transcribe(files,batch_size=8,verbose=False); r=r[0] if isinstance(r,tuple) else r; return [getattr(x,'text',x) for x in r]
for v in voices:
    t0=time.time(); idx=[i for i in range(len(S)) if (out/v/f'{i:03d}.wav').exists()]
    heard=listen([conv(out/v/f'{i:03d}.wav') for i in idx]); C=collections.Counter(); bad=[]
    for i,h in zip(idx,heard):
        o=S[i]; k='w' if o['kind']=='word' else 's'; want=o['want']; got=kana_of(h); e=slips(want,got)
        C[k+'n']+=1; C[k+'len']+=len(want); C[k+'slip']+=min(e,len(want)); C[k+'ok']+=e==0
        if e: bad.append(f"{o['text']} → {h.strip()} ({e})")
    line=f"== {ears} {v}: words right {C['wok']}/{C['wn']} letters wrong {100*C['wslip']/max(1,C['wlen']):.1f}% | sentences right {C['sok']}/{C['sn']} letters wrong {100*C['sslip']/max(1,C['slen']):.1f}%"
    if ears=='two' and (out/v/'times.json').exists():
        T=json.load(open(out/v/'times.json')); P=collections.Counter(); off=[]
        for i in idx:
            w,r=sf.read(out/v/f'{i:03d}.wav'); xs,f=track(w,r,50 if 'jm' in v or v in('nemo_10000','nemo_10001','nemo_10002') else 90,500)
            for p,tt in zip(S[i]['phrases'],T[str(i)]):
                L=mora_levels(xs,f,tt); j=judge(p,L); P[(S[i]['kind']=='word',j)]+=1
                if j is False: off.append(''.join(p['moras'])+(':0' if p['flat'] else f":{p['accent']}")+' '+' '.join('.' if x!=x else f'{x:.0f}' for x in L))
        line+=f" | accent right: words {P[(True,True)]}/{P[(True,True)]+P[(True,False)]}, phrases {P[(False,True)]}/{P[(False,True)]+P[(False,False)]}"
        bad+=['ACC '+x for x in off[:12]]
    print(line,f'{time.time()-t0:.0f}s'); [print('    ',b) for b in bad]; sys.stdout.flush()
