import numpy as np
from kja import *
def spans(sym,dur):
    b=np.cumsum([0,*dur]); m={}
    for i,s in enumerate(sym):
        if s[1]<0 or s[0]==' ': continue
        a,e=b[i+1],b[i+2]; k=(s[1],s[2])
        m[k]=(min(a,m[k][0]) if k in m else a, e)
    return m
def target(phrases,sym,dur,f0,rng=1.0):
    """The pitch line that the accents ask for, in the voice's own height. f0: the voice's own guess (2 values a frame)."""
    voiced=f0>60; base=np.median(f0[voiced]); sp=spans(sym,dur); pts=[]  # (time in half frames, semitones)
    reg=2.0  # register: goes down after every accent, back up after a pause
    for pi,p in enumerate(phrases):
        n=len(p['moras']); acc=n+1 if p['flat'] else p['accent']
        H=reg+1.5; Lw=reg-3.0
        for mi in range(n):
            a,e=sp.get((pi,mi),(None,None))
            if a is None: continue
            k=mi+1
            if k==1 and acc!=1:
                # a long vowel or ん in second place starts high already
                heavy=n>1 and p['moras'][1] in 'ーン'
                y=Lw+ (2.6 if heavy else 1.0)
            elif k<=acc: y=H-0.25*(k-2)*(1 if k>2 else 0)
            else: y=Lw-0.6-0.3*(k-acc-1)
            pts.append((a+e,y)); 
        if not p['flat']: reg-=1.3
        else: reg-=0.35
        if p['pause']: reg=min(2.0,reg+1.6)
        reg=max(reg,-2.2)
        last=pi==len(phrases)-1
        if last and p['question'] and pts:
            t,y=pts[-1]; a,e=sp[(pi,n-1)]; pts.append((2*e,y+6))
    t=np.arange(len(f0)); y=np.interp(t,[q[0] for q in pts],[q[1] for q in pts])
    k=np.exp(-0.5*(np.arange(-6,7)/2.2)**2); k/=k.sum()
    y=np.convolve(np.pad(y,6,mode='edge'),k,'valid')
    return base*2**(rng*y/12),voiced
def say(phrases,style,mode='accent',mix=0.0,rng=1.0,speed=1.0):
    sym=symbols(phrases); w,dur,f0=run(sym,style,speed=speed)
    f=f0.ravel()
    if mode=='accent':
        tg,vo=target(phrases,sym,dur,f,rng)
        new=np.where(vo,tg*(np.clip(f,1,None)/np.maximum(tg,1))**mix,f)
        w,_,_=run(sym,style,(new-f)[None].astype(np.float32),speed)
    sp=spans(sym,dur); times=[[tuple(x*FR/24000 for x in sp.get((pi,mi),(0,0))) for mi in range(len(p['moras']))] for pi,p in enumerate(phrases)]
    return w,times
