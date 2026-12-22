from album import *
def encode(x,path,i=-1):
    cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-f','f32le','-ar',str(sr),'-ac','2','-i','-','-codec:a','libmp3lame','-b:a','192k','-metadata','album=Riftburn — Original Game Soundtrack','-metadata','artist=DFE','-metadata','genre=Industrial Metal','-metadata','title='+(titles[i] if i>=0 else 'Riftburn — Full Score'),'-metadata','track='+str(i+1 if i>=0 else 1)]
    if i<0:cmd+=['-metadata','comment='+' / '.join(titles)]
    subprocess.run(cmd+[str(path)],input=x.tobytes(),check=True)
for i in map(int,sys.argv[1:]):
    t=time.time()
    print('Rendering',titles[i],flush=True)
    x=perform(i)
    np.save(str(i),x)
    encode(x,out/(str(i)+'.mp3'),i)
    print('Seconds elapsed',time.time()-t,flush=True)
