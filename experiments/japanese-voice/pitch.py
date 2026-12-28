"""Pitch accent check on the sound itself. moras: list of phrases, each with start/end times per mora."""
import numpy as np, parselmouth
def track(w,rate,lo=60,hi=500):
    p=parselmouth.Sound(np.asarray(w,np.float64),rate).to_pitch_ac(time_step=0.005,pitch_floor=lo,pitch_ceiling=hi)
    return p.xs(),p.selected_array['frequency']
def mora_levels(xs,f,times):
    out=[]
    for a,b in times:
        m=(xs>=a+(b-a)*0.35)&(xs<b)&(f>0)
        out.append(12*np.log2(np.median(f[m])/100) if m.sum()>=2 else np.nan)
    return out
def judge(phr,levels):
    """phr: {'moras','accent','flat'}; levels: semitones per mora (nan=unvoiced). -> True/False/None(cannot tell)"""
    n=len(phr['moras']); L=np.array(levels,float)
    if n<2: return None
    # fill unvoiced moras from the next voiced one before the fall, else the one before
    ok=~np.isnan(L)
    if ok.sum()<2: return None
    if phr['flat'] or phr['accent']>=n:
        v=L[ok]; 
        if len(v)<2: return None
        # flat: after the first two moras it must not fall away; compare the last with the highest
        peak=np.nanmax(L[:max(2,n-1)]); return bool(peak-v[-1]<3.6 and not (n>2 and L[ok][0]-np.nanmin(L[1:])>3.0))
    k=phr['accent']
    a=[L[i] for i in (k-1,k-2) if i>=0 and not np.isnan(L[i])][:1]
    b=[L[i] for i in range(k,min(n,k+3)) if not np.isnan(L[i])]
    if not a or not b: return None
    fall=a[0]-min(b[:2])
    # the fall is there, and none as large comes earlier
    early=0
    pre=[L[i] for i in range(0,k) if not np.isnan(L[i])]
    if len(pre)>=2: early=max(0,max(pre[:-1])-pre[-1])
    return bool(fall>=1.5 and early<fall)
