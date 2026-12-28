import json,pathlib,requests,io,soundfile as sf,time
U='http://127.0.0.1:50121'; here=pathlib.Path(__file__).parent
V={k:v for k,v in zip('アイウエオ',['アカサタナハマヤラワガザダバパァャヮ','イキシチニヒミリギジビピィ','ウクスツヌフムユルグズブプヴュゥ','エケセテネヘメレゲゼデベペェ','オコソトノホモヨロヲゴゾドボポョォ'])}
vow=lambda m:next((k for k,r in V.items() if m[-1] in r),m)
def plain(ms):
    out=[]
    for m in ms: out.append(vow(out[-1]) if m=='ー' and out else m)
    return [m.replace('ヲ','オ').replace('ヅ','ズ').replace('ヂ','ジ') for m in out]
def kana(ph):
    s=''
    for i,p in enumerate(ph):
        ms=plain(p['moras']); a=len(ms) if p['flat'] else p['accent']
        for k,m in enumerate(ms): s+=('_' if p['soft'][k] and m[-1] not in 'ンッ' else '')+m+("'" if k+1==a else '')
        if p['question'] and i==len(ph)-1: s+='？'
        if i<len(ph)-1: s+='、' if p['pause'] else '/'
    return s
S=json.load(open(here/'samples.json'))
styles=[s for c in requests.get(U+'/speakers').json() for s in [(c['name'],c['styles'][0]['id'])]]
for name,sid in [(n,i) for n,i in styles if i in (10001,)]:
    d=pathlib.Path('out')/f'nemo_{sid}_slow'; d.mkdir(parents=True,exist_ok=True); T={}; t0=time.time(); sec=0
    for i,o in enumerate(S):
        r=requests.post(U+'/accent_phrases',params={'text':kana(o['phrases']),'speaker':sid,'is_kana':'true'})
        if r.status_code!=200: print('ERR',kana(o['phrases']),r.text[:200]); continue
        ap=r.json(); q=dict(accent_phrases=ap,speedScale=0.76,pitchScale=0,intonationScale=1.0,volumeScale=1,prePhonemeLength=0.1,postPhonemeLength=0.1,outputSamplingRate=24000,outputStereo=False)
        w=requests.post(U+'/synthesis',params={'speaker':sid},json=q).content; (d/f'{i:03d}.wav').write_bytes(w)
        at=0.1/0.76; tt=[]
        for a in ap:
            row=[]
            for m in a['moras']:
                l=((m['consonant_length'] or 0)+m['vowel_length'])/0.76; row.append([at,at+l]); at+=l
            tt.append(row)
            if a['pause_mora']: at+=a['pause_mora']['vowel_length']/0.76
        T[i]=tt; x,sr=sf.read(io.BytesIO(w)); sec+=len(x)/sr
    json.dump(T,open(d/'times.json','w')); print(name,sid,f'{sec:.0f}s of sound in {time.time()-t0:.0f}s',flush=True)
