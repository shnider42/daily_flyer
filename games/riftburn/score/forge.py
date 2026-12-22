import numpy as np, ctypes as c, scipy.signal as s, scipy.ndimage as nd
from functools import lru_cache
import os,sys,time,subprocess,math
from numpy import pi,sin,exp
sr=44100
f32=np.float32
rng=np.random.default_rng(705)
def seed(i):global rng;rng=np.random.default_rng(i)
def hz(k): return 440*2**((k-69)/12)
def R(a=0,b=1):return rng.uniform(a,b)
def N(t):return int(round(t*sr))
def T(t): return np.arange(N(t),dtype=f32)/sr
def noise(t):return rng.standard_normal(len(t),dtype=f32)
def ramp(x):return np.clip(x,0.,1.)
def filt(a,f,high=False,n=2):return s.sosfilt(s.butter(n,f,fs=sr,btype='high' if high else 'low',output='sos').astype(f32),a,axis=0)
def hp(a,f,n=2):return filt(a,f,True,n)
def bp(a,l,h,n=2):return filt(hp(a,l,n),h,n=n)
def eq(a,f,q,gain):
    w=2*pi*f/sr;A=10**(gain/40);al=np.sin(w)/(2*q);b=-2*np.cos(w)
    return s.lfilter(np.asarray([1+al*A,b,1-al*A],dtype=f32),np.asarray([1+al/A,b,1-al/A],dtype=f32),a,axis=0)
def rms(a):return np.mean(a*a,dtype=np.float64)**.5
def norm(a,d=None,vol=1):
    return a*(vol/(rms(a[:N(d)] if d else a)+1e-8))
def smooth(a,ms=18):
    return np.sqrt(np.maximum(0,nd.uniform_filter1d(a*a,int(sr*ms*.001),mode='nearest',axis=0)))
def level(a,q):return np.percentile(smooth(a,38)[::350],q)
def tame(a,thr,ratio=.36):return a*np.minimum(1., (thr/(smooth(a,24)+1e-6))**ratio)
def stereo(a,pan):return a[:,None]*np.sqrt([1-pan,1+pan],dtype=f32)
def fade(t,d,a=.001,r=.02):return ramp(t/a)*ramp((d-t)/r)
lib=c.CDLL('./strings.so')
lib.pluck.argtypes=[c.c_void_p,c.c_int,c.c_double,c.c_double,c.c_int,c.c_int,c.c_double,c.c_double]
def string(f,d,mode,bend=0,slide=0):
    a=np.zeros(N(d),dtype=f32)
    lib.pluck(a.ctypes.data,len(a),sr,float(f),int(rng.integers(1,500000)),mode,bend,slide)
    return a
# high-gain preamp simulation and closed cabinet EQ
def amp(clean,lead=False):
    pre=bp(clean,145 if lead else 104,5800)
    pre=eq(pre,650,.7,3)
    pre=eq(pre,1700,.75,3)
    x=np.tanh(pre*5.33+.075)
    x=hp(x,115 if lead else 86)
    x=np.tanh(x*2.85-.12)
    x=hp(x,80,1)
    x=np.tanh(x*1.98+.09)
    x=bp(x,98 if lead else 77,5150,4)
    x=eq(x,131,.89,3.5)
    x=eq(x,410,1.1,-4.3)
    x=eq(x,870,2.8,1.15 if not lead else -.68)
    x=eq(x,565,1.6,-1.94 if lead else -.65)
    x=eq(x,1350,3.6,-2.3)
    x=eq(x,2100,1.5,3.35)
    x=eq(x,3180,2,-.6 if not lead else -3.5)
    x=eq(x,4090,4,-4)
    x=eq(x,4590,5,1.65)
    return filt(x,4750,n=3)
@lru_cache(600)
def guitar(k,d,muted,v,slide):
    d=d*.89 if muted else d+.003
    f=hz(k+R(-.055,.055))
    dur=min(2.2,d+.015)
    a=string(f,dur,int(muted),slide=slide)
    for interval,amount in [(7,.89),(12,.73)]:
        if interval==12 and muted:continue
        off=N(R(.0018,.0059)*(interval/7))
        a[off:]+=amount*string(hz(k+interval+R(-.05,.055)),dur,int(muted),slide=slide)[:-off]
    a=amp(a)
    if muted: a*=exp(-T(dur)*3.68)
    a*=fade(T(dur),d,.0007,.018 if muted else .014)
    return norm(a,.065)
@lru_cache(400)
def bass(k,d,v):
    f=hz(k+R(-.02,.02))
    t=T(d);z=string(f,d,3)
    phase=2*pi*f*(t+.00021*(1-exp(-35*t)))
    clean=np.tanh(1.7*sin(phase)+.19*sin(phase*2))
    a=bp(np.tanh(13*hp(z,130)),140,2360)
    return norm((clean*exp(-1.2*t)+a*.47)*fade(t,d,.002,.02),.103)
@lru_cache(200)
def solo(k,d,bend,slide,v):
    d=min(3.7,d+.024)
    f=hz(k+R(-.073,.073))
    if not slide:slide=.45*sin(v*2.72+.9*k)-.25
    a=string(f,d,2,bend,slide)
    z=T(d)
    a+=.044*sin(z*(2*pi)*f*2.004)*exp(-z*11)
    a+=.024*sin(z*(2*pi)*f*.996)*exp(-z*7)
    a=amp(a,True)*fade(T(d),d,.002,.027)
    a*=.80+.2*exp(-z*15)
    a=eq(a,510,1.78,-1.7)
    a=eq(a,2400,1.,1.5)
    return norm(a,.08)
# Acoustic-style shell resonances with changing pitch and broadband attacks
def modes(t,f,coefs,fall,amps):
    z=np.zeros_like(t)
    for ratio,d,g in zip(coefs,fall,amps):
        z+=g*sin((pi*2*f*ratio)*t+R(-.45,.45))*exp(-t/d)
    return z
@lru_cache(140)
def drum(what,v):
    dur={'k':.37,'s':.46,'t':.66,'m':.61,'l':.69,'c':2.95,'r':1.21,'o':.51,'h':.165,'x':.34,'f':1.52}[what]
    t=T(dur);w=noise(t)
    if what=='k':
        f=R(55,58)
        kick=sin(2*pi*(f*t+2.55*(1-exp(-t*29))+.57*(1-exp(-t*187))))
        a=1.2*kick*exp(-t*16.7)
        a+=.46*sin(2*pi*(109*t+.72*(1-exp(-70*t))))*exp(-t*25.)
        a+=1.3*norm(bp(w,2400,6200),.018)*exp(-t*278)
        a+=.12*norm(bp(w,1100,4800),.05)*exp(-t*55)
        a=np.tanh(1.68*a)
        a=eq(a,2700,1.3,3)
    elif what=='s':
        f=R(181,198)
        a=modes(t+.00089*(1-exp(-98*t)),f,[1,1.55,1.98,2.36,3.92,5.96],[.079,.052,.087,.066,.053,.034],[1.13,.46,.25,.3,.23,.24])
        head=norm(bp(w,550,7700),.05)
        snares=norm(bp(noise(t),2500,12500),.04)
        a+=head*(.58*exp(-t*16)+1.55*exp(-t*216))+.59*snares*exp(-t*11.5)*ramp(t/.008)
        a=hp(np.tanh(1.2*a),120)
        a=eq(a,210,.8,1.8)
    elif what in 'tml':
        f={'t':151,'m':119,'l':91}[what]*R(.97,1.03)
        a=modes(t+.0021*(1-exp(-37*t)),f,[1,1.57,2.11,2.8,3.1,4.9],[.171,.13,.09,.074,.088,.074],[1.25,.59,.27,.22,.15,.13])
        a=np.tanh(a+.71*norm(bp(w,620,6500))*exp(-t*96))
    elif what=='x': # steel impact
        a=modes(t,R(593,644),[1,1.63,2.8,3.11,4.24,5.76],[.06,.08,.125,.055,.07,.1],[.71,.51,.56,.32,.17,.17])
        a+=.83*norm(bp(w,1800,7500))*exp(-t*75)
        a=filt(a,6600)
    else:
        f=R(3200,3850)
        dec={'c':.79,'r':.38,'o':.125,'h':.031,'f':.47}[what]
        a=norm(bp(w,3600,14700))*exp(-t/dec)
        b=norm(bp(noise(t),1610 if what in 'cf' else 4700,9000))
        a+=.75*b*exp(-t/(dec*.49))
        foil=0.
        for j in range(23):
            fr=R(2200,13700) if what in 'cf' else R(4210,12300)
            foil+=sin(2*pi*fr*t+R()*pi)*exp(-t/(dec*R(.35,1.23)))
        a+=foil*.132
        if what=='r':a+=.74*sin(2*pi*R(2690,2760)*t)*exp(-t*6)+.4*sin(2*pi*4210*t)*exp(-t*9)
        a+=norm(bp(noise(t),3300,10500))*exp(-t*180)*1.3
        a=bp(a,2060,13600)
        if what=='f':a=a[::-1].copy()
    a*=fade(t,dur,.00028,.014)
    return norm(a,.067 if what!='f' else None)
# motion in the synth layers
def saw(phase):
    phase=phase%1.
    return (phase-.5)*2
@lru_cache(128)
def key(k,d,v):
    t=T(d);f=hz(k)
    p=2*pi*f*t
    a=(sin(p+1.85*sin(p*2+.12)*exp(-t*14))+.36*sin(2.005*p)+.13*sin(p*3.01))*exp(-t*5)
    a+=.09*sin(5.03*p)*exp(-t*11)+.11*sin(6.87*p)*exp(-t*17)
    return norm(filt(a*fade(t,d,.001,.09),3620),.116)
@lru_cache(90)
def halo(k,d,tone):
    t=T(d);f=hz(k)
    a=np.zeros_like(t)
    for step in [-.012,.007,-.004,.013,.002]:
        ph=f*(1+step*R(.55,1))*t+R()+.11*sin(t*R(1,5))
        a+=saw(ph)*(.66+.26*sin(R()*5+t*R(1,4)))+sin(2*pi*ph)*.73
    a=bp(a,95,tone)
    a=eq(a,870,2.2,3.2)
    return norm(a)*fade(t,d,.34,.82)
def fx(d,up=True):
    t=T(d);u=t/d
    a=norm(bp(noise(t),380,6800))
    b=norm(bp(noise(t),230,1430))
    a=a*.53+b*.73
    if up:
        a+=.44*sin(2*pi*d*(171*u+119*u*u))+.41*sin(2*pi*d*(175*u+124*u*u))
        return norm(a)*u**2*fade(t,d,.12,.058)
    else:
        return norm(a+.93*sin(2*pi*(51*t+8*(1-exp(-t*7)))))*exp(-4*u)*fade(t,d,.002,.086)
def reflect(x,d,lo,hi,send):
    t=T(d);ir=bp(noise(t)*exp(-t*(6.24/d))*ramp(t/.018),lo,hi)
    ir/=np.sqrt((ir*ir).sum())
    signal=s.oaconvolve(x,ir)
    signal[:len(ir)-1]+=signal[len(x):]
    return signal[:len(x)]*send
class Song:
    def __init__(self,bpm,bars):
        self.bpm=bpm;self.bars=bars;self.step=15/bpm;self.len=N(self.step*16*bars)
        self.data={k:np.zeros((self.len,2),dtype=f32) for k in ('kit','gtr','bs','synth','lead','aux')}
        self.duck=np.zeros(self.len,dtype=f32)
    def put(self,bus,beat,a,gain,pan=0.,j=0):
        start=N(beat*self.step+j)%self.len
        end=start+len(a)
        a=stereo(a,gain*0+pan)*gain
        if end>self.len:self.data[bus][:end-self.len]+=a[self.len-start:];a=a[:self.len-start];end=self.len
        self.data[bus][start:end]+=a
    def hit(self,beat,k,gain=1,pan=None):
        amp,p={'k':(.434,0),'s':(.349,.028),'h':(.067,-.28),'o':(.084,-.39),'c':(.112,.44),'x':(.082,-.34),'r':(.069,.36),'f':(.07,.15),'t':(.221,-.3),'m':(.24,.09),'l':(.27,.39)}[k]
        if k=='k':
            t=T(.19);u=exp(-t*18)*ramp(t/.003);idx=(N(beat*self.step)+np.arange(len(t)))%self.len
            self.duck[idx]=np.maximum(self.duck[idx],u)
        a=drum(k,int(R(0,8)))
        self.put('kit',beat,a,amp*.947*gain*R(.92,1.042),pan if pan!=None else p,R(-.002,.0028))
    def riff(self,beat,k,d,palm=True,vol=1,slide=0,g=True,bs=True):
        dur=self.step*d
        if g:
            for i in range(2):
                a=guitar(k,round(dur,4),palm,i*3+int(R(0,3)),slide)
                self.put('gtr',beat,a,.162*vol*R(.965,1.033),(-.86,.86)[i],R(-.005,.005)+(i-.5)*.007)
        if bs:
            a=bass(k-12,round(dur*.967,4),int(R(0,2)))
            self.put('bs',beat,a,.192*vol)
    def solo(self,beat,k,d,vol=1,bend=0,slide=0,pan=-.05):
        self.put('lead',beat,solo(k,round(self.step*d,4),bend,slide,int(R(0,2))),.119*vol,pan,R(-.006,.008))
    def note(self,beat,k,vol=1,pan=0):
        self.put('synth',beat,key(k,.75,k%2),.081*vol,pan)
    def pad(self,beat,chord,d=16,vol=1):
        for i,k in enumerate(chord):
            for side in (-1,1):
                a=halo(k,round(self.step*d+.83,4),1100+side*155)
                self.put('synth',beat,a,.024*vol,side*.84)
    def riser(self,beat,d=12,vol=1):
        self.put('aux',beat-d,fx(self.step*d,True),.093*vol)
        self.put('aux',beat-d,drum('f',0),.053*vol,-.35,self.step*d-1.52)
    def blast(self,beat,vol=1):
        self.put('aux',beat,fx(2.65,False),.14*vol)
    def mix(self,debug=False):
        mix=np.zeros((self.len,2),dtype=f32)
        for name,x in self.data.items():
            if name=='kit':
                x=hp(x,34)
                x=eq(x,315,1,-1.4)
                x=tame(x,.37,.42)
                for i in range(2):
                    x[:,i]+=reflect(x[:,i],.61,420,7600,.158)
            if name=='gtr':
                x=eq(x,335,1,-1.4)
                x=hp(x,79)
                x*=1-.09*self.duck[:,None]
                for i in range(2):
                    x[:,i]+=reflect(x[:,1-i],.34,240,5300,.118)
            if name=='bs':
                x=hp(x,28)
                x*=1-.49*self.duck[:,None]
            if name in ['synth','lead']:
                x=hp(x,130)
                if name=='lead':
                    # modulated stereo doubler
                    tx=np.arange(len(x))
                    for side in range(2):
                        idx=tx-sr*(.015+.0025*sin(tx/sr*(3.2+.68*side)+pi*side))
                        x[:,side]+=.24*np.interp(idx%len(x),tx,x[:,1-side])
                direct=x.copy()
                for r in range(1,5):
                    x+=np.roll(direct[:,::(-1)**r],N(self.step*3*r),axis=0)*(.54**r)*.52
                for i in range(2):
                    x[:,i]+=reflect(x[:,i],2.8 if name=='synth' else 1.58,320,6500,.29 if name=='synth' else .208)
                x*=1-.18*self.duck[:,None]
            if debug:
                print(name,'RMS %.3f peak %.3f'%(rms(x),np.max(np.abs(x))),flush=True)
            mix+=x
        del self.data
        mix=hp(mix,29,n=3)
        mix=eq(mix,46,1.5,-1.6)
        mix=eq(mix,133,1,-1.6)
        mix=eq(mix,375,1,-.95)
        mix=eq(mix,4200,.76,.79)
        mix=filt(mix,16750,n=3)
        strength=level(mix,80)
        env=smooth(mix,150).mean(axis=1)
        env=nd.uniform_filter1d(env,N(.036),mode='wrap')
        mix*=np.minimum(1.26,(strength/(env+1e-5))**.41)[:,None]
        mix*=.275/level(mix,80)
        # Soft saturation to tame extreme peaks without losing kick/snare articulation
        mix=np.tanh(mix*.97)*.956
        print('Master length %.2f RMS %.3f peak %.3f'%(self.len/sr,rms(mix),np.max(abs(mix))),flush=True)
        # Loop boundary de-click, shorter than a single pick transient
        size=N(.0015)
        mix[:size]*=np.linspace(0,1,size,dtype=f32)[:,None]
        mix[-size:]*=np.linspace(1,0,size,dtype=f32)[:,None]
        return mix
