#include "maru_home.h"
#include "maru_schedule.h"
#include "maru_weather.h"
#include "maru_life.h"
#include "esp_random.h"
#include "esp_heap_caps.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "miniz.h"
#include <math.h>
#include <stdlib.h>
#include <string.h>

enum { WORLD=512, VIEW=290, H=174, LCD_W=800, LCD_H=480,
       SCENES=sizeof(maru_stops)/sizeof(maru_stops[0]), AMBIENT_FRAMES=24, ACTOR_START=1+AMBIENT_FRAMES, BLOCKS=MARU_BLOCKS, KEY=0xf81f };
extern const uint8_t packed[] asm("_binary_maru_frames_bin_start");
extern const uint8_t objects[] asm("_binary_maru_motion_bin_start");
enum { OBJECT_FRAMES=160, OBJECT_MS=40, GROUP=16, OBJECT_BLOCKS=2*OBJECT_FRAMES/GROUP+1, OBJECT_START=SCENES*BLOCKS };
_Static_assert(OBJECT_FRAMES*OBJECT_MS==6400,"story duration");
static int last_prop=-1;
static bool loose_prop(int s){return s==2 || s==6 || s==9;}
typedef struct { uint16_t x,y,w,h; uint32_t offset,length; } record_t;
_Static_assert(sizeof(record_t)==16,"panorama asset index");
typedef struct { record_t rect; uint16_t *pixels; size_t capacity; const uint8_t *source; } layer_t;
static layer_t panorama,ambient_layer,actor,rest_prop,tiles;
static size_t tile_bytes;
static tinfl_decompressor *decoder;
static uint16_t *screen,*previous;
static lv_obj_t *image,*rail_fill,*rail_knob;
static int minute_of_day=-1,scene=-1,last_frame=-1,last_ambient=-1,painted_x=-1,painted_left=-1,shown_minute=-1;
enum { DAY_START=420, DAY_END=1410, RAIL_LEFT=44, RAIL_RIGHT=756, RAIL_Y=441,
       RAIL_HIT_TOP=402, KNOB_W=32, KNOB_H=18 };
static float selection=-1,pan_focus=-1,scene_focus=.5f,grab_focus;
static int lens_x=400,grab_x,grab_y;
static bool held,on_rail,scrubbing,knob_manual;
static int64_t return_at;
static int64_t last_camera_frame;
static int16_t columns[VIEW+1],rows[H+1];
static uint16_t expanded_row[LCD_W];
static lv_image_dsc_t bitmap={
    .header={.magic=LV_IMAGE_HEADER_MAGIC,.cf=LV_COLOR_FORMAT_RGB565,
             .flags=LV_IMAGE_FLAGS_MODIFIABLE,.w=LCD_W,.h=LCD_H,.stride=LCD_W*2},
    .data_size=LCD_W*LCD_H*2
};

static bool unpack(layer_t *layer,int index)
{
    record_t rec;
    bool prop=index>=OBJECT_START;
    const uint8_t *blob=prop?objects:packed;
    int blocks=prop?OBJECT_BLOCKS:BLOCKS;
    if(prop)index-=OBJECT_START;
    if(index<0 || index>=SCENES*blocks)return false;
    memcpy(&rec,blob+sizeof(rec)*index,sizeof(rec));
    if(layer->source==blob && !memcmp(&rec,&layer->rect,sizeof(rec)))return true;
    const uint8_t *src=blob+SCENES*blocks*sizeof(rec)+rec.offset;
    size_t bytes=(size_t)rec.w*rec.h*2, in=rec.length;
    if(layer==&tiles){
        uint32_t size;
        if(in<=4 || ((rec.w|rec.h)&7))return false;
        memcpy(&size,src,4);src+=4;in-=4;
        if(size>96*1024 || size<bytes*GROUP/64+128)return false;
        bytes=size;
    }
    if(bytes>layer->capacity){
        uint16_t *p=heap_caps_realloc(layer->pixels,bytes,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT);
        if(!p)return false;
        layer->pixels=p;layer->capacity=bytes;
    }
    size_t out=bytes;
    tinfl_init(decoder);
    tinfl_status result=tinfl_decompress(decoder,src,&in,(uint8_t *)layer->pixels,
        (uint8_t *)layer->pixels,&out,TINFL_FLAG_PARSE_ZLIB_HEADER|TINFL_FLAG_USING_NON_WRAPPING_OUTPUT_BUF);
    if(result!=TINFL_STATUS_DONE||out!=bytes){layer->rect.length=0;return false;}
    if(layer==&tiles)tile_bytes=bytes;
    layer->rect=rec;layer->source=blob;
    return true;
}

// Each group starts with 16 maps of 8x8 tile IDs, followed by RGB565 tiles.
// Always resolve from the absolute time, even after a missed tick or scene cut.
static bool unpack_motion(int base,int pose)
{
    if(!unpack(&tiles,base+pose/GROUP))return false;
    const int w=tiles.rect.w,h=tiles.rect.h,n=w*h/64;
    const size_t bytes=(size_t)w*h*2;
    if(bytes>actor.capacity){
        uint16_t *p=heap_caps_realloc(actor.pixels,bytes,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT);
        if(!p)return false;
        actor.pixels=p;actor.capacity=bytes;
    }
    const uint16_t *map=tiles.pixels+(pose%GROUP)*n;
    const uint16_t *data=tiles.pixels+GROUP*n;
    actor.source=NULL;
    for(int y=0;y<h;y+=8)for(int x=0;x<w;x+=8){
        int id=*map++;
        if((GROUP*n+(id+1)*64)*sizeof(uint16_t)>tile_bytes)return false;
        const uint16_t *tile=data+id*64;
        for(int j=0;j<8;j++)memcpy(actor.pixels+(y+j)*w+x,tile+j*8,16);
    }
    actor.rect=tiles.rect;
    return true;
}

static inline uint16_t overlay(const layer_t *l,int x,int y,uint16_t bg)
{
    unsigned col=x-l->rect.x,row=y-l->rect.y;
    if(col>=l->rect.w||row>=l->rect.h)return bg;
    uint16_t p=l->pixels[row*l->rect.w+col];
    return p==KEY?bg:p;
}

static int event_step=-1,reply_scene=-1;
static int64_t event_started,reply_at;
static int pivot_x,pivot_y,wx_scene,wx_phase,wx_current,wx_code=-1,wx_temp=127;
static bool wx_dirty,umbrella,guest_familiar;
static int guest_step=-1,meal_state=-1;
static int life_story,life_beat=-1,life_weather,life_next,life_started,life_choice,life_last;
static bool pet_reply,life_train_wait;
static int64_t last_pet=-6000000;
static void life_reset(void){
    life_next=75000+esp_random()%35001;
    life_choice=0;
    life_last=0;
    pet_reply=false;life_train_wait=false;
}
// Each opportunity can host ONE of the normal visitors, a story or a weather response.
static int life_update(int scene_id,int ms,int roam,bool blocked,int *guest){
    if(blocked || roam>=-8500 || (life_choice==3 && life_weather!=wx_current)){
        life_choice=0;
        return 0;
    }
    if(ms>=life_next){
        int pick=1+esp_random()%(scene_id==9?2:4);
        if(pick==3 && !wx_current)pick=1+esp_random()%2;
        if(life_train_wait){pick=4;life_train_wait=false;}
        if(pick==4 && maru_guest_step(scene_id,scene_id==7?17900:16384+(scene_id%3)*2048,wx_current)==0){
            // Late-train visitors can appear only during a real station stop.
            if(scene_id==7 && (ms%12300<5600 || ms%12300>6000)){
                life_train_wait=true;life_next=ms+(ms%12300<5600?5600:17900)-ms%12300;return 0;
            }
        }else if(pick==4)pick=1;
        if(pick==life_last)pick=pick==1?2:1;
        life_last=life_choice=pick;
        life_started=ms;
        life_weather=wx_current;
        life_next=ms+(scene_id==9?260000:150000)+esp_random()%80001;
    }
    int age=ms-life_started;
    if(life_choice==4 && age>=0 && age<8192){
        *guest=maru_guest_step(scene_id,(scene_id==7?17900:16384+(scene_id%3)*2048)+age,wx_current);
        return 0;
    }
    if(age>=OBJECT_FRAMES*OBJECT_MS)life_choice=0;
    return life_choice;
}
static int64_t lunch_started=-1;
static uint8_t guest_visits[7];
static forecast_t wx_hours;
static time_t wx_midnight;
static int wx_day;
void maru_home_weather(const forecast_t *hours,time_t now,int seconds_today){
    time_t midnight=now-seconds_today;
    if(wx_midnight!=midnight)lunch_started=-1;
    wx_midnight=midnight;
    if(hours->count && hours->stamp<=now+120 && now-hours->stamp<10800)wx_hours=*hours;
    else wx_hours.count=0;
}
static int local_slot(int hour){
    return forecast_slot(&wx_hours, wx_midnight + hour*3600);
}
static void select_weather(int minute){
    bool carry=false;
    if(minute>=420 && minute<1230){
        for(int h=LV_MAX(18,minute/60);h<=20;h++){
            int slot=local_slot(h);
            if(slot<0)continue;
            int kind=wx_kind(wx_hours.code[slot]);
            if(kind==4 || kind==6){carry=true;break;}
        }
    }
    if(umbrella!=carry){umbrella=carry;wx_dirty=true;}
    int i=forecast_slot(&wx_hours, wx_midnight + minute*60);
    int code=i<0?-1:wx_hours.code[i],temp=i<0?127:wx_hours.temp[i],d=i<0?0:wx_hours.day[i];
    if(code!=wx_code||temp!=wx_temp||d!=wx_day){wx_day=d;wx_code=code;wx_current=wx_kind(code);wx_temp=temp;wx_dirty=true;}
}
static uint32_t clock_rows[6];

static void set_digits(int minute)
{
    const uint8_t *pairs=packed+MARU_CLOCK_OFFSET;
    for(int y=0;y<6;y++){
        int h=((minute/60)*6+y)*2,m=((minute%60)*6+y)*2;
        uint32_t hours=pairs[h]|((uint32_t)pairs[h+1]<<8),mins=pairs[m]|((uint32_t)pairs[m+1]<<8);
        clock_rows[y]=(hours<<13)|((y==1||y==4)?1u<<11:0)|mins;
    }
}

static inline uint16_t background(int x,int y)
{
    int dx=x-pivot_x,dy=y-pivot_y;
    if(dy>=-5 && dy<7 && wx_clock_pixel(dx,clock_rows[(dy+5)>>1]))
        return 0xff12;
    return panorama.pixels[y*WORLD+x];
}

static inline uint16_t scenery_pixel(int x,int y)
{
    int base=background(x,y);
    if(!wx_screen(x-pivot_x,y-pivot_y))base=overlay(&ambient_layer,x,y,base);
    int color=wx_pixel(wx_scene,x,y,1,wx_phase,wx_code,wx_current,wx_temp,wx_day,pivot_x,pivot_y,base);
    if(event_step>=0)color=maru_event_pixel(wx_scene,event_step,x,y,1,wx_current,pivot_x,pivot_y,color);
    if(meal_state>=0)color=maru_lunch_pixel(x,y,meal_state,color);
    return guest_step<0?color:maru_guest_pixel(wx_scene,guest_step,x,y,1,color);
}

static int last_lift,previous_cx;
// Move the head as one piece. The join is below the chin, above the paws.
static int motion_lift(int s,int frame,int roam,int reply_ms,int elapsed)
{
    if(frame==15 || frame==16){
        int t=roam&255;
        return t<32||t>=224?0:t<80||t>=176?1:2;
    }
    if(s==9 || frame>=15 || roam>=0)return 0;
    if(reply_ms>=0 && reply_ms<2400){
        static const int8_t nod[]={0,-1,-2,-2,-1,0,1,2,2,2,1,1,0};
        return reply_ms<520?nod[reply_ms/40]:0;
    }
    const int t=elapsed%4600;
    return t<740||t>=3860?0:t<1540||t>=3060?1:2;
}

static void render(int cx,int left,bool reverse,bool full,bool local)
{
    // Loose props and raised paws must not change the size of the contact shadow.
    static const int feet[]={112,128,121,146,119,119,119,128,128,134};
    static const int widths[]={34,34,37,50,34,34,35,36,36,42};
    const int ground_y=last_prop>=0?feet[wx_scene]:actor.rect.y+actor.rect.h-18;
    const int half_width=last_prop>=0?widths[wx_scene]:actor.rect.w/2;
    const bool resting=last_prop<0 && loose_prop(wx_scene);
    const bool carry=umbrella && (wx_scene<=1 || wx_scene==6 || wx_scene==7);
    // Cover both positions, the shadow, bag and the full life overlay (+/-76).
    const int start=local?LV_MAX(0,LV_MIN(cx,previous_cx)-80):0;
    const int end=local?LV_MIN(VIEW,LV_MAX(cx,previous_cx)+81):VIEW;
    previous_cx=cx;
    const int seam=actor.rect.y+LV_MIN((int)actor.rect.h-10,
        last_frame==15||last_frame==16?actor.rect.h*69/100:
        wx_scene==3?47:wx_scene==2?43:48);
    lv_area_t bounds;lv_obj_get_coords(image,&bounds);
    lv_area_t dirty={LCD_W,LCD_H,-1,-1};
    for(int y=0;y<H;y++){
        uint16_t *prev=previous+y*VIEW;
        int first=VIEW,last=-1;
        const int sy=y+18<seam?LV_MIN(seam-1,y+18+last_lift):y+18;
        for(int x=start;x<end;x++){
            int dx=x-cx;
            uint16_t color=overlay(&actor,reverse?63-dx:64+dx,sy,KEY);
            if(resting && (wx_scene!=2 || color==KEY))
                color=overlay(&rest_prop,64+left+x-maru_stops[wx_scene][5],y+18,color);
            if(carry && (last_prop<0 || color==KEY))
                color=maru_bag_pixel(dx-(wx_scene==6?18:0),y-80,color);
            if(color==KEY){
                color=scenery_pixel(left+x,y);
                if(y>=84 && y<=145 && !wx_screen(left+x-pivot_x,y-pivot_y))
                    color=life_light(wx_scene,left+x-maru_stops[wx_scene][5],y,wx_current,color);
                if(y>=ground_y-8 && y<=ground_y+9)
                    color=maru_ground(wx_scene,dx,y-ground_y,half_width,color);
            }else if(meal_state>=0 && y>=101){
                color=maru_lunch_pixel(left+x,y,meal_state,color);
            }
            if(life_story>=3 && dx>=-76 && dx<=76 && !wx_screen(left+x-pivot_x,y-pivot_y))
                color=life_pixel(wx_scene,life_story,life_beat,wx_current,dx,y,color);
            if(y>148){
                // A short dusk-coloured fade keeps the track visible over each floor.
                int shade=(y-148)*186/25;
                int r=((color>>11)*(255-shade)+4*shade+127)/255;
                int g=(((color>>5)&63)*(255-shade)+7*shade+127)/255;
                int b=((color&31)*(255-shade)+5*shade+127)/255;
                color=(r<<11)|(g<<5)|b;
            }
            if(full||prev[x]!=color){prev[x]=color;first=LV_MIN(x,first);last=x;}
        }
        if(last>=0){
            int x1=columns[first],x2=columns[last+1],y1=rows[y],y2=rows[y+1];
            for(int x=first;x<=last;x++)
                for(int k=columns[x];k<columns[x+1];k++)expanded_row[k]=prev[x];
            for(int k=y1;k<y2;k++)memcpy(screen+k*LCD_W+x1,expanded_row+x1,(x2-x1)*sizeof(uint16_t));
            dirty.x1=LV_MIN(dirty.x1,x1);dirty.x2=LV_MAX(dirty.x2,x2-1);
            dirty.y1=LV_MIN(dirty.y1,y1);dirty.y2=LV_MAX(dirty.y2,y2-1);
        }
        // An isolated light and a moving paw need not invalidate the space
        // between them. A chapter transition, however, is one complete image.
        if(dirty.x2>=0 && (y==H-1 || (!full && (y+1)%24==0))){
            lv_area_move(&dirty,bounds.x1,bounds.y1);
            lv_obj_invalidate_area(image,&dirty);
            dirty=(lv_area_t){LCD_W,LCD_H,-1,-1};
        }
    }
}


static int track_minute(int minute)
{
    return minute<DAY_START?DAY_END:LV_MIN(DAY_END,minute);
}

static void select_rail(int x)
{
    selection=DAY_START+(DAY_END-DAY_START)*(float)LV_CLAMP(0,x-RAIL_LEFT,RAIL_RIGHT-RAIL_LEFT)/(RAIL_RIGHT-RAIL_LEFT);
}

bool maru_home_grab(int x,int y)
{
    int dx=x-LV_CLAMP(120,lens_x,LCD_W-120),dy=y-221;
    on_rail=y>=RAIL_HIT_TOP && y<LCD_H && x>=0 && x<LCD_W;
    held=on_rail||dx*dx+dy*dy<=180*180;
    grab_x=x;grab_y=y;grab_focus=scene_focus;scrubbing=false;
    if(on_rail)select_rail(x);
    return held;
}

void maru_home_drag(lv_point_t after)
{
    if(!held)return;
    if(on_rail){select_rail(after.x);return;}
    if(!scrubbing && abs(after.x-grab_x)<5)return;
    int dx=LV_CLAMP(0,after.x,799)-grab_x;
    int room=dx<0?grab_x:799-grab_x;
    float span=dx<0?grab_focus:1-grab_focus;
    pan_focus=LV_CLAMP(0.f,grab_focus+dx*span/LV_MAX(1,room),1.f);
    scrubbing=true;
}

bool maru_home_release(void)
{
    bool browsed=held && (on_rail||scrubbing);
    if(held && (selection>=0 || pan_focus>=0))return_at=esp_timer_get_time()+8000000;
    held=on_rail=scrubbing=false;
    return browsed;
}

static bool animation_paused,animation_reacting;

static void refresh_home(void)
{
    if(!image||minute_of_day<0)return;
    int64_t now=esp_timer_get_time();
    if(!held && now>=return_at){selection=-1;pan_focus=-1;}
    // Coalesce move events before any scene unpack or LCD-sized redraw.
    // The next timer tick still renders the final release position.
    if(held && (on_rail||scrubbing) && now-last_camera_frame<80000)return;
    int shown=selection<0?minute_of_day:(int)lroundf(selection);
    select_weather(shown);
    float progress=(track_minute(shown)-DAY_START)/(float)(DAY_END-DAY_START);
    if(knob_manual!=(selection>=0)){
        knob_manual=selection>=0;
        lv_obj_set_style_bg_color(rail_knob,lv_color_hex(knob_manual?0xffcc8b:0xf6eacc),0);
    }
    bool clock_changed=shown!=shown_minute;
    if(clock_changed){
        shown_minute=shown;
        set_digits(shown);
        int length=lroundf((RAIL_RIGHT-RAIL_LEFT)*progress);
        lv_obj_set_width(rail_fill,length);
        lv_obj_set_x(rail_knob,RAIL_LEFT+length-KNOB_W/2);
    }
    int next=SCENES-1;
    while(next>0 && shown>=DAY_START && shown<maru_stops[next][0])next--;
    bool changed=scene!=next;
    if(changed){life_reset();if(next==9)life_next+=100000;event_started=now;reply_scene=-1;pan_focus=-1;}
    int world_actor_x=maru_stops[next][5];
    scene_focus=pan_focus>=0?pan_focus:
        LV_CLAMP(0.f,(world_actor_x-VIEW/2)/(float)(WORLD-VIEW),1.f);
    int left=lroundf((WORLD-VIEW)*scene_focus);
    int in_scene=(int)((now-event_started)/1000);
    int roam=animation_paused?-1:maru_roam_phase(next,in_scene);
    int alternate_x=maru_roam_destination(next,in_scene,maru_stops[next][6],maru_stops[next][7]);
    int actor_x=maru_roam_x(next,roam,world_actor_x,alternate_x)-left;
    lens_x=lroundf(actor_x*(LCD_W/(float)VIEW));
    int step=animation_paused?-1:maru_event_step(next,in_scene);
    int guest=-1;
    bool replying=reply_scene==next && now-reply_at<2400000;
    int story=life_update(next,in_scene,roam,animation_paused || selection>=0 || held ||
        replying,&guest);
    int beat=story?(in_scene-life_started)/200:-1;
    if(guest>=0 && (changed || guest_step<0)){
        uint8_t *visits=&guest_visits[WX_GUEST[next]];
        guest_familiar=*visits>=2;
        if(!guest_familiar)(*visits)++;
    }
    int base=next*BLOCKS;
    int frame=0,ambient=0;
    if(!animation_paused){
        int64_t ms=now/1000;
        if(next==7 || next==8){
            const int count=sizeof(maru_reader_cues)/sizeof(maru_reader_cues[0]);
            int reading=(in_scene+(next==8?4200:0))%maru_reader_cues[count-1][0];
            int cue=0;
            while(cue<count-1 && reading>=maru_reader_cues[cue][0])cue++;
            frame=animation_reacting?11:maru_reader_cues[cue][1];
            if(next==7){
                int trip=in_scene%12300;
                ambient=trip<5600?trip/350:trip<9100?16:17+(trip-9100)*7/3200;
            }else ambient=(ms/295)%AMBIENT_FRAMES;
        }else{
            int period=maru_pose_frame_ms[next];
            frame=(ms/(animation_reacting?period/2:period))%12;
            ambient=(ms/295)%AMBIENT_FRAMES;
        }
    }
    if(next==7 && !story && step>=2 && step<=22)frame=(step<5||step>19)?12:13;
    if(next==3 && selection<0 && !animation_paused && lunch_started<0)lunch_started=now;
    int age=lunch_started<0 || !maru_lunch_time(minute_of_day)?-1:(int)((now-lunch_started)/1000);
    int meal=next==3?maru_lunch_food(age,ambient):-1;
    int meal_frame=next==3 && !animation_paused?maru_lunch_frame(age):-1;
    if(story)frame=life_frame(next,story,beat,life_weather);
    if(meal_frame>=0){frame=meal_frame;story=0;beat=-1;}
    int glance=maru_guest_frame(next,guest,guest_familiar,actor_x+left);
    if(glance>=0)frame=glance;
    if(!animation_paused && reply_scene==next){
        int64_t age=(now-reply_at)/1000;
        if(age>=2400)reply_scene=-1;
        else if(pet_reply && roam<0){
            story=4;beat=(int)age/160;
            frame=life_frame(next,story,beat,wx_current);
        }else frame=maru_reply_frame((int)age);
    }
    int roam_frame=maru_roam_frame(next,roam,maru_roam_slot(next,in_scene));
    bool reverse=maru_roam_flip(next,roam,roam_frame,world_actor_x,alternate_x);
    if(roam_frame>=0)frame=roam_frame;
    int prop=-1;
    if((story==1 || story==2) && roam_frame<0){
        int tick=(in_scene-life_started)/OBJECT_MS;
        if(tick>=0 && tick<OBJECT_FRAMES){
            prop=(story-1)*OBJECT_FRAMES+tick;
            meal=-1;reverse=false;
        }
    }
    int prop_base=OBJECT_START+next*OBJECT_BLOCKS;
    if(changed && loose_prop(next) && !unpack(&rest_prop,prop_base+OBJECT_BLOCKS-1))goto error;
    if(changed && !unpack(&panorama,base))goto error;
    int lift=animation_paused || prop>=0 || guest>=0 || meal_frame>=0 || (story && story!=4)
        ?0:motion_lift(next,frame,roam,replying?(int)((now-reply_at)/1000):-1,in_scene);
    bool local=!changed && !clock_changed && !wx_dirty && ambient==last_ambient &&
        guest==guest_step && step==event_step && meal==meal_state && painted_left==left;
    if(local && lift==last_lift && prop==last_prop && story==life_story && beat==life_beat && frame==last_frame && painted_x==lens_x)return;
    if(held && (on_rail||scrubbing))last_camera_frame=now;
    if(changed||ambient!=last_ambient){
        if(!unpack(&ambient_layer,base+1+ambient))goto error;
    }
    const bool new_pose=prop>=0 && (changed||prop!=last_prop);
    if(prop>=0){
        if(new_pose && !unpack_motion(prop_base,prop))goto error;
    }else if((changed||last_prop>=0||frame!=last_frame) && !unpack(&actor,base+ACTOR_START+frame))goto error;
    static int samples,slow,peak;
    if(last_prop>=0 && (changed || prop<0 || last_prop/OBJECT_FRAMES!=prop/OBJECT_FRAMES)){
        ESP_LOGI("maru","motion samples=%d slow=%d peak_us=%d",samples,slow,peak);
        samples=slow=peak=0;
    }
    last_lift=lift;
    last_prop=prop;
    last_ambient=ambient;
    painted_x=lens_x;
    painted_left=left;
    pivot_x=maru_stops[next][3];pivot_y=maru_stops[next][4];
    wx_scene=next;wx_phase=ambient;wx_dirty=false;
    life_story=story;life_beat=beat;event_step=step;guest_step=guest;meal_state=meal;
    scene=next;last_frame=frame;
    render(actor_x,left,reverse,changed,local);
    // Count timeline samples separately from panel refreshes and repeated holds.
    const int us=(int)(esp_timer_get_time()-now);
    if(new_pose){
        samples++;slow+=us>40000;peak=LV_MAX(peak,us);
    }
    static int boot_paints;
    if(boot_paints<12 && ++boot_paints==12){
        ESP_LOGI("maru","maru perf paint_us=%d free_psram=%u",us,
                 (unsigned)heap_caps_get_free_size(MALLOC_CAP_SPIRAM));
    }
    return;
error:
    scene=-1;
    ESP_LOGE("maru","Unable to load scene %d frame %d",next,frame);
}

void maru_home_tap(void)
{
    int64_t now=esp_timer_get_time();
    if(scene<0 || (reply_scene==scene && now-reply_at<2400000))return;
    int dx=grab_x-lens_x-24,dy=grab_y-(LIFE_TOP[scene]+23)*LCD_H/H;
    bool head=dx*dx+dy*dy<=73*73 && (last_frame<15 || last_frame>=31);
    if(head && now-last_pet<6000000)return;
    pet_reply=head;
    if(head)last_pet=now;
    reply_scene=scene;reply_at=now;
    int after=(int)((now-event_started)/1000)+45000;
    if(life_next<after)life_next=after;
}
void maru_home_step(bool paused,bool reacting)
{
    animation_paused=paused;
    animation_reacting=reacting;
    refresh_home();
}

void maru_home_time(int hour,int minute)
{
    int next=hour*60+minute;
    if(next==minute_of_day)return;
    minute_of_day=next;
    if(image && rail_knob){
        refresh_home();
    }
}

static lv_obj_t *rail_part(lv_obj_t *parent,int x,int y,int w,int h,int radius,uint32_t color)
{
    lv_obj_t *part=lv_obj_create(parent);
    lv_obj_remove_style_all(part);lv_obj_set_clickable(part,false);lv_obj_set_scrollable(part,false);
    lv_obj_set_pos(part,x,y);lv_obj_set_size(part,w,h);
    lv_obj_set_style_radius(part,radius,0);lv_obj_set_style_bg_color(part,lv_color_hex(color),0);
    lv_obj_set_style_bg_opa(part,255,0);
    return part;
}
static void create_rail(lv_obj_t *parent)
{
    rail_part(parent,RAIL_LEFT,RAIL_Y-2,RAIL_RIGHT-RAIL_LEFT,4,2,0xa29c9f);
    rail_fill=rail_part(parent,RAIL_LEFT,RAIL_Y-2,1,4,2,0xe5d7bd);
    rail_knob=rail_part(parent,RAIL_LEFT-KNOB_W/2,RAIL_Y-KNOB_H/2,KNOB_W,KNOB_H,KNOB_H/2,0xf6eacc);
}

void maru_home_create(lv_obj_t *parent)
{
    if(!screen)screen=heap_caps_calloc(1,bitmap.data_size,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT);
    if(!previous)previous=heap_caps_malloc(VIEW*H*2,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT);
    if(!decoder)decoder=heap_caps_malloc(sizeof(*decoder),MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT);
    if(screen && previous && decoder){
        if(!rows[H]){
            for(int x=0;x<=VIEW;x++)columns[x]=(x*LCD_W+VIEW/2)/VIEW;
            for(int y=0;y<=H;y++)rows[y]=(y*LCD_H+H/2)/H;
        }
        bitmap.data=(const uint8_t *)screen;image=lv_image_create(parent);
        lv_image_set_src(image,&bitmap);lv_obj_set_clickable(image,false);
    }else ESP_LOGE("maru","Insufficient PSRAM for panorama");
    create_rail(parent);
    refresh_home();
}

void maru_home_detach(void)
{
    image=rail_knob=rail_fill=NULL;held=on_rail=scrubbing=false;
    pan_focus=selection=-1;scene_focus=.5f;return_at=0;shown_minute=-1;knob_manual=false;
    painted_x=scene=last_frame=-1;
}
