// tileable procedural cliff rock: albedo + normal (1024^2), written as PPM
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#define N 1024
static float H[N*N];
static inline uint32_t hsh(int x,int y,int s){uint32_t h=(uint32_t)x*374761393u+(uint32_t)y*668265263u+(uint32_t)s*2246822519u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
static inline float rnd(int x,int y,int s){return (hsh(x,y,s)&0xffffff)/16777216.f;}
static inline float sm(float t){return t*t*(3-2*t);}
// periodic value noise, period p lattice cells
static float vn(float x,float y,int p,int s){int i=(int)floorf(x),j=(int)floorf(y);float fx=x-i,fy=y-j;fx=sm(fx);fy=sm(fy);
 int i0=((i%p)+p)%p,j0=((j%p)+p)%p,i1=(i0+1)%p,j1=(j0+1)%p;
 float a=rnd(i0,j0,s),b=rnd(i1,j0,s),c=rnd(i0,j1,s),d=rnd(i1,j1,s);return (a+(b-a)*fx+(c-a)*fy+(a-b-c+d)*fx*fy)*2-1;}
static float fbm(float u,float v,int p,int oct,int s){float sum=0,a=.5,n=0;for(int k=0;k<oct;k++){sum+=a*vn(u*p,v*p,p,s+k*31);n+=a;a*=.5;p*=2;}return sum/n;}
static float ridged(float u,float v,int p,int oct,int s){float sum=0,a=.5,n=0,prev=1;for(int k=0;k<oct;k++){float r=1-fabsf(vn(u*p,v*p,p,s+k*17));r*=r;sum+=a*r*prev;prev=r;n+=a;a*=.5;p*=2;}return sum/n;}
// periodic worley: returns F1, F2, id of nearest
static void worley(float u,float v,int p,int s,float*f1,float*f2,int*id){float x=u*p,y=v*p;int i=(int)floorf(x),j=(int)floorf(y);float d1=9,d2=9;int best=0;
 for(int dj=-1;dj<=1;dj++)for(int di=-1;di<=1;di++){int ci=i+di,cj=j+dj;int wi=((ci%p)+p)%p,wj=((cj%p)+p)%p;
  float px=ci+.15f+.7f*rnd(wi,wj,s),py=cj+.15f+.7f*rnd(wi,wj,s+7);float dx=px-x,dy=py-y;
  // squash cells sideways: blocky, layered rock (wider than tall)
  float d=sqrtf(dx*dx*.55f+dy*dy*1.6f);
  if(d<d1){d2=d1;d1=d;best=wi*977+wj;}else if(d<d2)d2=d;}
 *f1=d1;*f2=d2;*id=best;}
int main(){
 static unsigned char A[N*N*3],Nm[N*N*3];
 for(int y=0;y<N;y++)for(int x=0;x<N;x++){
  float u=(x+.5f)/N,v=(y+.5f)/N;
  // domain warp (periodic)
  float wu=u+fbm(u,v,4,3,11)*.035f,wv=v+fbm(u,v,4,3,23)*.035f;
  float f1,f2;int id;worley(wu,wv,7,5,&f1,&f2,&id);
  float g1,g2;int id2;worley(wu,wv,19,9,&g1,&g2,&id2);
  float crackMask=sm(fminf(1,fmaxf(0,(fbm(u,v,6,2,151)-.18f)*3.f)));
  float crack=(1-sm(fminf(1,(f2-f1)/(.012f+.03f*(fbm(u,v,12,2,161)*.5f+.5f)))))*crackMask;
  float fine=0;
  float n1=fbm(wu,wv,8,6,41),rg=ridged(wu,wv,3,3,57),lump=fbm(wu,wv,6,3,77),pit=fbm(wu,wv,64,2,191);
  // ledges: the rock laid down in beds, broken into steps (v runs up a face)
  float lv=v*9+fbm(u,v,6,3,201)*1.4f, lf=lv-floorf(lv);
  float ledge=sm(fminf(1,lf/.3f));
  float lw=sm(fminf(1,fmaxf(0,fbm(u,v,4,2,211)*2.5f+.4f))); // beds show in some places, not all
  float h=lump*.7f+rg*.45f+n1*.38f+pit*.06f+ledge*lw*.25f-crack*.2f;
  H[y*N+x]=h;
  // colour
  float warm=fbm(u,v,6,3,71)*.5f+.5f,cool=fbm(u,v,5,2,83)*.5f+.5f;
  float r=.44f,g=.425f,b=.40f; float pat=fbm(u,v,8,4,301); r*=1+pat*.28f; g*=1+pat*.26f; b*=1+pat*.22f;
  r+= (warm-.5f)*.10f; g+=(warm-.5f)*.05f; b-=(warm-.5f)*.02f;
  r-= (cool-.5f)*.04f; b+=(cool-.5f)*.05f;
  float lum=.8f+.3f*(h-.35f)+.10f*fbm(u,v,64,2,91)+ .07f*((hsh(x,y,5)&255)/255.f-.5f);
  float streak=fbm(u*1,v*.12f+u*.0f,24,3,101); // long vertical stains (rain down a face)
  lum*=1-.12f*fmaxf(0,streak);
  lum*=1-.3f*crack;
  { float li=fbm(u,v,14,4,401); if(li>.18f){float t=sm(fminf(1,(li-.18f)*5));lum=lum*(1-t*.35f)+t*.35f*1.25f;} // pale lichen crusts
    float dk=fbm(u,v,12,3,421); if(dk>.25f) lum*=1-sm(fminf(1,(dk-.25f)*4))*.3f; } // dark weathered patches
  // pale mineral flecks
  float fl=fbm(u,v,128,2,131);if(fl>.55f)lum+= (fl-.55f)*.9f;
  A[(y*N+x)*3]=(unsigned char)fminf(255,fmaxf(0,r*lum*255*1.1f));
  A[(y*N+x)*3+1]=(unsigned char)fminf(255,fmaxf(0,g*lum*255*1.1f));
  A[(y*N+x)*3+2]=(unsigned char)fminf(255,fmaxf(0,b*lum*255*1.1f));
 }
 // cavity: height below its neighbourhood (box blur, wrap) darkens; crowns lighten
 static float B[N*N],T[N*N]; int R=14;
 for(int y=0;y<N;y++){float s=0;for(int k=-R;k<=R;k++)s+=H[y*N+((k%N)+N)%N];for(int x=0;x<N;x++){T[y*N+x]=s/(2*R+1);s+=H[y*N+(x+R+1)%N]-H[y*N+(x-R+N)%N];}}
 for(int x=0;x<N;x++){float s=0;for(int k=-R;k<=R;k++)s+=T[(((k%N)+N)%N)*N+x];for(int y=0;y<N;y++){B[y*N+x]=s/(2*R+1);s+=T[((y+R+1)%N)*N+x]-T[((y-R+N)%N)*N+x];}}
 for(int i=0;i<N*N;i++){float c=(H[i]-B[i])*2.6f;float m=fminf(1.2f,fmaxf(.5f,1+c));for(int q=0;q<3;q++)A[i*3+q]=(unsigned char)fminf(255,A[i*3+q]*m);}
 float S=13.0f;
 for(int y=0;y<N;y++)for(int x=0;x<N;x++){
  float dx=H[y*N+(x+1)%N]-H[y*N+(x+N-1)%N],dy=H[((y+1)%N)*N+x]-H[((y+N-1)%N)*N+x];
  float nx=-dx*S,ny=-dy*S,nz=1;float l=sqrtf(nx*nx+ny*ny+nz*nz);nx/=l;ny/=l;nz/=l;
  // a little baked light from above (photo textures carry their own shading): ny<0 faces up the image
  float lit=.82f+.35f*(-ny*.6f+nx*.2f+ (nz-.85f)*.8f);
  lit=fminf(1.2f,fmaxf(.6f,lit));
  for(int q=0;q<3;q++)A[(y*N+x)*3+q]=(unsigned char)fminf(255,A[(y*N+x)*3+q]*lit);
 } // normal strength
 for(int y=0;y<N;y++)for(int x=0;x<N;x++){
  float dx=H[y*N+(x+1)%N]-H[y*N+(x+N-1)%N],dy=H[((y+1)%N)*N+x]-H[((y+N-1)%N)*N+x];
  float nx=-dx*S,ny=-dy*S,nz=1;float l=sqrtf(nx*nx+ny*ny+nz*nz);nx/=l;ny/=l;nz/=l;
  Nm[(y*N+x)*3]=(unsigned char)((nx*.5f+.5f)*255);Nm[(y*N+x)*3+1]=(unsigned char)((-ny*.5f+.5f)*255);Nm[(y*N+x)*3+2]=(unsigned char)((nz*.5f+.5f)*255);
 }
 FILE*f=fopen("rock_albedo.ppm","wb");fprintf(f,"P6 %d %d 255\n",N,N);fwrite(A,1,N*N*3,f);fclose(f);
 f=fopen("rock_normal.ppm","wb");fprintf(f,"P6 %d %d 255\n",N,N);fwrite(Nm,1,N*N*3,f);fclose(f);
 return 0;}
