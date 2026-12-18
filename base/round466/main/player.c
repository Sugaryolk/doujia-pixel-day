#include "player.h"
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

static const int sample[] = {460,510,625,780,860,935,1050,1160,1295,1380};

static int bcd(unsigned x) {
    return (x & 15) > 9 ? -1 : (int)((x >> 4)*10 + (x & 15));
}

int rtc_seconds(const uint8_t *r) {
    // PCF85063A, registers 00 through 06. Discard stopped, oscillator-loss
    // and 12-hour readings rather than silently treating them as local 24h.
    if ((r[0] & 0x22) || (r[4] & 0x80)) return -1;
    int s=bcd(r[4]), m=bcd(r[5]), h=bcd(r[6]);
    if (s<0 || s>=60 || m<0 || m>=60 || h<0 || h>=24) return -1;
    return h*3600+m*60+s;
}

void player_init(player_t *p, int sec, uint64_t now) {
    *p=(player_t){.start_second=sec, .synced=now, .preview=-1, .action=-1, .last_scene=-1};
}
int player_minute(const player_t *p, uint64_t now) {
    if (p->start_second<0) return -1;
    return (int)((p->start_second+(now-p->synced)/1000)%86400)/60;
}
int player_scene(const player_t *p, uint64_t now) {
    if (p->preview>=0 && now-p->preview_at<16000) return p->preview;
    return day466_scene(player_minute(p,now));
}
static void select_scene(player_t *p,int scene,uint64_t now) {
    p->preview=scene;
    p->preview_at=now;
    p->action=-1;
    p->last_scene=-1;
}
static void play(player_t *p,uint64_t now) {
    int scene=player_scene(p,now);
    p->action=scene;
    p->action_at=now;
    p->variant^=1;
    if (p->preview>=0 && now-p->preview_at<16000) p->preview_at=now;
}

bool player_command(player_t *p,const char *line,uint64_t now) {
    if (!strcmp(line,"LIVE")) select_scene(p,-1,now);
    else if (!strcmp(line,"PLAY")) play(p,now);
    else if (strlen(line)==7 && !strncmp(line,"SCENE ",6) && isdigit((unsigned char)line[6]))
        select_scene(p,line[6]-'0',now);
    else if (strlen(line)==13 && !strncmp(line,"TIME ",5)) {
        for (int i=5;i<13;i++) {
            if (i==7 || i==10) { if (line[i]!=':') return false; }
            else if (!isdigit((unsigned char)line[i])) return false;
        }
        int h=atoi(line+5),m=atoi(line+8),s=atoi(line+11);
        if(h>23 || m>59 || s>59) return false;
        p->start_second=h*3600+m*60+s;
        p->synced=now;
        select_scene(p,-1,now);
    } else return false;
    return true;
}

void player_touch(player_t *p,bool down,int x,int y,uint64_t now) {
    if (down) {
        if (!p->pressed) {
            p->x0=x; p->y0=y; p->down_at=now; p->pressed=true;
        }
        p->x=x; p->y=y; p->seen_at=now;
        return;
    }
    if (!p->pressed || now-p->seen_at<65) return;
    p->pressed=false;
    int dx=p->x-p->x0,dy=p->y-p->y0;
    if (abs(dx)>=55 && abs(dx)>abs(dy)) {
        int scene=player_scene(p,now);
        select_scene(p,(scene+(dx<0?1:9))%10,now);
    } else if (abs(dx)<28 && abs(dy)<28) {
        if (p->seen_at-p->down_at>=750) select_scene(p,-1,now);
        else play(p,now);
    }
}

int player_render(player_t *p,day466_t *d,uint64_t now) {
    if (p->preview>=0 && now-p->preview_at>=16000) select_scene(p,-1,now);
    int scene=player_scene(p,now);
    int min=p->preview>=0?sample[scene]:player_minute(p,now);
    if (p->last_scene!=scene) {
        p->last_scene=scene;
        d->start=(uint32_t)now;
        if(p->action!=scene) p->action=-1;
    }
    uint32_t t=(uint32_t)now-d->start;
    int f=day466_frame(scene,t);
    if (p->action==scene) {
        uint64_t elapsed=now-p->action_at;
        if (elapsed<6400)
            f=(scene==3?0:(p->variant?12:172))+(int)(elapsed/40);
        else {
            p->action=-1;
            d->start=(uint32_t)now;
            f=day466_frame(scene,0);
        }
    }
    return day466_show(d,scene,f,min);
}

// Half-open coordinates. Every source pixel occupies a 2x2 square.
// Round out to even coordinates for the controller and 32-bit DMA.
bool changed_area(const uint16_t *a,const uint16_t *b,int *x0,int *y0,int *x1,int *y1) {
    int left=DJ_SIDE,right=0,top=DJ_SIDE,bottom=0;
    for (int y=0;y<DJ_SIDE;y++,a+=DJ_SIDE,b+=DJ_SIDE) {
        if (!memcmp(a,b,DJ_SIDE*2)) continue;
        if (y<top) top=y;
        bottom=y+1;
        int x=0;
        while (x<left && a[x]==b[x]) ++x;
        left=x;
        x=DJ_SIDE;
        while(x>right && a[x-1]==b[x-1]) --x;
        right=x;
    }
    if (!bottom) return false;
    *x0=left&~1; *y0=top&~1; *x1=(right+1)&~1; *y1=(bottom+1)&~1;
    return true;
}
