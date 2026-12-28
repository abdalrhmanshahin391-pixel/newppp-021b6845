import sys,subprocess,base64,json,pathlib
import numpy as np,soundfile as sf
I=[3,2,10,16,1,8,15,36,39,57,71,91,25,19,23,29,48,62,65,82,79,96]; out={}
for v in sys.argv[1:]:
    for i in I:
        if not (pathlib.Path('out')/v/f'{i:03d}.wav').exists(): continue
        p=pathlib.Path('out')/v/f'{i:03d}.wav'
        x,r=sf.read(p,dtype='float32'); f=int(r*.02); l=np.array([np.sqrt(np.mean(x[k:k+f]**2)) for k in range(0,max(1,x.size-f),f)])
        on=np.flatnonzero(l>.02*l.max()); x=x[max(0,int(on[0])*f-int(.06*r)):(int(on[-1])+1)*f+int(.12*r)]; loud=np.sqrt(np.mean(l[l>.1*l.max()]**2)); x=x*min(.1/loud,.95/np.abs(x).max())
        sf.write('c.wav',x,r); subprocess.run(['ffmpeg','-v','error','-y','-i','c.wav','-ar','24000','-ac','1','-b:a','48k','c.mp3'],check=True)
        out.setdefault(v,{})[i]=base64.b64encode(open('c.mp3','rb').read()).decode()
b=base64.b64encode(json.dumps(out).encode()).decode()
for k in range(0,len(b),4000): print('PACK',b[k:k+4000])
