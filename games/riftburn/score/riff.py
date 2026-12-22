"""First Strike — original music for Riftburn. Run in score with python riff.py"""
import album as A
from forge import *
from pathlib import Path

tempo=144
root=37  # C# minor, drop C#
unit=15/tempo
def initialise(bars=48):
    global song
    seed(199642)
    song=A.song=Song(tempo,bars)
    A.tonic=root

def note(k,d,style,art=0):
    # Expressive guitar string. Shape each bend, pull-off, pinch and dive
    # on a continuous pitch curve before feeding the lead amp.
    f=hz(k+R(-.046,.046))
    t=T(d)
    u=t/d
    def ease(a,b):
        p=ramp((t-a)/(b-a));return p*p*(3-2*p)
    if style=='cry':
        shift=2.075*ease(.022,.146)-.071*ease(.146,.184)-1.98*ease(d-.132,d-.019)
    elif style=='bend':
        shift=2.07*ease(.04,.181)-.073*ease(.181,.24)
    elif style=='scoop':
        shift=-3.1*(1-ease(.003,.078))
    elif style=='scream':
        shift=1.99*ease(.02,.14)-5.95*ease(d-.139,d-.006)
    elif style=='slide':
        shift=-6.9*(1-ease(.007,.102))+.04*sin(26*t)
    elif style=='dive':
        shift=-7.06*ease(.49*d,d-.01)
    elif style=='fall':
        shift=-2.0*ease(.46*d,d-.01)
    elif style=='pluck':
        shift=.12*exp(-t*39)
    else:
        shift=.01+R(-.3,.04)*exp(-t*38)
    idx=np.cumsum(2**(shift/12),dtype=np.float64)
    dur=(idx[-1]+200)/sr+.018
    z=string(f,dur,2)
    raw=np.interp(idx,np.arange(len(z)),z).astype(f32)
    # A second sympathetic string adds pick friction and sympathetic buzz.
    ph=f*2*pi*idx/sr
    transient=noise(t)*.042*exp(-t*90)
    raw+=.025*sin(ph*.999+sin(4.6*t)*.29)*exp(-t*3)
    raw+=.028*sin(ph*2.003+.31)*exp(-t*4.4)
    raw+=.014*sin(ph*3.025)*exp(-t*19)+transient
    if style in ('scream','bend','cry'):
        raw+=(.132 if style=='scream' else .053)*sin(2*ph)*exp(-t*1.42)*ease(.02,.168)
    # A muted adjacent string, pick chatter and low wound-string
    # resonance dirty the attack while leaving high bends distinct.
    bridge=string(f*.5,dur,0)
    ghost=np.interp(idx,np.arange(len(bridge)),bridge).astype(f32)
    raw+=ghost*(.086+.158*exp(-t*12.4))
    raw+=.017*sin(ph*.501)*exp(-t*8)
    raw+=.020*bp(noise(t),550,4500)*exp(-t*22)
    drive=amp(raw,True)
    wah=eq(drive,1670 if f>460 else 1490,1.74,3.7)
    openness=(.26+.44*exp(-t*9)+.15*sin(10*t+art))*ramp(2-1.63*u)
    x=drive*(1-openness)+wah*openness
    x=eq(x,538,1.26,-2.93)
    x=eq(x,859,2.9,-1.3)
    x=eq(x,2190,2.7,-1.68)
    x=eq(x,3550,1.6,1.58)
    x*=fade(t,d,.0017,.020)*(.87+.22*exp(-t*20))
    return norm(x,.077)
def line(b,seq,v=1,register=24,pan=-.075):
    for p,k,d,*extra in seq:
        style=extra[0] if extra else 'pluck'
        vel=extra[1] if len(extra)>1 else 1
        value=note(root+register+k,d*unit+.011,style,p)
        song.put('lead',16*b+p,value,.151*v*vel,pan,max(.001,R(-.002,.006)) if b==p==0 else R(-.004,.006))
def rhythm(b,seq,g=1):
    A.phrase(b,seq,vol=g)
def machine(b,g=1):
    # syncopated sixteen-step gated bass under the open guitars
    seq=[(0,0,2),(3,0,1),(5,0,1),(6,0,1.7),(9,0,1.75),(11,0,1),(14,1 if b%2 else 0,2)]
    A.metal(b,seq,g*.91)
    for p in [2,5,8,11,14]:
        song.hit(16*b+p,'x',g*(.73 if p in (2,11) else .46),-.49 if p%2 else .53)
def hook(b,kind=0):
    # Compact call & response. The bent fifth reaches pitch in 140ms.
    call=[(0,5,5.9,'cry'),(6,3,1.72),(8,0,2.8,'scoop'),(11,0,1,'pluck',.85),(12,3,2),(14,5,2)]
    answer=[(0,7,2.73,'scoop'),(3,7,.86),(4,5,2),(6,3,2),(8,0,5.8,'dive')]
    lift=[(0,5,5.9,'bend'),(6,10,1.91),(8,12,4,'scoop'),(12,10,2),(14,7,2)]
    fall=[(0,8,3),(3,7,3),(6,5,2),(8,3,3,'fall'),(12,0,3.5)]
    if kind==1:
        answer=[(0,7,3),(3,7,1),(4,10,2),(6,12,5,'scoop'),(11,10,1),(12,7,3,'dive')]
        fall=[(0,15,3),(3,14,3),(6,12,2),(8,10,2),(10,7,2),(12,5,3.76,'bend')]
    if kind==2:
        lift=[(0,12,3),(3,14,3),(6,15,5.95,'scoop'),(12,14,2),(14,12,2)]
        fall=[(0,10,4),(4,7,4),(8,5,5.85,'cry'),(14,3,2)]
    for i,part in enumerate((call,answer,lift,fall)):
        line(b+i,part,1.17 if not kind else 1.09)
    if kind==0:
        line(b,call,.53,12,.46)
        line(b+1,answer,.48,12,.49)
    else:
        line(b+2,[(0,3,3),(3,7,3),(6,10,6),(12,10,2),(14,7,2)] if kind==2 else [(0,3,6),(6,7,2),(8,7,4),(12,7,2),(14,3,2)],.54,24,.55)

def riff(b,i):
    j=i%4
    bass=[
        [(0,0,3.0),(3,0,-1),(5,0,-1),(6,3,1.9),(8,0,2.8),(11,0,-1),(12,3,2),(14,5,2)],
        [(0,0,3),(3,0,-1),(4,0,-1),(6,0,-2),(8,0,3),(11,0,-1),(12,1,2),(14,0,-2)],
        [(0,0,2.9),(3,0,-1),(5,0,-1),(6,3,2),(8,5,3.74,-2),(12,3,2),(14,0,-2)],
        [(0,8,3),(3,7,3),(6,5,2),(8,3,2),(10,0,-1),(11,0,-1),(12,0,3.5)]]
    kicks=[(0,3,5,6,8,11,14),(0,3,6,8,11,14),(0,3,5,6,8,12,14),(0,3,6,8,10,11,12)]
    if i==7:bass[j]=[(0,8,3),(3,10,3),(6,0,2),(8,3,2),(10,0,-2),(12,7,3.67)]
    rhythm(b,bass[j],.98)
    A.kit(b,kicks[j],(4,12),2,'h' if i<4 else 'o',j==0,1 if i==3 else 2 if i==7 else 0,g=.98)
    machine(b,.77)
    if j==1:song.hit(16*b+8,'c',.58,.53)
    if j==2:A.pad(b,0,g=.79)
def intro():
    for i in range(8):
        riff(i,i)
    hook(0)
    hook(4,1)
    song.blast(0,.61)
    song.hit(4*16,'l',.86)
    song.riser(4*16,6,.49)

def encode(a,filename,loop=False):
    cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-f','f32le','-ar',str(sr),'-ac','2','-i','-','-codec:a','libmp3lame','-b:a','192k' if loop else '256k','-metadata','album=Riftburn — Original Game Soundtrack','-metadata','artist=DFE','-metadata','genre=Industrial Metal','-metadata','title=First Strike','-metadata','track=5','-metadata','TBPM=144',filename]
    subprocess.run(cmd,input=a.astype(f32).tobytes(),check=True)


def stomp():
    # Counter-rhythm. Short, muted steel and a detuned falling response.
    seq=[
        [(0,0,-1),(1,0,-1),(3,0,-1),(6,0,-1),(7,0,-1),(9,1,2.72),(12,0,3.6)],
        [(0,0,-1),(1,0,-1),(3,0,-1),(6,0,-1),(7,0,-1),(9,6,2.8),(12,5,3.82)],
        [(0,0,-1),(1,0,-1),(3,0,-1),(6,0,-1),(7,0,-1),(9,1,2.75),(12,3,3)],
        [(0,7,3),(3,6,2.91),(6,5,3),(9,3,3),(12,1,3.5)]]
    A.shift(8,.46,1.16,7)
    for j in range(8):
        b=j+8
        part=seq[j%4]
        if j==7:part=[(0,7,3),(3,7,-2),(6,7,3),(9,10,2.8),(12,11,2.5)]
        rhythm(b,part,1.06)
        A.kit(b,(0,1,3,6,7,9,12,14) if j%4!=3 else (0,3,6,9,12),(8,) if j<4 else (4,12),2,'h' if j<4 else 'o',j%4==0,1 if j==3 else 4 if j==7 else 0,g=.94)
        machine(b,.82)
        if j%4!=3:A.pad(b,0,(0,7,12,13) if j%4==0 else (0,7,12,15),g=.76)
        if j<4:
            for p in (0,3,6,9,12):song.hit(b*16+p,'l' if p%2==0 else 't',.53,.28)
            if j%2==0:line(b,[(0,0,.74),(1,0,.81),(3,0,1),(6,0,1),(7,0,.8),(9,13,2.7,'scoop'),(12,12,3.74,'dive')],1.09,12,.07)
            if j==1:line(b,[(3,0,3,'slide'),(6,3,2),(8,5,1),(9,6,3,'scoop'),(12,5,3.88,'fall')],.98)
            if j==3:line(b,[(0,7,3),(3,6,3),(6,5,3),(9,3,3),(12,1,3.5,'dive')],1.08)
    line(12,[(0,10,7.7,'cry'),(9,8,3),(12,7,4),(16,5,6,'bend'),(22,3,3),(25,6,3),(28,5,3.94,'dive')],1.04)
    line(14,[(0,0,2),(3,3,2.82),(6,7,3),(9,8,3),(12,12,4,'scoop'),(16,11,3),(19,7,3),(22,11,3),(25,14,3),(28,17,3.67,'scream')],1.06)
def anthem(first):
    # A descending answer sits below the opening bend. Parallel harmonies
    # enter only on the second half, leaving space for the low guitar.
    A.shift(first,.91,.84,9)
    for j,r in enumerate([0,8,10,7,0,8,5,7]):
        b=first+j
        rhythm(b,[(0,r,5.93),(6,r,2.91),(9,r,3),(12,r,-2),(14,r,-2)] if j!=7 else [(0,7,5.92),(6,7,3),(9,8,3),(12,7,3.6)],.98)
        A.kit(b,(0,3,6,9,12,14),(4,12),2,'r' if first==16 else 'o',j%2==0,1 if j==3 else 2 if j==7 else 0)
        A.pad(b,r,(0,7,12,15 if r in (0,5) else 16),g=.88)
        A.metal(b,[(3,r,2),(7,r,2),(11,r,1),(13,r,2.6)],.63)
        if first==36:
            A.harp(b,[r,r+7,r+12,r+7,r,r+7,r+12,r+7],g=.42)
    line(first,[(0,5,5.94,'bend'),(6,10,3),(9,12,7,'scoop'),(16,15,8.72,'slide'),(25,12,3),(28,8,3.91),(32,10,6),(38,14,3),(41,12,3),(44,10,4),(48,7,8.86,'scoop'),(57,11,3),(60,14,4)],1.15)
    line(first+4,[(0,10,5.93,'bend'),(6,12,3),(9,15,7),(16,17,8.72,'cry'),(25,15,3),(28,12,4),(32,8,6,'scoop'),(38,7,3),(41,5,3),(44,3,4),(48,2,6),(54,7,3),(57,8,3),(60,7,3.9,'dive')],1.13)
    line(first+4,[(0,7,6),(6,7,3),(9,12,7),(16,12,8.72),(25,12,3),(28,8,4),(32,5,6),(38,3,3),(41,0,3),(44,0,4),(48,-1,6),(54,2,3),(57,3,3),(60,2,3.9,'dive')],.64,24,.54)
    if first==36:
        line(first,[(0,0,6),(6,7,3),(9,7,7),(16,12,9),(25,8,3),(28,3,4),(32,7,6),(38,10,3),(41,8,3),(44,7,4),(48,2,8.8),(57,7,3),(60,11,4)],.61,24,.49)
def drop():
    # Four bars at half-time. Filtered half-speed guitar and machine interlock.
    A.shift(24,.35,.98,6)
    for j in range(4):
        b=j+24
        machine(b,1.34)
        A.pad(b,0,(0,6,12,15) if j==1 else (0,7,10,15),g=1.27)
        A.kit(b,(0,3,6,10,12,14),(8,),4 if j<2 else 2,'o',j==2,4 if j==3 else 0,g=.76 if j<2 else 1.02)
        if j>=2:rhythm(b,[(0,0,-2),(3,0,-1),(6,0,2),(10,0,-2),(12,3 if j==2 else 7,4)])
        else:A.phrase(b,[(0,0,2),(3,0,2),(6,0,2),(10,0,2),(12,0,3.9)],g=False)
        if j<2:
            A.harp(b,[0,7,12,10,6 if j else 7,3,1,0],g=.56)
    line(24,[(0,5,10,'cry'),(12,3,3.85),(16,0,4.61,'slide'),(22,0,1.65),(24,3,3.76),(28,5,3.75)],1.12,12)
    line(26,[(0,7,4.9,'scoop'),(6,10,2),(8,12,5.95),(14,10,2),(16,7,2),(18,8,2),(20,7,1),(21,5,1),(22,3,2),(24,5,7.91,'scream')],1.01)
def solo_break():
    A.shift(28,1,1,9)
    for j,r in enumerate([0,0,3,5,8,10,5,7]):
        b=j+28
        rhythm(b,[(0,r,2),(2,r,-2),(4,r,-1),(5,r,-1),(6,r,3),(9,r,-1),(10,r,-1),(11,r,-1),(12,r,3.9)],.99)
        A.kit(b,(0,2,5,6,9,10,11,14),(4,12),2,'h' if j<4 else 'o',j%2==0,1 if j==3 else 4 if j==7 else 0,g=.96)
        if j>=4:A.pad(b,r,(0,7,12,15 if r in (5,0) else 16),g=.72)
    # Start in the middle of the neck, then sprint up in triplets and bend
    # the upper octave. Drop to a lower unison before the last refrain.
    line(28,[(0,12,7,'slide'),(7,10,1),(8,7,2),(10,5,1),(11,3,1),(12,5,4,'bend'),
             (16,3,2),(18,0,2),(20,3,1),(21,5,1),(22,6,1),(23,7,1),(24,10,5.88,'cry'),(30,7,2)],1.09)
    line(30,[(0,10,2),(2,12,1),(3,14,1),(4,15,3.94),(8,14,2),(10,12,1),(11,10,1),(12,7,4,'dive'),
             (16,8,6,'slide'),(22,12,2),(24,15,5.8,'cry'),(30,12,2)],1.13)
    line(32,[(i*4/3,k,1.32) for i,k in enumerate([3,7,8,7,8,12,8,12,15,12,15,17])],1.06)
    line(33,[(0,17,6,'bend'),(6,17,2),(8,14,3),(11,12,1),(12,10,4,'dive'),
             (16,12,2),(18,10,1),(19,8,1),(20,7,2),(22,5,1),(23,3,1),(24,5,8,'cry'),
             (32,2,2),(34,5,2),(36,7,2),(38,11,2),(40,12,2),(42,14,2),(44,17,3.83,'scream')],1.11)
def finish():
    A.shift(44,.81,.71,7)
    for j in range(4):
        riff(j+44,j)
    hook(44,2)
    line(44,[(0,5,5.8,'cry'),(6,3,1.72),(8,0,2.8,'scoop'),(11,0,1),(12,3,2),(14,5,2)],.63,12,.47)
    song.riser(48*16,7,.51)
def coda():
    initialise(5)
    rhythm(0,[(0,0,3),(3,0,3),(6,0,19)],1.15)
    line(0,[(0,0,3),(3,7,3),(6,12,19,'scoop')],1.05)
    line(0,[(6,7,18)],.71,24,.53)
    for i in [0,3,6]:
        song.hit(i,'k')
        song.hit(i,'t' if i==0 else 'l')
    song.hit(6,'c',1,-.48)
    song.hit(6.24,'c',.85,.48)
    song.blast(6,1.23)
    song.pad(6,[37,49,56,61,64],31,1.21)
    x=song.mix()
    x=x[:N(5.8)]
    x*=ramp((5.72-T(5.8))/3.98)[:,None]
    return x

if __name__=='__main__':
    initialise()
    intro()
    stomp()
    anthem(16)
    drop()
    solo_break()
    anthem(36)
    finish()
    loop=song.mix(True)
    assert len(loop)==80*sr and np.max(abs(loop))<.999
    np.save('4.npy',loop.astype(f32))
    encode(loop,str(A.out/'4.mp3'),True)
    full=np.concatenate([loop,coda()])
    encode(full,'Riftburn-First-Strike.mp3')
