"""Original 120 bpm cue for Speakwell. All events in seconds."""
import numpy as np, wave
sr=48000
mix=np.zeros((55*sr,2))
rng=np.random.default_rng(41)
def add(start,y,pan=0):
 i=round(sr*start)
 if i>=len(mix):return
 n=min(len(y),len(mix)-i)
 mix[i:i+n]+=y[:n,None]*np.sqrt([1-pan,1+pan])
def tone(at,note,gain,length,pan=0,soft=False):
 f=440*2**((note-69)/12)
 t=np.arange(round(sr*length))/sr
 w=t*2*np.pi*f
 y=(np.sin(w)+.32*np.sin(w*2.003)*np.exp(-5*t)+.13*np.sin(w*3.01)*np.exp(-9*t))
 y*=gain*(1-np.exp(-t*(7 if soft else 230)))*np.exp(-t*(2.1 if soft else 4.4)/length)*np.minimum(1,(length-t)*12)
 add(at,y,pan)
 if note>55:
  for k in range(1,4):add(at+.375*k,y*.23**k,-pan)
def air(at,d,gain,sweep=False):
 t=np.arange(round(sr*d))/sr
 n=rng.normal(size=len(t))
 if sweep:y=np.convolve(n,np.ones(23)/23,'same')*np.sin(t/d*np.pi)**3
 else:y=np.diff(n,prepend=0)*np.exp(-t*7/d)
 add(at,y*gain)
chords=[[38,45,54,57,61,64],[42,49,57,61,64,68],[33,40,52,56,59,61],[40,47,54,56,59,64]]
for bar in range(26):
 a=bar*2
 c=chords[bar%4]
 g=.45 if 17<=a<24 or 43<=a<49 else 1
 for j,n in enumerate(c[1:]):tone(a+.019*j,n,.054*g,3.45,(j-2)*.29,True)
 for j in range(8):
  s=a+j*.25
  if s>=49:break
  if j in [0,3,6] or (j in [2,5,7] and 9<s<43):
   tone(s,c[[3,4,5,4,2,3,5,4][j]]+12,.093*g*(1 if j%2==0 else .62),1.24,.45*np.sin(j+bar))
  if 5<=s<43:
   if j in (0,3,4,7):tone(s,c[0]+(12 if j==7 else 0),.21*g,.64)
   if j%2==1:air(s,.087,.018*g)
   if j in [2,6]:air(s,.165,.047*g)
   if j in [0,4] or j==6 and s>24:
    t=np.arange(14400)/sr
    add(s,.37*g*np.sin(2*np.pi*(49*t+2.3*(1-np.exp(-39*t))))*np.exp(-14*t))
for s in [4.77,8.2,10,17,24,26.2,27.27,28.34,30,34,43,49,50]:
 air(s-.53,.72,.17,True)
for s in [11+1/3]+[35+1/15+i*4/3 for i in range(6)]:
 air(s,.045,.118)
 tone(s,84,.133,.12)
 tone(s+.04,76,.1,.14)
for i,s in enumerate([5,8.2,24,26.2,27.27,28.34,30,43,44.7,46.3,49.8,50.75,51.4,52.5]):
 tone(s,[81,76,73,76,81,85,83,76,80,83,73,76,80,81][i],.138,1.8)
for j,n in enumerate([33,45,52,56,59,61,69]):
 tone(50.76+.056*j,n,.12,4.1,.12*(j-3),True)
mix[-sr*2:]*=np.linspace(1,0,sr*2)[:,None]**1.4
with wave.open('public/score.wav','wb') as w:
 w.setparams((2,2,sr,0,'NONE','NONE'))
 w.writeframes((np.tanh(mix*1.72)*29900).astype('<i2').tobytes())
