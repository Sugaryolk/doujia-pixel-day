const Cutout=(()=>{
    const width=264,roomHeight=132,roomTop=28,lensHeight=174,anchor=132,key=0xf81f,palette=new Map();
    const roomPixels=new Uint8Array(width*roomHeight*4),lensPixels=new Uint8Array(width*lensHeight*4);
    const world=new Uint16Array(width*lensHeight);
    const bubblePixels=new Uint8Array(width*(lensHeight+RimVisitor.margin)*4);
    const rgb=Array.from({length:65536},(_,c)=>[(c&31)*255/31|0,((c>>5)&63)*255/63|0,(c>>11)*255/31|0]);

    function patch(rects,x,y){
        return rects?.find(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h);
    }

    function sceneMatte(scene){
        if(palette.has(scene))return palette.get(scene);
        const [left,right]=DeskProps[scene].sides,first=30,last=154,radius=21;
        const cx=(left+right)/2,cy=(first+last)/2;
        const halfWidth=(right-left)/2-radius,halfHeight=(last-first)/2-radius;
        const matte=new Uint8Array(width*roomHeight);
        const shadow=new Uint8Array(matte.length);
        for(let y=0;y<roomHeight;y++)for(let x=0;x<width;x++){
            const dx=Math.abs(x+.5-cx)-halfWidth;
            const dy=Math.abs(y+roomTop+.5-cy)-halfHeight;
            const distance=Math.hypot(Math.max(dx,0),Math.max(dy,0))+Math.min(Math.max(dx,dy),0)-radius;
            const u=Math.max(0,Math.min(1,.6-distance));
            const index=y*width+x;
            matte[index]=Math.round(255*u);
            const falloff=((x+.5-cx)/((right-left)*.44))**2+((y+roomTop+.5-154)/5)**2;
            if(falloff<1)shadow[index]=Math.round((1-falloff)*27);
        }
        const stencil={matte,shadow};palette.set(scene,stencil);
        return stencil;
    }

    function put(pixels,index,color,alpha){
        const [b,g,r]=rgb[color];
        pixels[index]=b*alpha/255|0;
        pixels[index+1]=g*alpha/255|0;
        pixels[index+2]=r*alpha/255|0;
        pixels[index+3]=alpha;
    }

    function framing(state,bubble){
        const home=maruStops[state.scene][6];
        const restLeft=home-anchor;
        const worldActor=Math.round(state.x*290/800)+Math.round(222*state.focus);
        // The cat gets a little room to walk on screen while the camera tracks most of the motion.
        const follow=2*Math.round((worldActor-home)*.78/2);
        const worldLeft=bubble?Math.max(0,Math.min(512-width,restLeft+follow)):restLeft;
        return {worldLeft,viewShift:worldLeft-restLeft,actorX:worldActor-worldLeft};
    }

    function render(state,art,glass=null){
        const bubble=glass!==null;
        const {scene,frame,ambient,event,guest,meal,flip,shown,weatherKind=0,weatherPhase=0}=state;
        const design=DeskProps[scene],stencil=bubble?null:sceneMatte(scene);
        const height=bubble?lensHeight:roomHeight,top=bubble?0:roomTop,pixels=bubble?lensPixels:roomPixels;
        const stop=maruStops[scene];
        const {worldLeft,viewShift,actorX}=framing(state,bubble);
        const interacting=state.story===1||state.story===2;
        const rice=state.story===1?state.propFrame:state.lunchFrame;
        const action=art.food?.[rice]??(interacting?art.props?.[(state.story-1)*80+state.propFrame]:null);
        const idle=art.food && state.lunchIdle>=0?art.frames[state.lunchIdle]:null;
        const pose=action??idle??(frame>=31?art.moments[frame-31]:frame>=15?art.roam[frame-15]:frame>=12?art.replies[frame-12]:art.frames[frame]);
        const actor=PixelMotion.apply(state,art,pose,!!action);
        const motion=art.ambient[ambient],guestAnchor=design.guest;
        const worldClock=bubble?null:MaruHome.timeRows(shown);
        const digits=[Math.floor(shown/600),Math.floor(shown/60)%10,Math.floor(shown%60/10),shown%10];
        pixels.fill(0);
        for(let y=0;y<height;y++)for(let x=0;x<width;x++){
            const at=y*width+x,alpha=bubble?255:stencil.matte[at];
            if(!alpha){
                if(stencil.shadow[at])put(pixels,at*4,0x2147,stencil.shadow[at]);
                continue;
            }
            const wy=y+top,wx=x+worldLeft,localX=x+viewShift,delta=x-actorX;
            const extra=patch(design.extra,localX,wy);
            const xx=wx+(extra?.sourceX??0);
            let color=background(xx,wy,art,motion,worldClock,stop[4],stop[5],scene);
            if(weatherKind&&wy>=15&&wy<95)color=wx_environment(scene,xx,wy,1,weatherPhase,weatherKind,stop[4],stop[5],color);
            if(event>=0)color=maru_event_pixel(scene,event,xx,wy,1,weatherKind,stop[4],stop[5],color);
            if(weatherKind && !wx_screen(xx-stop[4],wy-stop[5]))
                color=life_light(scene,localX-anchor,wy,weatherKind,color);
            if(bubble)color=sceneClock(scene,localX,wy,digits,color);
            const actorPixel=MaruHome.overlay(actor,flip?63-delta:64+delta,wy+18,key);
            if(actorPixel!==key)color=actorPixel;
            if(!action && art.props && ((scene===2&&actorPixel===key)||scene===6||scene===9))
                color=MaruHome.overlay(art.props[160],localX-anchor+64,wy+18,color);
            if(patch(design.front,localX,wy))color=background(wx,wy,art,motion,worldClock,stop[4],stop[5],scene);
            if(scene===3&&!action){
                if(art.food)color=MaruHome.overlay(art.food[80],localX-anchor+64,wy+18,color);
                else if(localX>=144&&localX<=174&&wy>=87&&wy<=117)color=maru_lunch_pixel(wx,wy,meal,color);
            }
            if(guest>=0&&guestAnchor&&Math.abs(localX-guestAnchor[0])<55&&Math.abs(wy-guestAnchor[1])<41){
                const sourceX=WX_GUEST_X[scene]+localX-guestAnchor[0];
                const sourceY=WX_GUEST_Y[scene]+wy-guestAnchor[1];
                color=maru_guest_pixel(scene,guest,sourceX,sourceY,1,color);
            }
            if((state.story===3 || state.story===4) &&
               (bubble ? sceneClock(scene,localX,wy,digits,-1)===-1 : !wx_screen(xx-stop[4],wy-stop[5])))
                color=life_pixel(scene,state.story,state.beat,weatherKind,delta,wy,color);
            if(bubble)world[at]=color;
            else put(pixels,at*4,color,alpha);
        }
        if(!bubble)return pixels;
        BubbleGlass.draw(world,pixels,width,height,glass,viewShift);
        bubblePixels.fill(0);
        bubblePixels.set(pixels,RimVisitor.margin*width*4);
        if(state.rim)RimVisitor.draw(bubblePixels,width,state.rim,state.beat);
        return bubblePixels;
    }

    const clockGlyphs=[
        [7,5,5,5,7],[2,6,2,2,7],[7,1,7,4,7],[7,1,7,1,7],[5,5,7,1,1],
        [7,4,7,1,7],[7,4,7,5,7],[7,1,1,1,1],[7,5,7,5,7],[7,5,7,1,7]
    ];
    const glyphLeft=[4,12,22,30];
    function sceneClock(scene,x,y,digits,base){
        const [left,top,edge,trim]=ClockMount[scene];
        const dx=x-left,dy=y-top;
        if(scene===1||scene===7){
            if(dy>=-7 && dy<0 && (dx===6||dx===31))return trim;
        }
        if(scene===9 && dx>=3 && dx<34 && dy>=17 && dy<30){
            if(dy<21)return dy===17?trim:0x5a6e;
            if(dx<7||dx>=30)return 0x4a4c;
        }
        if(dx<0 || dx>=38 || dy<0 || dy>=17)return base;
        if((dy===0||dy===16)&&(dx<2||dx>=36))return base;
        if(dy===1)return trim;
        if(dy<3||dy>14||dx<2||dx>=36)return edge;
        if((dx===19||dx===20)&&(dy===6||dy===10))return 0xff12;
        const row=(dy-4)>>1;
        if(row>=0 && row<5){
            for(let i=0;i<glyphLeft.length;i++){
                const off=dx-glyphLeft[i];
                if(off>=0 && off<6 && (clockGlyphs[digits[i]][row]&(4>>(off>>1))))return 0xff12;
            }
        }
        return 0x2188;
    }

    function background(x,y,art,ambient,clock,pivotX,pivotY,scene){
        const base=art.panorama.pixels[y*512+x];
        const dx=x-pivotX,dy=y-pivotY;
        if(!wx_screen(dx,dy))return MaruHome.overlay(ambient,x,y,base);
        const train=scene===1||scene===7;
        const digitRow=train?dy-18:dy;
        if(clock&&digitRow>=-5&&digitRow<7&&wx_clock_pixel(dx,clock[(digitRow+5)>>1]))return 0xff12;
        return base;
    }
    return {render,framing};
})();
