# fallen leaves, seen from above: a tile 3 m wide. Drawn here from nothing (no photo, no one's asset).
import numpy as np
from pathlib import Path
ROOT=str(Path(__file__).resolve().parent.parent)
from PIL import Image
rng=np.random.default_rng(7); N=1536
alb=np.zeros((N,N,3),np.float32); alb[:]=np.array([58,38,26])/255
alb*= (0.8+0.4*rng.random((N,N,1)))
nrm=np.zeros((N,N,2),np.float32); hgt=np.zeros((N,N),np.float32)
pal=np.array([[150,62,30],[128,48,28],[172,84,38],[186,112,52],[196,140,74],[142,92,54],[104,58,36],[165,70,30],[120,38,26],[205,160,92],[134,82,48],[92,56,40]],np.float32)/255
def maple(t):
    a=np.abs(np.cos(t*2.5))**0.6*0.42+0.46*(0.5+0.5*np.cos(t))+0.18
    return a*(1+0.07*np.cos(t*17))
def oval(t): return 0.36/np.sqrt((np.cos(t)*0.40)**2+(np.sin(t)*1.0)**2)*1.0
def beech(t): return 0.42/np.sqrt((np.cos(t)*0.46)**2+(np.sin(t)*0.95)**2)*(1+0.03*np.cos(t*24))
for i in range(7600):
    lay=i/7600; s=(14+16*rng.random())*N/1024*(1.0 if rng.random()<.8 else .7); k=rng.random(); f=maple if k<.5 else (oval if k<.75 else beech)
    cx,cy,rot=rng.random()*N,rng.random()*N,rng.random()*6.283; w=int(s*1.7)+3
    ys,xs=np.mgrid[-w:w+1,-w:w+1].astype(np.float32); X=(xs+int(cx)-cx)/s; Y=(ys+int(cy)-cy)/s
    c,sn=np.cos(rot),np.sin(rot); x=X*c+Y*sn; y=-X*sn+Y*c; r=np.hypot(x,y); t=np.arctan2(y,x); e=(f(t)-r)*s
    m=np.clip(e+.5,0,1); sh=np.clip(1+e/(s*.22),0,1)*.42
    ix=(xs.astype(int)+int(cx))%N; iy=(ys.astype(int)+int(cy))%N
    # what it lies on is shaded round it
    oy=(iy+int(s*.10))%N; alb[oy,ix]*=(1-sh*(.55))[...,None]
    base=pal[rng.integers(len(pal))]*(.82+.36*rng.random()); 
    vein=np.exp(-(y*s/1.1)**2)*(x>-.9)
    if f is maple:
        for a in (0.62,-0.62,1.3,-1.3): vein=np.maximum(vein,np.exp(-((np.cos(a)*y-np.sin(a)*x)*s/1.0)**2)*((np.cos(a)*x+np.sin(a)*y)>0)*.8)
    else: vein=np.maximum(vein,.35*np.clip(np.cos((x*1.0-np.abs(y)*.9)*26)-.6,0,1)*2)
    tx,ty=rng.normal(0,.28,2); cu=rng.normal(.5,.5)
    nx=tx+cu*x*.7; ny=ty+cu*y*.7; nX=nx*c-ny*sn; nY=nx*sn+ny*c
    mott=1+.10*np.sin(x*9+rng.random()*6)*np.sin(y*11)+.06*rng.standard_normal(x.shape)
    col=base[None,None]*(mott*(1-.22*vein*(1 if rng.random()<.5 else -1))*(1-.18*np.clip(r,0,1.2)*rng.random()))[...,None]
    q=m[...,None]; alb[iy,ix]=alb[iy,ix]*(1-q)+col*q
    nrm[iy,ix]=nrm[iy,ix]*(1-q)+np.stack([nX,nY],-1)*q; hgt[iy,ix]=hgt[iy,ix]*(1-m)+(lay*.7+.3*(cu*r*r*.3+.4))*m
im=lambda a:Image.fromarray(np.clip(a*255+.5,0,255).astype(np.uint8))
A=im(alb).resize((1024,1024),Image.LANCZOS); A.save(ROOT+'/public/assets/textures/roll/litter.webp',quality=82,method=6)
n=np.dstack([nrm[...,0]*.5+.5,nrm[...,1]*.5+.5,hgt]); B=im(n).resize((1024,1024),Image.LANCZOS); B.save(ROOT+'/public/assets/textures/roll/litter-n.webp',quality=78,method=6)
print(np.array(A).reshape(-1,3).mean(0))
