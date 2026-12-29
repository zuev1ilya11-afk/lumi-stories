"""Original procedural score and scene ambience. No samples or external songs."""
from pathlib import Path
import subprocess,tempfile
import numpy as np
from scipy.signal import butter,sosfilt
from scipy.io.wavfile import write

FS=44100
ROOT=Path(__file__).resolve().parents[1]/'public/assets/audio'
RNG=np.random.default_rng(20261229)

def sec(t):return np.arange(int(t*FS))/FS
def hz(n):return 440*2**((n-69)/12)
def filtered(n,low,high):
 return sosfilt(butter(3,[low,high],btype='bandpass',fs=FS,output='sos'),RNG.standard_normal(n))
def smooth_loop(x,fade=.25):
 n=min(int(fade*FS),len(x)//4);w=np.linspace(0,1,n);w=w*w*(3-2*w)
 # Equal endpoint at zero with a very short soft seam; long music phrase has cyclic chords.
 x[:n]*=w[:,None] if x.ndim==2 else w;x[-n:]*=w[::-1,None] if x.ndim==2 else w[::-1]
 return x

def export(path,x,peak=.76,kbps=72):
 x=np.asarray(x);x=x/(np.max(np.abs(x))+1e-12)*peak
 path=ROOT/path;path.parent.mkdir(parents=True,exist_ok=True)
 with tempfile.NamedTemporaryFile(suffix='.wav') as f:
  write(f.name,FS,np.int16(x*32767));subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',f.name,'-c:a','aac','-b:a',f'{kbps}k','-movflags','+faststart',str(path)],check=True)
 print(path.name,'seconds',round(len(x)/FS,2),'bytes',path.stat().st_size)

def score(name,chords,seed,style):
 rng=np.random.default_rng(seed);T=24;t=sec(T);out=np.zeros((len(t),2));slot=6
 # Circular kernels sustain across chord changes at a slow 10-second decay.
 for i,ch in enumerate(chords):
  dt=(t-i*slot)%T;env=np.sin(np.pi*np.clip(dt/10,0,1))**2;env[dt>=10]=0
  for j,m in enumerate(ch):
   f=hz(m);ph=rng.uniform(0,2*np.pi);pan=.23*np.sin(j*1.6+i*.6)
   left=np.sin(2*np.pi*f*t+ph+.15*np.sin(2*np.pi*.17*t))
   right=np.sin(2*np.pi*f*1.0008*t+ph+.18*np.sin(2*np.pi*.19*t))
   timbre=0.25 if style=='neon' else .12
   left+=timbre*np.sin(2*np.pi*f*2*t+ph);right+=timbre*np.sin(2*np.pi*f*2.002*t+ph)
   amp=(.040 if j==0 else .024)*env
   out[:,0]+=amp*left*(1-pan);out[:,1]+=amp*right*(1+pan)
  # The intentionally sparse bell tones are original compositional material, not borrowed hooks.
  for offset,m in [(1.15,ch[-1]+12),(4.1,ch[1]+24)]:
   d=(t-(i*slot+offset))%T;env2=(1-np.exp(-d/.035))*np.exp(-d/1.1);env2[d>5]=0
   g=hz(m);p=np.sin(2*np.pi*g*d)+.18*np.sin(2*np.pi*2.01*g*d)
   out[:,0]+=env2*p*.008;out[:,1]+=env2*p*.007
 if style=='neon':
  pulse=.65+.35*np.sin(2*np.pi*1.5*t)**2;out*=pulse[:,None]
 if style=='memory':out*= (.92+.08*np.sin(2*np.pi*t/8))[:,None]
 export(Path('music')/f'{name}.m4a',smooth_loop(out,.22),peak=.67,kbps=80)

score('last-online',[[45,52,55,59,64],[41,48,53,57,60],[48,55,59,62,64],[43,50,53,57,62]],31,'city')
score('black-roses',[[38,45,50,53,57],[34,41,46,50,53],[43,50,55,58,62],[36,43,48,51,55]],32,'gothic')
score('memory',[[42,49,54,57,61],[46,53,58,61,65],[37,44,49,54,56],[39,46,51,54,61]],33,'memory')
score('midnight',[[40,47,52,55,59],[36,43,48,52,55],[45,52,57,60,64],[38,45,50,54,57]],34,'neon')

def ambience(kind):
 t=sec(12);n=len(t);left=filtered(n,70,2600);right=filtered(n,80,2400)
 if kind=='rain':
  left=filtered(n,450,12500)*.52+filtered(n,90,600)*.28;right=filtered(n,500,11800)*.52+filtered(n,100,650)*.28
  for at in RNG.uniform(0,11.8,73):
   s=int(at*FS);m=min(int(.035*FS),n-s);d=np.arange(m)/FS;droplet=RNG.standard_normal(m)*np.exp(-d/.008)*.11;left[s:s+m]+=droplet;right[s:s+m]+=droplet*.62
 elif kind=='city':
  left=filtered(n,35,350)*(.4+.25*np.sin(2*np.pi*t/12));right=filtered(n,45,430)*(.42+.2*np.cos(2*np.pi*t/12))
  left+=np.sin(2*np.pi*73*t)*.018*(1+np.sin(2*np.pi*t/6));right+=np.sin(2*np.pi*79*t)*.016*(1+np.cos(2*np.pi*t/6))
 elif kind=='club':
  kick=np.exp(-((t%(60/100))/.065))*np.sin(2*np.pi*48*t);left=kick*.16+filtered(n,70,330)*.11;right=kick*.15+filtered(n,70,350)*.11
 elif kind=='lab':
  hum=np.sin(2*np.pi*67*t)+.18*np.sin(2*np.pi*134*t);left=hum*.05+filtered(n,100,850)*.12;right=hum*.048+filtered(n,110,880)*.11
 elif kind in ('hall','wind'):
  a= .38+.24*np.sin(2*np.pi*t/6);left=filtered(n,90,900)*a;right=filtered(n,110,1000)*np.roll(a,int(FS*.8));
 export(Path('ambience')/f'{kind}.m4a',smooth_loop(np.column_stack([left,right]),.18),peak=.53,kbps=56)
for kind in ['rain','city','club','lab','hall','wind']:ambience(kind)
t=sec(1.0);buf=np.zeros(len(t));
for at in [.03,.12,.20,.32,.41,.54,.67,.78,.86]:
 i=int(at*FS);m=int(.035*FS);d=np.arange(m)/FS;buf[i:i+m]+=filtered(m,800,5500)*np.exp(-d/.007)*.7+np.sin(2*np.pi*680*d)*np.exp(-d/.009)*.05
export(Path('effects/typing.m4a'),smooth_loop(buf,.01),peak=.42,kbps=48)
t=sec(.9);b=filtered(len(t),80,850)*np.sin(np.pi*np.clip(t/.75,0,1))**2*.16+np.sin(2*np.pi*(98*t-30*t*t))*np.exp(-t*5)*.11
export(Path('effects/door.m4a'),smooth_loop(b,.02),peak=.52,kbps=48)
