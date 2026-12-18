#pragma once
// Screen units are native panorama pixels. The cat always uses complete atlas frames.
static const int LIFE_TOP[10]={30,50,43,40,37,37,35,46,46,78};
static const int LIFE_BLINK[10]={5,3,8,5,6,6,3,3,3,0};
static const int LIFE_TRACK[20][8]={
    {0,1,2,3,4,5,6,7},       {31,32,33,34,12,13,14,0}, // morning sip / breeze
    {1,2,3,4,5,6,7,8},       {35,36,37,37,38,13,14,0}, // headphones / ticket
    {0,1,2,3,4,5,6,7},       {31,32,33,12,35,36,37,38}, // typing / paper plane
    {12,13,14,4,5,6,7,0},    {35,36,37,38,12,13,14,0}, // contented / fish
    {0,1,2,3,4,5,6,7},       {35,36,37,38,12,13,14,0}, // paint / inspiration
    {0,1,2,3,4,5,6,7},       {35,36,37,12,31,32,33,34}, // proof / loose sheet
    {0,1,3,5,7,9,10,11},     {31,32,33,34,35,36,37,38}, // stretch / sunset leaf
    {0,2,4,5,6,7,8,9},       {35,36,37,38,12,13,14,0}, // bookmark / train tune
    {1,2,3,4,5,6,7,8},       {0,2,3,3,3,3,2,1}, // page / drowsy
    {0,1,2,3,4,5,6,7},       {4,5,6,7,8,9,10,11} // two dreams
};
static const int LIFE_SIDE[10]={-1,-1,1,1,1,1,1,-1,-1,1};
// 1/2 are the two local stories, 3 a weather response, 4 a pet, 5/6 look left/right.
static inline int life_frame(int scene,int story,int beat,int kind){
    if(story<=0 || beat<0 || beat>=32)return -1;
    int cue=beat>>2;
    if(story<=2)return LIFE_TRACK[scene*2+story-1][cue];
    if(story==4)return beat<2?12:beat<10?LIFE_BLINK[scene]:beat<13?14:0;
    if(scene==9)return -1;
    if(story==3){
        if(kind==1 && scene<7)return cue<2?12:cue<6?LIFE_BLINK[scene]:14;
        if(kind==6 && cue<3)return cue==1?LIFE_BLINK[scene]:13;
        if(kind==5 && cue>=4)return cue<7?13:12;
        story=LIFE_SIDE[scene]<0?5:6;
    }
    int first=story==5?31:35;
    return first+(beat<2?0:beat<9?1:beat<24?2:3);
}
// Slant the window reflection across the furniture and floor. Never tint fur or digits.
static inline int life_light(int scene,int dx,int y,int kind,int base){
    if(!kind || scene==9 || y<84 || y>145 || dx< -108 || dx>108)return base;
    int side=LIFE_SIDE[scene];
    int ray=side*dx+((y-84)>>1);
    if(ray<13 || ray>=96 || (ray>=43 && ray<49) || (ray>=78 && ray<81))return base;
    int warm=scene<7 && kind<=2;
    int ink=warm?(scene==6?0xfd89:0xff16):kind==5?0xd75f:scene>=7?(kind<=2?0x9d5c:0x53d5):0x5452;
    int amount=kind==1 && scene<7?3:kind==5?2:1;
    if(ray<20 || ray>=90 || y>=139 || y<90)amount--;
    return amount?wx_blend(base,ink,amount):base;
}
// Tiny two-pixel sprites. Ink 1 is the contour, 2 and 3 are local colours.
static const char *const LIFE_MARKS[13][9]={
    {"000000000","011101110","123212221","123322221","122222221","012222210","001222100","000121000","000010000"},
    {"000000110","000011210","001122210","012232210","012322210","013222100","001211000","010100000","100000000"},
    {"000001110","000112210","001222210","001211110","001210000","011210000","123210000","122100000","011000000"},
    {"000000000","111111111","133333231","132223231","013333210","132233231","133333231","111111111","000000000"},
    {"000000011","000011131","011133310","133333210","011132100","000123100","000121000","000110000","000000000"},
    {"000000000","000111000","101222100","112332210","122222131","112332210","101222100","000111000","000000000"},
    {"000010000","000121000","000121000","011232110","122333221","011232110","000121000","000121000","000010000"},
    {"000000000","000000010","000000121","010001210","121012100","012121000","001210000","000100000","000000000"},
    {"011111100","013333210","013333321","013222331","013333331","013222231","013333331","011111111","000000000"},
    {"000000000","011111110","012222210","011112100","000121000","001210000","012111110","012222210","011111110"},
    {"000110000","000121000","001231000","001232100","012332100","012222210","012222210","001222100","000111000"},
    {"000010000","010010010","001010100","000111000","111131111","000111000","001010100","010010010","000010000"},
    {"001111100","001232100","001232100","001232100","001222100","001212100","001101100","001000100","000000000"}
};
static const int LIFE_INK[13]={0xfaac,0x968b,0x6edb,0xf5b0,0xae5c,0xf44a,0xff0c,0x5734,0x74f9,0xbd9f,0x657c,0xefff,0xea88};
static const int LIFE_MOTIF[20]={-1,1,2,3,-2,4,0,5,-3,6,7,8,6,1,12,2,12,9,9,5};
static inline int life_pixel(int scene,int story,int beat,int kind,int dx,int y,int base){
    if(beat<1 || beat>=31 || story<=0 || story>4 || dx< -76 || dx>76)return base;
    int top=LIFE_TOP[scene],bob=(beat>>2)&1;
    int side=1,mark=0;
    if(story<=2)mark=LIFE_MOTIF[scene*2+story-1];
    if(story==3){
        side=LIFE_SIDE[scene];
        mark=kind==5?11:kind==4||kind==6?10:kind==1?6:1;
    }
    if(mark<0){
        // The steam rises from the cup, the typing glints and paint flecks stay by the desk.
        int i=beat&7,u=dx-14,v=y-top-51;
        if(mark==-1){
            if(v< -16 || v> -2 || u< -6 || u>9)return base;
            int wave=((v+16+(beat>>1))>>2)&1;
            if((u==wave*2 || u==wave*2+1 || (u==7-wave*2 && v> -10)) && ((beat+v+32)&7)<6)
                return wx_blend(base,0xffbc,5);
        }else{
            int x=dx-(beat&8?32:0),h=y-(mark==-2?103:99)+i;
            if(i<6 && ((x>=0&&x<2&&h>=0&&h<4)||(h>=1&&h<3&&x>=-1&&x<=2)))
                return mark==-2?0xb7ff:beat<9?0xfa88:beat<18?0x4dfa:0xfee9;
        }
        return base;
    }
    int cx=side*43,cy=top+22-(beat>>1)+bob;
    if(story==4){cx=scene==0 || scene==1?-40:42;cy=top+23-beat;if(beat>=14)return base;}
    else if(story==3 && (mark==10||mark==11)){cy=top+5+beat;cx+=bob*2;}
    else if(mark==4 || mark==8){
        cx=mark==4?-66+beat*4:66-beat*4;
        cy=top+4+((beat*(32-beat))>>4)+bob;
    }else if(mark==1){
        cx=side*(45+(beat<16?beat:32-beat));cy=top+4+beat;
    }else if(mark==12){cx=39;cy=top+45+(beat>>2);}
    else if(scene==9 && (mark==9 || mark==5)){cx=28;cy=top-9-(beat>>1);}
    else if(mark==9){cx=43;cy=top+12-(beat>>1);}
    if(scene==1 && cx>0)cy+=10;
    if(scene==0 && cx>0)cx=-cx;
    int u=dx-cx+9,v=y-cy+9;
    if(u<0 || u>=18 || v<0 || v>=18)return base;
    int ink=LIFE_MARKS[mark][v>>1][u>>1]-48;
    if(!ink)return base;
    int tint=mark==1 && scene==6?0xf42a:LIFE_INK[mark];
    int color=ink==1?0x4149:ink==2?tint:0xffda;
    int fade=beat<4?beat*2:beat>27?(31-beat)*2:8;
    return wx_blend(base,color,fade);
}

