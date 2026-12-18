#undef NDEBUG
#include "player.h"
#include <assert.h>
#include <string.h>
#include <stdlib.h>
#include <stdio.h>
static uint16_t rgb[DJ_PIXELS], shadow[DJ_PIXELS];
static uint8_t work[DAY_WORK];
static day466_t d;
static unsigned refresh;
static void display(void) {
    int l,t,r,b;
    if (changed_area(rgb,shadow,&l,&t,&r,&b)) {
        assert(l>=0 && t>=0 && r<=466 && b<=466 && l<r && t<b && ((l|t|r|b)&1)==0);
        for(int i=t;i<b;i++) memcpy(&shadow[i*466+l],&rgb[i*466+l],(r-l)*2);
        refresh++;
    }
    assert(!memcmp(rgb,shadow,sizeof rgb));
}
static uint8_t *load(const char *file,size_t *size) {
    FILE *fp=fopen(file,"rb");assert(fp);
    fseek(fp,0,SEEK_END);*size=ftell(fp);rewind(fp);
    uint8_t *v=malloc(*size);assert(v && fread(v,1,*size,fp)==*size);
    fclose(fp);return v;
}
int main(void) {
    uint8_t rtc[7]={0,0,0,0,0x59,0x59,0x23};
    assert(rtc_seconds(rtc)==86399);
    rtc[4]=0x80;assert(rtc_seconds(rtc)==-1);
    rtc[4]=0x1a;assert(rtc_seconds(rtc)==-1);
    rtc[4]=0;rtc[0]=0x02;assert(rtc_seconds(rtc)==-1);
    size_t na,nb;
    uint8_t *a=load("main/resource/day466.bin",&na);
    uint8_t *b=load("main/resource/lunch466.bin",&nb);
    assert(day466_open(&d,a,na,b,nb,rgb,DJ_PIXELS,work,sizeof work));
    player_t p;
    player_init(&p,-1,0);
    assert(player_render(&p,&d,0)==1 && d.minute==-1 && d.scene==3);
    assert(!player_command(&p,"TIME 24:00:00",1));
    assert(!player_command(&p,"TIME 00:00:60",1));
    assert(!player_command(&p,"SCENE 10",1));
    assert(player_command(&p,"TIME 23:59:59",100));
    assert(player_render(&p,&d,1100)>0 && d.minute==0 && d.scene==9);
    assert(player_command(&p,"TIME 11:59:58",2000));
    assert(player_render(&p,&d,2000)>0 && d.scene==2);
    player_touch(&p,true,320,190,2200);
    player_touch(&p,true,120,200,2400);
    player_touch(&p,false,0,0,2500);
    assert(player_render(&p,&d,2500)>0 && d.scene==3 && d.minute==780);
    assert(player_render(&p,&d,18500)>=0 && d.scene==3 && d.minute==720);
    player_touch(&p,true,60,190,19000);player_touch(&p,true,270,190,19100);
    player_touch(&p,false,0,0,19200);
    assert(player_render(&p,&d,19200)>0 && d.scene==2);
    player_touch(&p,true,200,200,20000);player_touch(&p,true,201,202,21000);
    player_touch(&p,false,0,0,21100);
    assert(player_render(&p,&d,21100)>0 && d.scene==3 && d.minute==720);
    player_touch(&p,true,200,200,21300);player_touch(&p,false,0,0,21400);
    assert(player_render(&p,&d,21400)>=0 && d.frame==0 && p.action==3);
    printf("RTC + invalid input + midnight + swipe / tap / long press / timeout OK\n");
    for(int i=0;i<10;i++) {
        char cmd[]="SCENE 0";cmd[6]+=(char)i;
        uint64_t now=40000+20000*i;
        player_init(&p,0,now);
        assert(player_command(&p,cmd,now));
        assert(player_render(&p,&d,now)>=0 && d.scene==i);
        display();
        for(int j=0;j<2;j++){
            assert(player_command(&p,"PLAY",now));
            for(int k=0;k<160;k++){
                assert(player_render(&p,&d,now+40*k)>=0);
                assert(d.frame==k+(i==3?0:12+160*j));
                display();
            }
            now+=6400;
            assert(player_render(&p,&d,now)>=0 && d.frame==day466_frame(i,0));
            display();
        }
        if(i!=3){
            unsigned interval=i==9?280000:180000;
            assert(day466_frame(i,interval)==12 && day466_frame(i,2*interval)==172);
        }
    }
    printf("10 scenes, 3200 gesture action samples, %u exact dirty updates OK\n",refresh);
    day466_close(&d);free(a);free(b);return 0;
}
