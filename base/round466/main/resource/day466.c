#include "day466.h"
#include <string.h>
static uint16_t rd16(const uint8_t *p) { return p[0] | ((uint16_t)p[1]<<8); }
static uint32_t rd32(const uint8_t *p) { return rd16(p) | ((uint32_t)rd16(p+2)<<16); }

static uint32_t checksum(const uint8_t *p,size_t n) {
    uint32_t r=UINT32_MAX;
    while (n--) {
        r^=*p++;
        for (unsigned j=0;j<8;++j) r=(r>>1)^((r&1)?0xedb88320u:0u);
    }
    return ~r;
}

static const uint16_t xy[10][2]={{184,58},{200,80},{206,66},{197,103},{190,64},{188,60},{196,42},{204,66},{182,64},{322,222}};
static void paint(day466_t *s,int minute) {
    if(s->scene==3){dj_scene_clock(&s->lunch,minute);return;}
    const int left=xy[s->scene][0],top=xy[s->scene][1];
    static const uint8_t glyphs[11][5]={
        {7,5,5,5,7},{2,6,2,2,7},{7,1,7,4,7},{7,1,7,1,7},{5,5,7,1,1},
        {7,4,7,1,7},{7,4,7,5,7},{7,1,1,1,1},{7,5,7,5,7},{7,5,7,1,7},
        {0,0,7,0,0}
    };
    static const int col[4]={4,12,22,30};
    int d[4]={10,10,10,10};
    if (minute>=0 && minute<1440) {
        d[0]=minute/600; d[1]=(minute/60)%10; d[2]=(minute%60)/10; d[3]=minute%10;
    }
    for (int y=3;y<15;++y) for (int x=2;x<36;++x) {
        if ((y==0 || y==16) && (x<2 || x>=36)) continue;
        uint16_t c=0x2188;
        if (y==1) c=0x924a;
        else if (y<3 || y>14 || x<2 || x>=36) c=0xe64e;
        else if ((x==19 || x==20) && (y==6 || y==10)) c=0xff12;
        else if (y>=4 && y<14) {
            for (int k=0;k<4;++k) {
                int off=x-col[k];
                if (off>=0 && off<6 && (glyphs[d[k]][(y-4)/2] & (4>>(off/2)))) c=0xff12;
            }
        }
        uint16_t *p=s->rgb+(top+2*y)*DJ_SIDE+left+2*x;
        p[0]=p[1]=p[DJ_SIDE]=p[DJ_SIDE+1]=c;
    }
}


int day466_scene(int m){
 static const int begin[]={420,495,570,720,840,900,1020,1110,1230,1365};
 if(m<0||m>=1440)return 3;
 for(int i=9;i>=0;i--)if(m>=begin[i])return i;
 return 9;
}
int day466_frame(int i,uint32_t t){
 static const unsigned ms[]={460,370,280,360,340,540,470,400,550,620};
 static const unsigned cues[][2]={{1900,0},{4300,1},{4480,3},{6400,2},{6640,4},{6840,5},{7020,6},{7240,7},{7440,8},{7700,9},{10500,0},{11700,1},{12000,10},{13900,11},{14200,10},{17300,2},{17500,3},{19900,1},{22400,0},{24700,2},{26500,1},{28000,0}};
 if(i<0||i>=10)return -1;
 if(i==3)return (t/40)%160;
 unsigned interval=i==9?280000:180000;
 if(t>=interval && t%interval<6400)return ((t/interval)%2?12:172)+(t%interval)/40;
 if(i==7||i==8){
  unsigned r=(t+(i==8?4200u:0u))%28000;
  for(unsigned k=0;k<sizeof cues/sizeof *cues;k++)if(r<cues[k][0])return cues[k][1];
 }
 return (t/ms[i])%12;
}
static const int first[]={0,1,12,92,172,252,332};
static unsigned endpos(const uint8_t *p,int k){return rd16(p+512+2*k);}
static const uint8_t *entry(const day466_t *s,int i){return s->bin+rd32(s->bin+12+4*i);}
static bool unpack(day466_t *s,int b){
 const uint8_t *p=entry(s,s->scene);
 const uint8_t *a=p+rd32(p+1176+4*b),*e=b==5?entry(s,s->scene+1):p+rd32(p+1180+4*b);
 unsigned n=0,cap=endpos(p,first[b+1]-1);
 s->block=-1;
 while(a<e){
  unsigned h=*a++,len=h<128?h+1:h-125;
  if(len>cap-n)return false;
  if(h<128){
   if((size_t)(e-a)<len)return false;
   memcpy(s->work+n,a,len);n+=len;a+=len;
  }else{
   if(e-a<2)return false;
   unsigned d=rd16(a);a+=2;if(!d||d>n)return false;
   while(len--){s->work[n]=s->work[n-d];n++;}
  }
 }
 if(n!=cap)return false;
 s->block=b;return true;
}
static bool apply_frame(day466_t *s,int k){
 int b=0;while(first[b+1]<=k)b++;
 if(s->block!=b&&!unpack(s,b))return false;
 const uint8_t *p=entry(s,s->scene);
 unsigned a=k==first[b]?0:endpos(p,k-1),e=endpos(p,k),pos=0;
 while(a<e){
  unsigned skip=0,shift=0,h;
  do{
   if(a>=e||shift>14)return false;
   h=s->work[a++];skip|=(h&127)<<shift;shift+=7;
  }while(h&128);
  if(a>=e||(!k&&skip))return false;
  unsigned len=s->work[a++];pos+=skip;
  if(!len||len>e-a||pos+len>233*233)return false;
  while(len--){
   uint16_t c=rd16(p+2*s->work[a++]);
   uint16_t *q=s->rgb+2*(466*(pos/233)+pos%233);pos++;
   q[0]=q[1]=q[466]=q[467]=c;
  }
 }
 return k||pos==233*233;
}
bool day466_open(day466_t *s,const uint8_t *bin,size_t bytes,const uint8_t *lunch,size_t n,uint16_t *rgb,size_t pixels,uint8_t *work,size_t cap){
 if(!s||!bin||!work||cap<DAY_WORK||bytes<56||memcmp(bin,"DJ04",4)||rd32(bin+4)!=bytes||
 rd32(bin+12)!=56||rd32(bin+52)!=bytes||rd32(bin+8)!=checksum(bin+12,bytes-12))return false;
 for(int i=0;i<10;i++){
  unsigned a=rd32(bin+12+i*4),e=rd32(bin+16+i*4);
  if(e<a||e>bytes)return false;
  if(i==3){if(a!=e)return false;continue;}
  if(e-a<1200)return false;
  const uint8_t *p=bin+a;unsigned last=1200;
  for(int b=0;b<6;b++){
   unsigned o=rd32(p+1176+4*b);
   if(o<last||o>e-a)return false;
   last=o;unsigned prev=0;
   for(int k=first[b];k<first[b+1];k++){
    unsigned end=endpos(p,k);
    if(end<prev||end>DAY_WORK)return false;
    prev=end;
   }
  }
 }
 if(!dj_lunch_open(&s->lunch,lunch,n,rgb,pixels))return false;
 s->bin=bin;s->work=work;s->rgb=rgb;s->lunch_size=(unsigned)n;
 s->scene=s->block=s->frame=-1;s->minute=-2;s->start=0;
 return true;
}
int day466_show(day466_t *s,int i,int f,int m){
 if(!s||!s->bin||i<0||i>=10||f<0||f>=(i==3?160:332))return -1;
 int changed=s->scene!=i;
 int result=changed?1:((s->frame!=f?2:0)|(m!=s->minute?4:0));
 if(!result)return 0;
 if(changed){s->scene=i;s->frame=s->block=-1;}
 if(i==3){
  if(changed&&!dj_lunch_open(&s->lunch,s->lunch.src,s->lunch_size,s->rgb,DJ_PIXELS))goto fail;
  dj_lunch_tick(&s->lunch,40u*f);
 }else if(f!=s->frame){
  int base=f<12?1:f<172?12:172;
  if(s->frame<base||s->frame>f){
   if(s->frame!=0&&!apply_frame(s,0))goto fail;
   s->frame=base-1;
  }
  for(int k=s->frame+1;k<=f;k++)if(!apply_frame(s,k))goto fail;
 }
 paint(s,m);s->minute=m;s->frame=f;return result;
fail:
 s->scene=-1;return -1;
}
int day466_tick(day466_t *s,int m,uint32_t now){
 if(!s||!s->bin)return -1;
 int i=day466_scene(m);if(s->scene!=i)s->start=now;
 return day466_show(s,i,day466_frame(i,now-s->start),m);
}
void day466_close(day466_t *s){if(s)memset(s,0,sizeof *s);}

