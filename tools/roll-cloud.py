# great heaped clouds as solid shapes: spheres budding on spheres, the skin taken off them, thinned, and at each corner how
# much light gets there from every side (the open air it sees through the rest of the cloud), as four numbers.
import numpy as np, sys, struct
from pathlib import Path
ROOT=str(Path(__file__).resolve().parent.parent)
from scipy import ndimage as nd
from skimage import measure
import fast_simplification as fs
def make(seed, trunk, tris, vox=0.0092):
    rng=np.random.default_rng(seed)
    S=[]
    def bud(c,r,lv):
        S.append((*c,r))
        if lv==0: return
        n=[0,8,12,16][lv]
        for _ in range(n):
            d=rng.normal(size=3); d[1]=d[1]*.8+.45; d/=np.linalg.norm(d); q=r*(rng.uniform(.30,.58) if lv>1 else rng.uniform(.34,.5))
            bud(c+d*(r*rng.uniform(.72,.92)),q,lv-1)
    for (x,y,z,r) in trunk: bud(np.array([x,y,z],float),r,2)
    S=np.array(S); lo=(S[:,:3]-S[:,3:]).min(0)-.06; hi=(S[:,:3]+S[:,3:]).max(0)+.06; lo[1]=max(lo[1],-.12)
    dim=np.ceil((hi-lo)/vox).astype(int); F=np.full(dim,9.,np.float32)
    for x,y,z,r in S:
        a=np.maximum(((np.array([x,y,z])-r*1.5-lo)/vox).astype(int),0); b=np.minimum(((np.array([x,y,z])+r*1.5-lo)/vox).astype(int)+2,dim)
        if (b<=a).any(): continue
        g=np.ogrid[a[0]:b[0],a[1]:b[1],a[2]:b[2]]; p=[g[i]*vox+lo[i] for i in range(3)]
        d=np.sqrt((p[0]-x)**2+(p[1]-y)**2+(p[2]-z)**2)-r; t=F[a[0]:b[0],a[1]:b[1],a[2]:b[2]]
        k=r*.06; h=np.clip(.5+.5*(t-d)/k,0,1); np.copyto(t,t*(1-h)+d*h-k*h*(1-h))
    # the finest curls: worked in as noise of three sizes, rounded outward
    def noise(cell,amp):
        n=np.maximum((np.array(dim)*vox/cell).astype(int)+4,4); q=rng.random(n).astype(np.float32); co=np.meshgrid(*[np.arange(dim[i])*vox/cell+1 for i in range(3)],indexing='ij',sparse=False)
        v=nd.map_coordinates(q,co,order=2,mode='nearest'); return -amp*(1-np.abs(v*2-1)*1.9)
    # rounded lumps with creases between them, each size on the last
    def lumps(cell,amp):
        n=int(np.prod(np.array(dim)*vox/cell)*1.0); q=np.ones(dim,bool); ix=(rng.random((n,3))*dim).astype(int); q[tuple(ix.T)]=False
        d=nd.distance_transform_edt(q).astype(np.float32)*vox/cell; return amp*(d-.45)
    F+=lumps(.11,.030)+lumps(.055,.019)+lumps(.030,.010)+noise(.2,.03)
    F=nd.gaussian_filter(F,.6)
    V,T,_,_=measure.marching_cubes(F,0.0,step_size=2); T=T.astype(np.int64)
    # the one great piece, no specks inside it
    V=V.astype(np.float32); out=[]
    for count in tris: out.append(skin(F,V,T,count,vox,lo,n_dirs=46))
    return out
def skin(F,V,T,count,vox,lo,n_dirs):
    V2,T2=fs.simplify(V,T.astype(np.int32),target_count=count)
    G=[nd.gaussian_filter(F,1.1 if count>12000 else 2.2,order=[int(i==k) for k in range(3)]) for i in range(3)]
    n=np.stack([nd.map_coordinates(g,V2.T,order=1) for g in G],1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    # light: from 46 ways, how much of it comes through
    D=np.clip(-F/.03,0,1)[::4,::4,::4].astype(np.float32); D=nd.gaussian_filter(D,.6); vd=vox*4
    m=46; i=np.arange(m)+.5; ph=np.arccos(1-2*i/m); th=np.pi*(1+5**.5)*i; W=np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1)
    Tt=np.zeros((len(V2),m),np.float32); P=(V2*vox+n*vox*3)/vd
    for k,w in enumerate(W):
        o=np.zeros(len(V2),np.float32)
        for st in range(1,26):
            s=st*.05*(1+st*.03); q=P+w*s/vd; o+=nd.map_coordinates(D,q.T,order=1,mode='constant')*.05
        Tt[:,k]=np.exp(-o*7.5)*(.25+.75*np.clip(n@w*.5+.5,0,1)**.7) # (a skin is lit by what it faces, softly)
    c0=Tt.mean(1); c1=(Tt[:,:,None]*W[None]).mean(1)*3
    P=V2*vox+lo; print(count,len(P),len(T2),P.min(0),P.max(0),'light',c0.min(),c0.max(),np.abs(c1).max())
    return P,n,c0,c1,T2
def put(f,P,n,c0,c1,T):
    a,b=P.min(0),P.max(0); f.write(struct.pack('<II6f',len(P),len(T)*3,*a,*b))
    f.write(np.round((P-a)/(b-a)*65535).astype('<u2').tobytes()); f.write(b'\0'*((-f.tell())%4))
    f.write(np.round(np.c_[n,np.zeros(len(n))]*127).astype('i1').tobytes())
    f.write(np.clip(np.round(np.c_[c1/2*127+128,c0*255]),0,255).astype('u1').tobytes()); f.write(T.astype('<u2').tobytes()); f.write(b'\0'*((-f.tell())%4))
A=[(0,.10,0,.34),(.34,.08,.10,.26),(-.36,.09,-.06,.28),(.10,.06,-.34,.24),(-.12,.07,.36,.26),(.62,.03,.02,.17),(-.64,.03,.12,.18),(.02,.46,.03,.29),(.18,.72,-.06,.24),(-.10,.92,.05,.27),(.10,1.18,.02,.25),(-.14,1.36,-.08,.2)]
B=[(0,.10,0,.30),(.42,.07,.06,.24),(-.40,.07,.05,.25),(.80,.04,.0,.18),(-.78,.05,-.06,.19),(.12,.36,.0,.27),(-.24,.30,.10,.22),(.40,.28,-.08,.2),(.02,.62,.02,.2)]
Cc=[(0,.16,0,.26),(.34,.13,.02,.2),(-.33,.12,.03,.21),(.12,.30,.0,.19),(-.12,.27,-.06,.17)]
import concurrent.futures as cf
if __name__=='__main__':
    jobs=[(11,A,(32000,9000)),(5,B,(21000,6500)),(3,Cc,(9000,3500))]
    with cf.ProcessPoolExecutor(3) as ex: R=list(ex.map(make,*zip(*jobs)))
    with open(ROOT+'/public/assets/roll-clouds.bin','wb') as f:
        for r in R:
            for q in r: put(f,*q)
