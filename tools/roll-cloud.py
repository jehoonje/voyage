# great heaped clouds as volumes: spheres budding on spheres, worked over with lumps, kept as how far each place is from the skin;
# and on a coarser grid how open each place is, and to which side. src/roll/cloudsView.js follows light through them.
import numpy as np, struct, io, gzip
from pathlib import Path
ROOT=str(Path(__file__).resolve().parent.parent)
from scipy import ndimage as nd
REACH=.2 # (soft all through: what a cloud has of edges are ramps a good step wide, and its billows are put in by the shader)
SOFT=.05
def make(seed, trunk, grid, vox=0.0092):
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
    # how far each place is from the skin (minus: inside), on a grid of `grid` a side, in a byte: -REACH .. REACH
    F=nd.gaussian_filter(F,SOFT/vox)-.012
    G=nd.zoom(F,vox/grid,order=1,grid_mode=True,mode='nearest'); g=(hi-lo)/np.array(G.shape)
    # specks standing off by themselves go
    lab,n=nd.label(G<0); 
    if n>1:
        big=np.argmax(nd.sum_labels(np.ones_like(G),lab,range(1,n+1)))+1; G[(lab>0)&(lab!=big)]=.02
    # how open it is at each place of a coarser grid: how much light comes through to there from 64 ways round, and from which way most
    k=2; D=nd.uniform_filter(np.clip(-G/.03,0,1).astype(np.float32),k)[k//2::k,k//2::k,k//2::k]; vd=g*k
    m=64; q=np.arange(m)+.5; ph=np.arccos(1-2*q/m); th=np.pi*(1+5**.5)*q; W=np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1)
    P=np.stack(np.meshgrid(*[np.arange(d) for d in D.shape],indexing='ij'),-1).reshape(-1,3).astype(np.float32); T=np.zeros((len(P),m),np.float32)
    for a,w in enumerate(W):
        o=np.zeros(len(P),np.float32)
        for st in range(1,24):
            s=st*.05*(1+st*.03); o+=nd.map_coordinates(D,(P+w*s/vd).T,order=1,mode='constant')*.05
        T[:,a]=np.exp(-o*6.)
    # (the ground under it is no sky: what comes from below is a bounce, kept apart by the shader)
    c0=T.mean(1).reshape(D.shape); c1=((T[:,:,None]*W[None]).mean(1)*3).reshape(*D.shape,3)
    I=np.argwhere(G<.03)*g+lo+g/2; mid=(I.min(0)+I.max(0))/2; 
    for _ in range(300): f=I[np.argmax(((I-mid)**2).sum(1))]; mid=mid+(f-mid)*.02
    rad=np.sqrt(((I-mid)**2).sum(1).max())
    print('mid',mid,'rad',rad,G.shape,D.shape,'open',c0.min(),c0.max(),np.abs(c1).max(),lo,hi); return lo,hi,G,c0,c1,(*mid,rad)
def put(f,lo,hi,G,c0,c1,ball):
    # x runs quickest, then y, then z
    f.write(struct.pack('<6I10f',*G.shape,*c0.shape,*lo,*hi,*ball)); f.write(np.clip(np.round(G/REACH*127+128),0,255).astype('u1').transpose(2,1,0).tobytes())
    f.write(np.clip(np.round(np.concatenate([c1/2*127+128,c0[...,None]*255],3)),0,255).astype('u1').transpose(2,1,0,3).tobytes()); f.write(b'\0'*((-f.tell())%4))
A=[(0,.10,0,.34),(.34,.08,.10,.26),(-.36,.09,-.06,.28),(.10,.06,-.34,.24),(-.12,.07,.36,.26),(.62,.03,.02,.17),(-.64,.03,.12,.18),(.02,.46,.03,.29),(.18,.72,-.06,.24),(-.10,.92,.05,.27),(.10,1.18,.02,.25),(-.14,1.36,-.08,.2)]
B=[(0,.10,0,.30),(.42,.07,.06,.24),(-.40,.07,.05,.25),(.80,.04,.0,.18),(-.78,.05,-.06,.19),(.12,.36,.0,.27),(-.24,.30,.10,.22),(.40,.28,-.08,.2),(.02,.62,.02,.2)]
Cc=[(0,.16,0,.26),(.34,.13,.02,.2),(-.33,.12,.03,.21),(.12,.30,.0,.19),(-.12,.27,-.06,.17)]
import concurrent.futures as cf
if __name__=='__main__':
    jobs=[(11,A,.03),(5,B,.03),(3,Cc,.03)]
    with cf.ProcessPoolExecutor(3) as ex: R=list(ex.map(make,*zip(*jobs)))
    b=io.BytesIO()
    for r in R: put(b,*r)
    z=gzip.compress(b.getvalue(),9,mtime=0); open(ROOT+'/public/assets/roll-clouds.bin','wb').write(z); print(len(b.getvalue()),len(z))
