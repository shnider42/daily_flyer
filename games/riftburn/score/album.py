from forge import *
from pathlib import Path
titles=['Dead Air','Afterburn','Cold Iron','Redline']
out=Path('../dist/music')
lengths=[(96,16),(144,56),(116,48),(174,64)]

def perform(i):
 global song,tonic
 seed(3090+i*47)
 song=Song(*lengths[i]);tonic=[38,38,36,40][i]
 [air,afterburn,iron,redline][i]()
 x=song.mix(True)
 return x
# riff notation: offset in 16ths, scale degree in semitones, length (negative means palm mute), slide from
def phrase(b,seq,vol=1,oct=0,g=True,bs=True):
 for hit in seq:
    pos,k,d,*ext=hit
    slide=ext[0] if ext else 0
    song.riff(b*16+pos,tonic+oct+k,abs(d),d<0,vol=vol*(.934 if d<0 else 1.),slide=slide,g=g,bs=bs)
def melody(b,seq,vol=1,oct=24,pan=-.05):
 for hit in seq:
    pos,k,d,*ext=hit
    bend=ext[0] if ext else 0
    slide=ext[1] if len(ext)>1 else 0
    song.solo(b*16+pos,tonic+oct+k,d,vol=vol,bend=bend,slide=slide,pan=pan)
def pad(b,root=0,ch=(0,7,12,15),d=16,g=.83):
 song.pad(b*16,[tonic+root+12+a for a in ch],d,g)
def harp(b,notes,step=2,g=.62,off=0):
 for j,k in enumerate(notes):
    if k is None:continue
    song.note(b*16+step*j+off,tonic+24+k,g*(.83 if j%2 else 1),.42 if j%2 else -.42)
def kit(b,kicks=(0,6,8,10),snare=(4,12),hat=2,mode='h',crash=False,fill=0,g=1,ghost=(),stop=16):
 t=b*16
 h=song.hit
 for n in kicks:
    if n<stop:h(t+n,'k',g*(.91 if n%2 else 1))
 for n in snare:
    if n<stop:h(t+n,'s',g*1.025)
 for n in ghost:
    if n<stop:h(t+n,'s',g*.34)
 if crash:h(t,'c',g*1.17,(-.55,.55)[(b//2)%2])
 if hat:
    for j in range(0,stop,hat):
        if crash and j==0:continue
        a=mode
        if mode=='h' and j==14:a='o'
        if mode=='o' and j%4:a='h'
        h(t+j,a,g*(.65 if j%4 else .95))
 if fill==1:
    for n,k,v in [(13,'s',.53),(14,'t',.92),(15,'m',1)]:h(t+n,k,g*v)
 if fill==2:
    for n,k in [(10,'s'),(11,'s'),(12,'t'),(13,'m'),(14,'l'),(15,'l')]:h(t+n,k,g*R(.78,1.12))
 if fill==3:
    for n in [12,13,14,14.5,15,15.5]:h(t+n,'s',g*(.54+.4*(n-12)/4))
 if fill==4:
    for n,k,v in [(8,'s',.95),(9,'t',.84),(10,'m',1),(11,'s',.86),(11.5,'s',.58),(12,'k',1),(12,'l',1),(14,'s',1)]:h(t+n,k,g*v)
def shift(b,up=1,down=.9,d=12):
 if up:song.riser(b*16,d,up)
 if down:song.blast(b*16,down)

def air():
 # two transmissions over a pedal D, building into a short march
 hs=[(0,(0,7,14,15)),(0,(0,7,10,17)),(8,(0,7,12,16)),(5,(0,7,10,15))]
 arps=[
    [0,7,14,15,7,12,14,7],[0,7,12,17,7,10,14,7],
    [-4,3,10,12,3,8,15,10],[-7,0,5,10,8,5,3,0]]
 for b in range(16):
    j=b%4
    root,ch=hs[j]
    pad(b,root,ch,g=1.18)
    harp(b,arps[j],g=.68 if b<8 else .46)
    if b<8:
        phrase(b,[(0,0,8),(10,0,-2),(12,0,-2)],g=False,vol=.71)
        for p in [0,6,10,14]:
            song.hit(16*b+p,'x',.29 if p else .57,.54 if b%2==1 else -.49)
        if b in [0,4]:song.blast(16*b,.87)
        if b>=4:
            kit(b,(0,6,10),(8,),4,'h',False,g=.63)
            song.hit(b*16+14,'l',.53)
            if b==7:song.hit(b*16+15,'m',.71)
    elif b<12:
        phrase(b,[(0,root,6),(6,root,-2),(8,root,5),(14,root,-2)],.88)
        kit(b,(0,6,8,14),(8,),2,'h',b%4==0,1 if b==11 else 0,g=.88)
    else:
        phrase(b,[(0,root,7.75),(8,root,-2),(10,root,-2),(12,root,4)] if b!=15 else [(0,5,4),(4,7,4)],.89)
        kit(b,(0,6,8,10,12),(4,12),2,'o',b==12,0,g=.89,stop=7 if b==15 else 16)
 for b in (0,4):
    harp(b,[12,None,14,15,None,10,12,None],4,.94)
    harp(b+2,[10,12,None,15,None,17,14,10],4,.95)
 shift(8,1,1,16)
 melody(8,[(0,7,7,0,-5),(8,10,4),(12,12,11),(24,10,3),(27,7,5),(32,8,7),(40,7,3),(44,3,4),(48,5,9),(58,3,2),(60,2,4)],.94)
 melody(12,[(0,12,4),(4,14,2),(6,15,9),(15,14,1),(16,12,6),(22,10,10),(32,15,10,2),(42,15,2),(44,12,4),(48,10,4),(52,14,4)],.97)
 song.hit(15*16+8,'c',.85,-.4)
 song.blast(15*16+8,.7)
 song.riser(256,8,.66)

def afterburn():
 # rhythmic cell 3+3+2, then a staggered turnaround and harmonized hook
 a=[
    [(0,0,3),(3,0,-1),(4,0,-1),(5,0,-1),(6,3,3),(9,0,-1),(10,0,-2),(12,5,2),(14,3,2)],
    [(0,0,3),(3,0,-1),(4,0,-2),(6,0,-1),(7,0,-1),(8,10,3,-2),(11,0,-1),(12,8,4)],
    [(0,0,3),(3,0,-1),(4,0,-1),(5,0,-1),(6,3,3),(9,0,-1),(10,0,-2),(12,5,2),(14,7,2)],
    [(0,8,4,-1),(4,7,3),(7,0,-1),(8,5,2),(10,3,2),(12,2,3)]]
 kicks=[(0,3,6,9,10,14),(0,3,6,7,8,12),(0,3,6,9,10,12,14),(0,4,7,10,12)]
 progression=[0,8,3,10,0,8,5,7]
 notes=[
    [(0,7,6,0,-5),(6,10,2),(8,12,10),(18,10,2),(20,8,6),(26,7,2),(28,3,4)],
    [(0,7,6),(6,10,2),(8,15,8),(16,14,4),(20,12,4),(24,10,8)],
    [(0,12,6,0,-2),(6,14,2),(8,15,9),(17,14,3),(20,12,6),(26,10,2),(28,8,4)],
    [(0,10,6),(6,8,2),(8,5,6),(14,7,6),(20,10,4),(24,14,8)]]
 harmony=[
    [(0,3,6),(6,7,2),(8,7,10),(18,7,2),(20,3,6),(26,3,2),(28,0,4)],
    [(0,3,6),(6,7,2),(8,10,8),(16,10,4),(20,8,4),(24,7,8)]]
 shift(0,0,1.16)
 for b in range(4):
    phrase(b,a[b])
    kit(b,kicks[b],() if b<2 else (4,12),4 if b<2 else 2,'o',b in [0,2],2 if b==3 else 0,g=.97)
    if b<2:
        for pos in (4,7,12,15):song.hit(b*16+pos,'l' if pos!=7 else 'm',.8)
    pad(b,0,g=.64)
 shift(4,.89,.64,8)
 for first in (4,20,44):
    for b in range(first,first+8):
        j=(b-first)%4
        phrase(b,a[j])
        end=b==first+7
        kit(b,kicks[j],(4,) if end else (4,12),2,'h' if b<first+4 else 'o',j==0 or (j==3 and first==44),2 if end else 1 if j==3 else 0,ghost=(11,) if j==2 else ())
        if j==1:song.hit(b*16+8,'c',.72,-.53)
        if first==20:
            harp(b,[0,12,7,0,15 if j==0 else 10,7,12,10],g=.54)
        if b>=first+4:
            pad(b,[0,0,0,5][j],g=.83)
            if j in (0,2):
                melody(b,[(0,19,6,0,-5),(6,15,2),(8,12,6),(14,10,2),(16,12,8),(24,15 if j==0 else 14,7)],.88)
 for first in (12,36):
    shift(first,1,1)
    for j,root in enumerate(progression):
        b=j+first
        phrase(b,[(0,root,5.93),(6,root,-2),(8,root,5.92),(14,root,-2)] if j!=7 else [(0,root,5.92),(6,root,5.92),(12,10,4)])
        kit(b,(0,6,8,11,14),(4,12),2,'r',j%2==0,1 if j==3 else 3 if j==7 else 0)
        pad(b,root,(0,7,12,15 if root in [5,0,7] else 16))
        if j%2==0:melody(b,notes[j//2],1.18)
        if first==36 and j in (0,2):melody(b,harmony[j//2],.69,pan=.54)
    shift(first+8,.54,1.05,6)
 for j,root in enumerate([0,0,8,10,0,3,5,8]):
    b=j+28
    if j==0:shift(b,.3,1.13)
    pad(b,root,(0,7,12,15 if root in [0,5] else 16),g=1.25)
    phrase(b,[(0,root,5),(6,root,-2),(10,root,4),(14,root,-2)],g=j>=4)
    kit(b,(0,6,10,14),(8,),2,'h',j in [0,4],4 if j==7 else 0,g=.78 if j<4 else 1)
    harp(b,[0,7,12,14,15,14,12,7],g=.81)
 melody(30,[(0,8,6),(6,7,2),(8,3,8),(16,5,6),(22,7,2),(24,10,8)],.96)
 melody(32,[(0,12,8,2),(8,12,4),(12,10,2),(14,12,2),(16,15,8),(24,17,6),(30,15,2),(32,17,4),(36,19,4),(40,20,4),(44,19,4),(48,15,8,2),(56,15,2),(58,14,2),(60,12,4)],1.09)
 for b,root in enumerate((8,10,5,7),52):
    phrase(b,[(0,root,6),(6,root,2),(8,root,6),(14,root,-2)] if b<55 else [(0,7,5),(6,7,2),(8,10,4)])
    kit(b,(0,6,8,14),(4,12),2,'o',True,1 if b==54 else 0,stop=12 if b==55 else 16)
 melody(52,[(0,15,10,0,-3),(10,12,6),(16,14,6),(22,10,10),(32,8,6),(38,7,2),(40,5,8),(48,7,8),(56,10,4)],1.1)
 song.riser(56*16,9,.96)
@lru_cache(20)
def machines(k,d):
 t=T(d);f=hz(k)
 gate=ramp((1-(t/d))/.44)*ramp(t/.004)
 phase=f*t+.02*sin(2*pi*t*3)
 a=saw(phase)+saw(phase*1.009)+.71*saw(phase*2-.15)+.48*sin(2*pi*(phase*3.0+.4*sin(41*t)))
 b=bp(a,240,680)
 c1=bp(a,710,1410)
 d1=bp(a,1200,2900)
 signal=np.tanh(1.65*(b+c1*(.88-.67*sin(51*t))+d1*exp(-t*10)))
 return norm(hp(gate*signal,130),.1)
def metal(b,notes,g=.85):
 for p,k,d in notes:
    song.put('synth',16*b+p,machines(tonic+k,round(d*song.step,4)),g*.098,-.16)
def iron():
 # C phrygian. A 3/16 transmission ticking against the drums.
 seq=[
    [(0,0,2),(2,0,-1),(3,0,-1),(6,1,2),(8,0,-1),(10,0,-1),(11,0,-1),(14,3,2)],
    [(0,0,3),(3,0,-1),(4,0,-1),(6,0,2),(9,6,3,-2),(12,5,3.5)],
    [(0,0,2),(2,0,-1),(3,0,-1),(6,1,2),(8,0,-1),(10,0,-1),(11,0,-1),(14,1,2)],
    [(0,0,3),(3,0,-1),(6,0,2),(8,5,2),(10,6,2),(12,1,3.25)]]
 drumseq=[(0,2,3,6,10,11,14),(0,3,6,9,12),(0,2,3,6,10,11,14),(0,3,6,8,10,12)]
 def clang(b,factor=1):
    for p in (0,3,6,9,12,15):
        song.hit(b*16+p,'x',factor*(.63 if p%2 else 1),-.56 if p%2 else .48)
        if p in (0,9,12):song.hit(b*16+p+.75,'x',factor*.26,.57)
 def cell(b,factor=1):
    metal(b,[(0,0,2),(3,0,1.5),(6,1 if b%2==0 else 0,2),(9,0,1.5),(12,6 if b%2 else 0,2),(15,5 if b%2 else 1,1)],factor)
 for b in range(4):
    clang(b)
    cell(b,1.18)
    pad(b,0,(0,7,12,13),g=1.08)
    phrase(b,seq[b],g=b>=2,vol=.87)
    kit(b,(0,3,6,12),(8,),0,'h',b in [0,2],4 if b==3 else 0,g=.81)
 shift(0,0,1)
 shift(4,1.06,1.1)
 for first in (4,36):
    for j in range(8):
        b=first+j
        ix=j%4
        phrase(b,seq[ix])
        kit(b,drumseq[ix],(4,12) if j>=4 else (8,),2,'h' if ix in (0,2) else 'o',ix==0,1 if j==3 else 2 if j==7 else 0,ghost=(7,15) if ix==0 else ())
        clang(b,.73)
        if first==36:cell(b,.74)
        if j%2==1:song.hit(16*b+9,'c',.72,-.22)
        if j<4:pad(b,0,(0,6,12,19) if ix==1 else (0,7,12,13),g=.69)
    melody(first+4,[(0,12,9,1,-5),(10,12,2),(14,10,2),(16,12,6),(22,7,3),(25,6,3),(28,5,4),
                    (32,8,5),(38,7,2),(40,6,4),(44,5,2),(46,3,2),(48,0,6),(54,0,2),(56,5,2),(58,6,2),(60,1,4)],1.02)
 for first in (12,28):
    shift(first,.96,.96,9)
    for j,root in enumerate((8,1,0,3,8,1,5,1)):
        b=j+first
        ch=(0,7,12,16) if root in [8,1,3] else (0,7,12,15)
        pad(b,root,ch,g=1.14)
        phrase(b,[(0,root,8.95),(9,root,3),(12,root,-2),(14,root,-2)] if j!=7 else [(0,1,6),(6,1,2),(8,6,3),(11,1,3)])
        kit(b,(0,4,7,9,12,14),(4,12),2,'r',j%2==0,1 if j==3 else 3 if j==7 else 0)
        if first==28:
            harp(b,[root,root+7,root+ch[3]-12,root+7,root+12,root+7,root+ch[3]-12,root+7],g=.52)
    melody(first,[(0,8,6,0,-2),(6,10,3),(9,12,7),(16,13,8),(24,8,4),(28,5,4),(32,7,11),(43,5,3),(46,3,2),(48,7,6),(54,10,3),(57,12,6)],1.17)
    melody(first+4,[(0,15,9,0,-3),(9,12,3),(12,8,4),(16,13,6),(22,12,3),(25,8,7),(32,5,6),(38,8,3),(41,12,7),(48,13,6,0,-1),(54,8,2),(56,6,3),(59,1,4)],1.16)
    if first==28:
        melody(first+4,[(0,12,9),(9,8,3),(12,3,4),(16,8,6),(22,8,3),(25,5,7),(32,0,6),(38,5,3),(41,8,7),(48,8,6)],.61,pan=.61)
 shift(20,.74,1.1)
 for j in range(8):
    b=20+j
    cell(b,1.08 if j<4 else .91)
    clang(b,.74)
    pad(b,0,(0,7,12,13) if j%2==0 else (0,6,10,15),g=1.24)
    phrase(b,[(0,0,3),(3,0,-1),(6,0,-1),(9,0,-1),(12,0,2.95),(15,1,-1)],g=j>=4)
    kit(b,(0,3,6,9,12),(8,),2 if j>=4 else 4,'h',j in (0,4),2 if j==7 else 0,g=.83 if j<4 else 1)
    if j<4:
        harp(b,[12,None,13,7,None,6,5,1] if j%2==0 else [12,15,None,13,6,None,0,1],g=.96)
    if j>=4:
        for p in [0,3,6,9,12,15]:
            song.hit(b*16+p,'l' if p%2 else 'm',.68,.33)
 melody(24,[(0,12,13,1),(15,12,3),(18,13,2),(20,12,2),(22,10,2),(24,6,5),(29,5,3),(32,7,6),(38,6,3),(41,5,3),(44,3,4),(48,0,6),(54,3,3),(57,6,6)],.95)
 shift(36,.9,.92)
 for j,b in enumerate(range(44,48)):
    phrase(b,[(0,0,2),(3,0,-1),(6,1,2),(9,0,-1),(12,6 if j%2 else 3,3)] if j<3 else [(0,0,3),(6,1,2)])
    kit(b,(0,3,6,9,12),(8,),2,'o',j%2==0,1 if j==2 else 0,stop=8 if b==47 else 16)
    cell(b)
    clang(b)
 song.riser(48*16,14,1)
 song.hit(47*16+8,'c',1)

def redline():
 # Fast E minor gallops; opposing half-time middle with harmonized guitar lead
 seq=[
    [(0,0,-2),(2,0,-1),(3,0,-1),(4,7,2),(6,0,-1),(7,0,-1),(8,8,2),(10,7,2),(12,5,2),(14,3,2)],
    [(0,0,-2),(2,0,-1),(3,0,-1),(4,3,2),(6,0,-1),(7,0,-1),(8,5,3),(11,0,-1),(12,7,4,-2)],
    [(0,0,-2),(2,0,-1),(3,0,-1),(4,7,2),(6,0,-1),(7,0,-1),(8,8,2),(10,7,2),(12,5,2),(14,7,2)],
    [(0,10,4),(4,8,4),(8,7,4),(12,3,2),(14,2,2)]]
 pattern=[(0,2,3,6,7,8,10,14),(0,2,3,6,7,8,11,14),(0,2,3,6,7,8,10,12,14),(0,3,4,7,8,10,12,14)]
 for b,root in enumerate([0,0,8,7]):
    phrase(b,[(0,root,6),(6,root,6),(12,root,-2),(14,root,-2)])
    kit(b,(0,6,12,14),(8,),4,'o',b%2==0,2 if b==3 else 0)
    for n in (0,6,12):song.hit(b*16+n,'l',.77)
    harp(b,[0,7,12,15,14,12,7,3] if b!=3 else [-5,2,7,11,14,11,7,2],g=.8)
 shift(0,0,1.16)
 for first in [4,20,52]:
    shift(first,1.08,.86)
    for j in range(8):
        b=first+j;ix=j%4
        phrase(b,seq[ix])
        kit(b,pattern[ix],(4,12),2,'o' if j<4 else 'h',ix==0 or ix==3,1 if j==3 else 4 if j==7 else 0)
        if first==20:
            harp(b,[0,7,12,15,14,7,10,12] if ix!=3 else [10,14,8,12,7,11,3,2],g=.67)
        if first==52:
            pad(b,0,(0,7,12,15),g=.82)
    if first!=20:
        melody(first+4,[(0,19,4),(4,15,4),(8,20,4),(12,17,4),(16,15,4),(20,12,2),(22,10,2),(24,12,8),(32,19,4),(36,15,4),(40,20,4),(44,19,4),(48,17,4),(52,15,4),(56,14,4),(60,10,2),(62,11,2)],.98)
    else:
        melody(first+4,[(0,7,5),(6,3,2),(8,8,4),(12,5,2),(14,3,2),(16,0,4),(20,3,4),(24,5,4),(28,7,4),(32,7,6),(38,5,2),(40,8,2),(42,7,2),(44,5,2),(46,7,2),(48,10,4),(52,8,4),(56,7,4),(60,3,2),(62,2,2)],1.02)
 for first in (12,44):
    shift(first,.93,.95,8)
    for j,root in enumerate([3,10,0,8,3,10,5,7]):
        b=j+first
        ch=(0,7,12,15 if root in (0,5) else 16)
        pad(b,root,ch,g=.85)
        phrase(b,[(0,root,6),(6,root,6),(12,root,-2),(14,root,-2)])
        kit(b,(0,2,6,8,10,14),(4,12),2,'r',j%2==0,1 if j==3 else 2 if j==7 else 0)
    melody(first,[(0,3,6,0,-3),(6,7,2),(8,10,8),(16,14,6),(22,12,3),(25,10,7),(32,12,12,2),(44,12,4),(48,8,6),(54,7,2),(56,3,8)],1.14)
    melody(first+4,[(0,15,6),(6,14,2),(8,10,8),(16,14,6),(22,17,4),(26,14,6),(32,12,6),(38,10,2),(40,8,6),(46,5,2),(48,7,8),(56,11,8)],1.13)
    if first==44:
        melody(first+4,[(0,10,6),(6,10,2),(8,7,8),(16,10,6),(22,14,4),(26,10,6),(32,8,6),(38,7,2),(40,5,6),(46,2,2),(48,2,8),(56,7,8)],.73,pan=.53)
 shift(28,1.1,1.1)
 for j,root in enumerate([0,0,8,10,0,0,8,7]):
    b=28+j
    pad(b,root,(0,7,12,15 if root==0 else 16),g=1.26)
    harp(b,[root,root+7,root+12,root+15 if root==0 else root+16,root+7,root+12,root+7,root+12],g=.77)
    phrase(b,[(0,root,5),(6,root,3),(10,root,5)],g=j>=4)
    kit(b,(0,6,10),(8,),2,'h',j in [0,4],2 if j==7 else 0,g=.88 if j<4 else 1)
 melody(30,[(0,8,9,0,-2),(10,7,2),(12,3,4),(16,5,6),(22,7,2),(24,10,8),(32,12,10,2),(42,12,4),(46,10,2),(48,7,5),(54,10,2),(56,12,8)],1.03)
 melody(34,[(0,15,6),(6,14,2),(8,12,8),(16,11,4),(20,7,4),(24,11,8)],1.03)
 shift(36,1,.76)
 for j,root in enumerate([0,0,8,10,0,3,5,7]):
    b=36+j
    phrase(b,[(0,root,2),(2,root,-1),(3,root,-1),(4,root,-2),(6,root,-2),(8,root,4),(12,root,-2),(14,root,-2)])
    kit(b,(0,2,3,6,8,10,11,14),(4,12),2,'o',j%2==0,1 if j==3 else 4 if j==7 else 0)
 melody(36,[(0,12,8,2),(8,12,2),(10,10,2),(12,7,4),(16,10,2),(18,12,2),(20,15,4),(24,14,4),(28,12,4),(32,15,6),(38,17,2),(40,19,8,1),(48,17,6),(54,15,2),(56,14,4),(60,10,4)],1.13)
 melody(40,[(0,12,2),(2,14,2),(4,15,2),(6,17,2),(8,19,6),(14,15,2),(16,19,2),(18,17,2),(20,15,4),(24,14,2),(26,12,2),(28,10,4),(32,8,6),(38,7,2),(40,5,4),(44,8,4),(48,7,8),(56,11,7)],1.1)
 for j,root in enumerate([8,10,7,7]):
    b=60+j
    phrase(b,[(0,root,6),(6,root,6),(12,root,4)] if j!=3 else [(0,root,4),(6,root,3)])
    kit(b,(0,3,6,10,12,14),(4,12),2,'o',True,2 if j==2 else 0,stop=9 if j==3 else 16)
 melody(60,[(0,15,8),(8,12,8),(16,14,6),(22,17,2),(24,14,8),(32,11,6),(38,7,2),(40,11,8),(48,14,5),(54,11,3)],1.09)
 song.riser(64*16,8,.95)
