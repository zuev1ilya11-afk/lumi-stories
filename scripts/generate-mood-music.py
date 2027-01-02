"""Two original procedural narrative underscoring loops, no existing music or samples.
Sparse score made for LUMI; the existing main and home scores are not changed.
"""
from pathlib import Path
import tempfile,subprocess
import numpy as np
from scipy.io.wavfile import write
FS=44100
ROOT=Path(__file__).resolve().parents[1]/'public/assets/audio/music'
def hz(m): return 440*2**((m-69)/12)
def build(name,chords,length,slot,mystery):
 t=np.arange(int(length*FS))/FS;out=np.zeros((len(t),2));rng=np.random.default_rng(413 if mystery else 527)
 def add(d,x,pan,amp):out[:,0]+=x*amp*(1-pan);out[:,1]+=x*amp*(1+pan)
 def note(on,m,amp,decay,pan,color):
  d=(t-on)%length;f=hz(m);env=(1-np.exp(-d/.028))*np.exp(-d/decay);env[d>decay*5]=0
  w=np.sin(2*np.pi*f*d)+color*.23*np.sin(2*np.pi*f*2*d)+color*.085*np.sin(2*np.pi*f*3.003*d)
  add(d,w*env,pan,amp)
 for i,ch in enumerate(chords):
  # Voices sustain across changes, with overlapping circular envelopes.
  d=(t-i*slot)%length;env=np.sin(np.pi*np.clip(d/(slot+3),0,1))**2;env[d>=slot+3]=0
  for j,m in enumerate(ch[:4]):
   f=hz(m);phase=rng.uniform(-np.pi,np.pi)
   sig=np.sin(2*np.pi*f*d+phase+.09*np.sin(2*np.pi*.16*d))+.10*np.sin(2*np.pi*f*2*d+phase)
   add(d,sig*env,.16*np.sin(j*1.7),.018 if j else .023)
  if mystery:
   # Irregular muted pulse with space between each new clue; no stingers.
   offsets=[.25,1.17,2.38,4.02,5.0,6.6]
   tones=[ch[0],ch[0]+12,ch[1],ch[0],ch[2],ch[1]]
   for k,(off,m) in enumerate(zip(offsets,tones)):
    note(i*slot+off,m,.034 if k in (0,3) else .018,.26 if k in (0,3) else .42,(-1)**k*.09,.95)
   # Two different high motifs over a deliberate pause, not repeated ostinato.
   high=[[ch[3]+12,ch[2]+12],[ch[2]+12,ch[4]],[ch[4],ch[3]+12],[ch[2]+12,ch[1]+24]][i]
   for off,m in zip([3.06,7.13],high):note(i*slot+off,m,.010,.85,.25*(-1)**i,.40)
  else:
   # A human-scale, asymmetric broken voicing with a few bright answer tones.
   offsets=[.30,1.36,2.12,3.95,5.42,7.28,8.18]
   tones=[[ch[0]+12,ch[2],ch[3],ch[4],ch[2],ch[3]+12,ch[4]],
          [ch[1],ch[3],ch[4],ch[2]+12,ch[3],ch[1]+12,ch[2]],
          [ch[0]+12,ch[3],ch[1]+12,ch[4],ch[2]+12,ch[3],ch[4]],
          [ch[1],ch[2],ch[4],ch[3],ch[2]+12,ch[4],ch[3]]][i]
   for j,(off,m) in enumerate(zip(offsets,tones)):note(i*slot+off,m,.022 if j in (0,3,5) else .014,1.05,.25*np.sin(j*1.6+i),.6)
 # Circular note envelopes already bridge the phrase; a 30ms matched seam
 # removes codec edge noise without an audible beat-length pause.
 n=int(.030*FS);w=np.linspace(0,1,n);w=w*w*(3-2*w)
 out[:n]*=w[:,None];out[-n:]*=w[::-1,None]
 out=out/(np.max(np.abs(out))+1e-12)*(.59 if mystery else .57)
 path=ROOT/f'{name}.m4a'
 with tempfile.NamedTemporaryFile(suffix='.wav') as f:
  write(f.name,FS,np.int16(out*32767));subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',f.name,'-c:a','aac','-b:a','80k','-movflags','+faststart',str(path)],check=True)
 print(path.name,length,path.stat().st_size)
build('mood-mystery',[[39,46,54,58,65],[42,49,53,60,66],[36,43,51,55,62],[44,51,55,61,67]],32,8,True)
build('mood-warm',[[47,54,58,61,66],[45,52,57,61,64],[50,57,61,64,69],[43,50,54,59,65]],36,9,False)
