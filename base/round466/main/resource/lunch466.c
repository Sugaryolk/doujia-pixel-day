#include "lunch466.h"
#include <string.h>

enum { GRID=233, INDEX=528, DATA=1176 };
static uint16_t rd16(const uint8_t *p) { return p[0] | ((uint16_t)p[1]<<8); }
static uint32_t rd32(const uint8_t *p) { return rd16(p) | ((uint32_t)rd16(p+2)<<16); }
static uint32_t offset(const uint8_t *src,unsigned i) { return rd32(src+INDEX+i*4); }
static uint32_t checksum(const uint8_t *p,size_t n) {
    uint32_t r=UINT32_MAX;
    while (n--) {
        r^=*p++;
        for (unsigned j=0;j<8;++j) r=(r>>1)^((r&1)?0xedb88320u:0u);
    }
    return ~r;
}
static bool apply(dj_lunch_t *s,unsigned i) {
    const uint8_t *p=s->src+offset(s->src,i);
    const uint8_t *end=s->src+offset(s->src,i+1);
    bool changed=p!=end;
    for (;p<end;p+=4) {
        unsigned pos=rd16(p);
        uint16_t color=rd16(s->src+16+2*p[3]);
        for (unsigned j=0;j<p[2];++j,++pos) {
            uint16_t *q=s->pixels+(pos/GRID)*2*DJ_SIDE+(pos%GRID)*2;
            q[0]=q[1]=q[DJ_SIDE]=q[DJ_SIDE+1]=color;
        }
    }
    return changed;
}
bool dj_lunch_open(dj_lunch_t *s,const uint8_t *src,size_t bytes,uint16_t *out,size_t pixels) {
    if (!s || !src || !out || pixels<DJ_PIXELS || bytes<DATA || bytes>UINT32_MAX ||
        memcmp(src,"DJL1",4) || rd16(src+4)!=DJ_SIDE || rd16(src+6)!=DJ_SIDE ||
        rd16(src+8)!=DJ_FRAMES || rd16(src+10)!=DJ_MS || offset(src,0)!=DATA ||
        offset(src,DJ_FRAMES+1)!=bytes || rd32(src+12)!=checksum(src+16,bytes-16)) return false;
    for (unsigned i=0;i<=DJ_FRAMES;++i) {
        uint32_t a=offset(src,i), b=offset(src,i+1);
        if (b<a || b>bytes || ((b-a)&3)) return false;
        unsigned end=0;
        for (uint32_t j=a;j<b;j+=4) {
            unsigned start=rd16(src+j);
            if (start<end || (!i && start!=end) || !src[j+2]) return false;
            end=start+src[j+2];
            if (end>GRID*GRID) return false;
        }
        if (!i && end!=GRID*GRID) return false;
    }
    *s=(dj_lunch_t){src,out,0};
    apply(s,0);
    return true;
}
bool dj_lunch_tick(dj_lunch_t *s,uint64_t elapsed_ms) {
    unsigned goal=(unsigned)((elapsed_ms/DJ_MS)%DJ_FRAMES);
    bool changed=false;
    if ((goal+DJ_FRAMES-s->frame)%DJ_FRAMES>32 && goal<32) {
        apply(s,0);
        s->frame=0;
        changed=true;
    }
    while (s->frame!=goal) {
        unsigned next=s->frame+1;
        changed|=apply(s,next);
        s->frame=next%DJ_FRAMES;
    }
    return changed;
}

// Cutout.sceneClock(3): 38 x 17 cells, at (+1,-56.5) relative to desktop lens centre.
void dj_scene_clock(dj_lunch_t *s,int minute) {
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
    for (int y=0;y<17;++y) for (int x=0;x<38;++x) {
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
        uint16_t *p=s->pixels+(DJ_CLOCK_Y+2*y)*DJ_SIDE+DJ_CLOCK_X+2*x;
        p[0]=p[1]=p[DJ_SIDE]=p[DJ_SIDE+1]=c;
    }
}
