"""Original 32-second LUMI menu score; additive synthesis only, no samples."""
from pathlib import Path
import tempfile, subprocess
import numpy as np
from scipy.io.wavfile import write
from scipy.signal import butter, sosfilt

FS = 44100
DURATION = 32
N = FS * DURATION
T = np.arange(N) / FS
RNG = np.random.default_rng(2026122903)
OUT = np.zeros((N, 2), dtype=np.float64)
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def note(at, midi, level, pan=0, bell=False):
    d = (T - at) % DURATION
    f = hz(midi)
    if bell:
        env = (1 - np.exp(-d / .025)) * np.exp(-d / 2.3)
        tone = np.sin(2*np.pi*f*d) + .21*np.sin(2*np.pi*f*2.013*d)*np.exp(-d/.8) + .09*np.sin(2*np.pi*f*3.49*d)*np.exp(-d/.4)
    else:
        env = (1 - np.exp(-d/.023)) * np.exp(-d / 1.65)
        # A soft felt-piano approximation: rapidly damping upper partials with
        # tiny detuning and an unobtrusive rounded attack.
        tone = sum(a * np.sin(2*np.pi*f*k*(1+.00017*k*k)*d) * np.exp(-d*(k-1)/1.7)
            for k, a in [(1,.78),(2,.18),(3,.085),(4,.035)])
        tone += .07*np.sin(2*np.pi*f*1.0018*d)
    signal = tone * env * level
    OUT[:,0] += signal * np.sqrt((1-pan)/2)
    OUT[:,1] += signal * np.sqrt((1+pan)/2)
# Original harmonic landscape in D minor; wide voicings avoid a dense or
# dramatic soundtrack. A bright raised fourth over the second harmony adds
# a small otherworldly glimmer. Chord tails overlap smoothly around the loop.
CHORDS = [[38,45,50,53,57,64],[34,41,46,53,57,64],[41,48,53,57,60,67],[36,43,48,55,62,65]]
for i, chord in enumerate(CHORDS):
    d = (T - i*8) % DURATION
    envelope = np.sin(np.pi * np.clip(d/12,0,1))**2
    envelope[d>=12] = 0
    for j,m in enumerate(chord):
        f=hz(m); phase=RNG.uniform(0,2*np.pi)
        level=.016 if j<2 else .009
        left=np.sin(2*np.pi*f*T+phase+.14*np.sin(2*np.pi*.17*T))
        right=np.sin(2*np.pi*f*1.00055*T+phase+.15*np.sin(2*np.pi*.21*T))
        OUT[:,0]+=level*envelope*left
        OUT[:,1]+=level*envelope*right
# An intentionally sparse, newly composed motif, with varied answers rather
# than a repetitive arpeggio. All pitch and timing choices are authored here.
for at,m,level,pan in [
    (.7,62,.075,-.18),(2.9,69,.063,.12),(5.4,64,.058,-.12),
    (8.55,58,.075,-.2),(11.25,65,.062,.1),(13.7,69,.055,.14),
    (16.6,65,.069,-.16),(19.15,72,.058,.22),(22.2,67,.053,-.08),
    (24.55,60,.072,-.2),(27.5,65,.06,.12),(29.85,62,.048,-.1)
]: note(at,m,level,pan)
for at,m,pan in [(3.9,81,.32),(12.3,76,-.28),(20.2,84,.25),(29.0,74,-.24)]:
    note(at,m,.018,pan,True)
# Soft stereo diffusion, circular so reverberation flows across the loop.
dry=OUT.copy()
for delay, gain, swap in [(0.117,.12,True),(0.239,.091,False),(0.421,.073,True),(0.683,.051,False),(1.037,.031,True)]:
    OUT += np.roll(dry[:,::-1] if swap else dry,int(delay*FS),axis=0)*gain
OUT = sosfilt(butter(2,[45,6200],btype='bandpass',fs=FS,output='sos'),OUT,axis=0)
# Very short equal-zero seam prevents click in Web Audio buffer looping.
fade = int(.09*FS); w=np.linspace(0,1,fade)**2
OUT[:fade]*=w[:,None]; OUT[-fade:]*=w[::-1,None]
OUT *= .62 / (np.max(np.abs(OUT))+1e-12)
path=Path(__file__).resolve().parents[1]/'public/assets/audio/music/home.m4a'
path.parent.mkdir(parents=True,exist_ok=True)
with tempfile.NamedTemporaryFile(suffix='.wav') as f:
    write(f.name,FS,np.int16(OUT*32767))
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',f.name,'-c:a','aac','-b:a','80k','-movflags','+faststart',str(path)],check=True)
print(path.name,len(OUT)/FS,path.stat().st_size)
