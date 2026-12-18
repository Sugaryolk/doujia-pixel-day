#undef NDEBUG
#include "day466.h"
#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
static uint8_t *readfile(const char *name,size_t *size){
 FILE *fp=fopen(name,"rb");assert(fp);fseek(fp,0,SEEK_END);*size=(size_t)ftell(fp);rewind(fp);
 uint8_t *p=malloc(*size);assert(p&&fread(p,1,*size,fp)==*size);fclose(fp);return p;
}
static unsigned tab[256],crc[10][332];
static uint16_t rgb[DJ_PIXELS+2];
static uint8_t buf[DAY_WORK+2];
static void verify(int i,int j){
 unsigned x=~0u;uint8_t *p=(uint8_t*)(rgb+1);
 for(unsigned k=0;k<DJ_PIXELS*2;k++)x=(x>>8)^tab[(x^p[k])&255];
 if((~x)!=crc[i][j]){printf("Mismatch %d %d %08x %08x\n",i,j,~x,crc[i][j]);exit(1);}
 assert(rgb[0]==1&&rgb[DJ_PIXELS+1]==2&&buf[0]==3&&buf[DAY_WORK+1]==4);
}
int main(void){
 for(unsigned i=0;i<256;i++){unsigned x=i;for(int k=0;k<8;k++)x=(x>>1)^((x&1)?0xedb88320u:0);tab[i]=x;}
 size_t n,b;uint8_t *l=readfile("main/resource/lunch466.bin",&n),*p=readfile("main/resource/day466.bin",&b);
 rgb[0]=1;rgb[DJ_PIXELS+1]=2;buf[0]=3;buf[DAY_WORK+1]=4;
 day466_t s={0};
 #define OPEN day466_open(&s,p,b,l,n,rgb+1,DJ_PIXELS,buf+1,DAY_WORK)
 assert(!day466_open(&s,p,b,l,n,rgb+1,DJ_PIXELS,buf+1,DAY_WORK-1));
 assert(!day466_open(&s,p,b,l,n,rgb+1,DJ_PIXELS-1,buf+1,DAY_WORK));
 p[b-1]^=1;assert(!OPEN);p[b-1]^=1;assert(OPEN);
 FILE *in=fopen("tests/checks.txt","r");assert(in);
 int times[]={460,510,625,780,860,935,1050,1160,1295,1380};
 for(int i=0;i<10;i++){
  int count=i==3?160:332;
  for(int j=0;j<count;j++){
   assert(fscanf(in,"%u",&crc[i][j])==1);
   assert(day466_show(&s,i,j,times[i])>0);verify(i,j);
  }
  printf("%d %d OK\n",i,count);
 }fclose(in);
 for(int j=0;j<100;j++){int i=j*7%10,k=(j*119)%(i==3?160:332);assert(day466_show(&s,i,k,times[i])>0);verify(i,k);}
 assert(day466_tick(&s,-1,0)>0&&s.scene==3&&s.minute==-1&&s.frame==0);
 for(int j=0;j<=1440;j++){
  int m=j%1440;assert(day466_tick(&s,m,j*60000)>=0);
  int expect=9;int starts[]={420,495,570,720,840,900,1020,1110,1230,1365};
  for(int i=0;i<10;i++)if(m>=starts[i])expect=i;
  assert(s.scene==expect&&s.minute==m);
 }
 day466_close(&s);assert(day466_tick(&s,0,0)<0);
 printf("100 seeks, 1441 minutes, guards, invalid buffers and CRC pass. state %zu bytes\n",sizeof s);
 free(p);free(l);return 0;
}
