from album import *
# A held tonic power chord with a rising guitar, low impact and room tail
def coda():
 seed(52)
 score=Song(174,5)
 score.hit(0,'k')
 score.hit(0,'c',1.1,-.33)
 score.hit(0,'l',.72)
 score.hit(.31,'c',.85,.42)
 score.riff(0,40,24,False,vol=1.23)
 score.solo(0,76,22,vol=.9,slide=-3)
 score.solo(0,71,21,vol=.74,pan=.45)
 score.blast(0,1.28)
 score.pad(0,[40,52,59,64,67],36,1.1)
 for j,k in enumerate([64,71,76,79,83,88]):
    score.note(8+3*j,k,.81,pan=.43 if j%2 else -.43)
 x=score.mix()
 x=x[:N(5.9)]
 x*=np.clip((5.82-T(5.9))/3.8,0.,1.)[:,None]
 return x
segments=[np.load(f'{i}.npy') for i in range(5)]
segments[0]*=.922
segments[3]=np.concatenate([segments[3],coda()])
segments=[segments[4],*segments[:4]]
titles=['First Strike',*titles]
album=np.concatenate(segments)*.953
outdir=Path('.')
with open('cue.txt','w') as fp:
 print(';FFMETADATA1\ntitle=Riftburn — Full Score\nalbum=Riftburn — Original Game Soundtrack\nartist=DFE\nalbum_artist=DFE\ngenre=Industrial Metal\ncomment=First Strike / Dead Air / Afterburn / Cold Iron / Redline',file=fp)
 start=0
 for title,part in zip(titles,segments):
    stop=start+len(part)
    print(f'[CHAPTER]\nTIMEBASE=1/{sr}\nSTART={start}\nEND={stop}\ntitle={title}',file=fp)
    start=stop
cmd=['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(sr),'-ac','2','-i','-','-i','cue.txt','-map','0:a','-map_metadata','1','-map_chapters','1','-codec:a','libmp3lame','-b:a','256k',str(outdir/'Riftburn-OST.mp3')]
subprocess.run(cmd,input=album.tobytes(),check=True)
