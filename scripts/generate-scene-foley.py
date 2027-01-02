"""Original, non-musical foley for LUMI; no external samples or recordings."""
from pathlib import Path
import tempfile, subprocess
import numpy as np
from scipy.signal import butter,sosfilt
from scipy.io.wavfile import write
FS=44100
ROOT=Path(__file__).resolve().parents[1]/'public/assets/audio'
rng=np.random.default_rng(20261230)
def sec(t): return np.arange(int(t*FS))/FS
def filtered(n,lo,hi): return sosfilt(butter(3,[lo,hi],btype='bandpass',fs=FS,output='sos'),rng.standard_normal(n))
def stereo(x): return np.column_stack((x,x))
def pan_event(buf,a,at,pan=0):
 i=int(at*FS); n=min(len(a),len(buf)-i)
 if n>0: buf[i:i+n,0]+=a[:n]*(1-pan)*.7;buf[i:i+n,1]+=a[:n]*(1+pan)*.7
def export(path,x,peak=.58,kbps=72,fade=.10):
 x=np.asarray(x);m=min(int(fade*FS),len(x)//4);w=np.linspace(0,1,m)**2
 x[:m]*=w[:,None] if x.ndim==2 else w;x[-m:]*=w[::-1,None] if x.ndim==2 else w[::-1]
 x=x/(np.max(np.abs(x))+1e-12)*peak
 with tempfile.NamedTemporaryFile(suffix='.wav') as f:
  write(f.name,FS,np.int16(x*32767))
  subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',f.name,'-c:a','aac','-b:a',f'{kbps}k','-movflags','+faststart',str(ROOT/path)],check=True)
 print(path,round(len(x)/FS,1),(ROOT/path).stat().st_size)
# Different stereo recordings of natural rain textures: rolling runoff, drops
# striking a window and isolated small splashes. Randomness is reproducible.
t=sec(16);n=len(t)
rain=np.column_stack([filtered(n,300,11000)*.17+filtered(n,90,900)*.16,filtered(n,380,10000)*.17+filtered(n,110,1100)*.16])
for at in rng.uniform(.03,15.95,850):
 d=sec(rng.uniform(.012,.065));f=rng.uniform(1400,4800)
 a=(.15*np.sin(2*np.pi*f*d)*np.exp(-d/.006)+filtered(len(d),700,8500)*np.exp(-d/.010))*rng.uniform(.018,.13)
 pan_event(rain,a,at,rng.uniform(-.95,.95))
rain*= (.88+.10*np.sin(2*np.pi*t/8)+.02*np.sin(2*np.pi*t/2.5))[:,None]
export('ambience/rain-v2.m4a',rain,.62,80,.12)
# Cafe: distant diffuse room noise and occasional porcelain/rustling events.
# No synthesized speech, melody, identifiable dialogue or song.
t=sec(18);n=len(t)
cafe=np.column_stack([filtered(n,110,1900)*.095,filtered(n,130,2200)*.095])
for at in rng.uniform(.3,17.4,26):
 d=sec(rng.uniform(.06,.18));freq=rng.uniform(1200,3800)
 a=filtered(len(d),750,7000)*np.exp(-d/.045)*.065+np.sin(2*np.pi*freq*d)*np.exp(-d/.018)*.045
 pan_event(cafe,a,at,rng.uniform(-.65,.65))
export('ambience/cafe.m4a',cafe,.60,72)
# Tram: rail wheels and air movement, variable speed/click spacing.
t=sec(16);n=len(t);var=.85+.15*np.sin(2*np.pi*t/8)
tram=np.column_stack([filtered(n,45,550)*.19,filtered(n,55,650)*.18])*var[:,None]
tram+=stereo(np.sin(2*np.pi*(37*t+2*np.sin(t*.30)))*.035+np.sin(2*np.pi*78*t)*.018)
at=.13
while at<15.9:
 d=sec(.085);a=filtered(len(d),110,1700)*np.exp(-d/.021)*.24
 pan_event(tram,a,at,rng.uniform(-.35,.35));at+=rng.uniform(.39,.55)
export('ambience/tram.m4a',tram,.60,72)
# Cinema: very light projector ventilation and chairs/fabric; no film audio.
t=sec(18);n=len(t)
cinema=np.column_stack([filtered(n,75,850)*.12,filtered(n,95,960)*.12])
cinema+=stereo(np.sin(2*np.pi*74*t)*.013+np.sin(2*np.pi*120*t)*.010)
for at in [2.2,6.6,12.4,15.5]:
 d=sec(.65);a=filtered(len(d),125,2400)*np.sin(np.pi*d/.65)**2*.038
 pan_event(cinema,a,at,rng.uniform(-.7,.7))
export('ambience/cinema.m4a',cinema,.55,64)
# Quiet indoor room tone, no distracting recurring events.
t=sec(16);n=len(t)
room=np.column_stack([filtered(n,80,540)*.13,filtered(n,95,580)*.13])
room+=stereo(np.sin(2*np.pi*55*t)*.014)
export('ambience/room.m4a',room,.50,56)
# Phone vibration on tabletop with two short mechanical pulses (not a tune).
t=sec(.96);phone=np.zeros(len(t))
for at in [.045,.35]:
 d=sec(.18);i=int(at*FS)
 phone[i:i+len(d)]+=(np.sin(2*np.pi*112*d)+.32*np.sin(2*np.pi*229*d)+filtered(len(d),75,820)*.21)*np.sin(np.pi*d/.18)**2
export('effects/phone.m4a',phone,.63,48,.01)
# The first Gothic bedroom has a nearby fireplace and rain outside the real
# window. Crackling embers and a distant rainfall share one environmental bed.
t=sec(18);n=len(t)
fire=np.column_stack([filtered(n,180,5200)*.06+filtered(n,120,700)*.055,
                      filtered(n,220,5000)*.05+filtered(n,130,800)*.055])
for at in rng.uniform(.1,17.8,130):
 d=sec(rng.uniform(.012,.065));crack=filtered(len(d),750,7000)*np.exp(-d/.009)*rng.uniform(.09,.24)
 pan_event(fire,crack,at,rng.uniform(-.6,.6))
export('ambience/fireplace.m4a',fire,.62,72)
# Distant glass breaking below the bedroom: one short, diffuse Foley event.
t=sec(1.05);glass=np.zeros(len(t))
for at in [0.02,.054,.093,.145,.22,.33,.41]:
 d=sec(.16);i=int(at*FS);g=rng.uniform(1800,4100)
 a=filtered(len(d),1000,9500)*np.exp(-d/.022)*.1+np.sin(2*np.pi*g*d)*np.exp(-d/.035)*.045
 glass[i:i+len(d)]+=a
export('effects/glass.m4a',glass,.56,56,.008)
