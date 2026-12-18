// Timing follows maru30. The three views own separate motion and interaction state.
const DoujiaDay=(()=>{
    const start=420,end=1410,railLeft=44,railRight=756,trackY=441;
    const samples=[460,510,625,780,860,935,1050,1160,1295,1380];
    const names=['清晨公寓','早地铁','上午办公','午餐小馆','下午画稿','下午审稿','傍晚收工','晚地铁','夜公寓','深夜蜷睡'];
    const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
    const timeText=minute=>[Math.floor(minute/60),minute%60].map(n=>String(n).padStart(2,'0')).join(':');
    const railX=minute=>railLeft+(railRight-railLeft)*(clamp(minute<start?end:minute,start,end)-start)/(end-start);
    const railMinute=x=>Math.round(start+(end-start)*clamp((x-railLeft)/(railRight-railLeft),0,1));
    function session(mode,time,offset=0){
        return {mode,time,offset,scene:-1,entered:0,mealAt:null,visits:new Uint8Array(7),
            guestActive:false,familiar:false,pan:null,panUntil:Infinity,replyAt:-Infinity,paused:false};
    }
    function create(sampleWeather=()=>({kind:0,text:''})){
        let live=session('live',0),trial=null,scrub=null,scrubUntil=Infinity,day='';
        const current=()=>scrub??trial??live;
        function enter(s,now,minute){
            const scene=MaruHome.sceneAt(minute);
            if(s.scene===scene)return;
            s.scene=scene;
            s.entered=now;
            s.life=QuietLife.create(now,scene);
            s.guestActive=false;
            s.replyAt=-Infinity;
            s.pan=null;
            s.panUntil=Infinity;
        }
        function preview(index,now,visit=false){
            if(!Number.isInteger(index)||index<0||index>=samples.length)return;
            const offset=visit&&WX_GUEST[index]?(index===7?17900:16384+(index%3)*2048):0;
            trial=session('trial',samples[index],offset);
            enter(trial,now,trial.time);
            scrub=null;
        }
        function real(){
            trial=scrub=null;
            live.pan=null;
        }
        function seek(minute){
            scrub??=session('scrub',minute);
            scrub.time=minute;
            scrubUntil=Infinity;
        }
        function releaseSeek(now){scrubUntil=now+8000;}
        function pan(focus){const s=current();s.pan=focus;s.panUntil=Infinity;}
        function releasePan(now){current().panUntil=now+8000;}
        function togglePause(){const s=current();s.paused=!s.paused;}
        function tap(now){
            const s=current();
            if(!s.paused && now-s.replyAt>=2400){
                s.replyAt=now;
                if(s.life)s.life.quietUntil=now+45000;
            }
        }
        function interact(type){
            const s=current();
            if(!s.life || s.mode==='scrub' || s.paused)return;
            if(type==='rim' && s.scene===9)return;
            s.life.request=type;
        }
        function update(wall,now,bubble=false,cursor=null){
            const key=wall.getFullYear()+'-'+wall.getMonth()+'-'+wall.getDate();
            const wallMinute=wall.getHours()*60+wall.getMinutes();
            if(day!==key){
                day=key;
                live=session('live',wallMinute);
            }
            enter(live,now,wallMinute);
            if(scrub&&now>=scrubUntil)scrub=null;
            const s=current(),shown=s.mode==='live'?wallMinute:s.time;
            enter(s,now,shown);
            if(now>=s.panUntil)s.pan=null;

            const scene=s.scene,elapsed=Math.max(0,Math.floor(now-s.entered));
            const phase=elapsed+s.offset;
            const {kind:weatherKind,text:weatherText}=sampleWeather(wall,shown,s.mode);
            const weatherPhase=s.paused||weatherKind<2?0:Math.floor(phase/180)%24;
            const focus=s.pan??MaruHome.centeredFocus(shown);
            const ambientDefault=Math.floor(now/220)%24;
            let ambient=s.paused?0:ambientDefault;
            let frame=s.paused?0:Math.floor(now/maruPoseFrameMs[scene])%12;
            if(!s.paused){
                if(scene===7)[frame,ambient]=MaruHome.trainFrames(phase,false);
                if(scene===8)frame=MaruHome.trainFrames(phase+4200,false)[0];
            }
            const event=s.paused?-1:maru_event_step(scene,phase);
            if(scene===7&&event>=2&&event<=22)frame=event<5||event>19?12:13;
            const roam=s.paused?-1:maru_roam_phase(scene,elapsed);
            const eating=scene===3 && (s.mealAt===null || now-s.mealAt<14200);
            const life=QuietLife.sample(s,now,bubble,weatherKind,roam,eating,cursor);
            const {story,beat,rim,activity}=life;
            const guest=!s.paused && !activity && s.mode==='trial'
                ?maru_guest_step(scene,phase,weatherKind):life.guest;
            if(guest>=0&&!s.guestActive){
                const kind=WX_GUEST[scene];
                s.familiar=s.visits[kind]>=2;
                if(!s.familiar)s.visits[kind]++;
            }
            s.guestActive=guest>=0;

            let meal=-1,mealPose=-1,lunchFrame=-1;
            if(scene===3){
                if(!s.paused&&s.mealAt===null)s.mealAt=now;
                const age=s.mealAt===null?-1:Math.floor(now-s.mealAt);
                meal=maru_lunch_food(age,ambient);
                mealPose=s.paused?-1:maru_lunch_frame(age);
                if(!s.paused && !activity && guest<0 && age>=0 && age<8200 &&
                   now-s.replyAt>=2400 && roam<0)
                    lunchFrame=clamp(Math.floor((age-1000)/80),0,79);
                if(mealPose>=0)frame=mealPose;
            }
            const stop=maruStops[scene];
            const reaction=maru_guest_frame(scene,guest,s.familiar,stop[6]);
            if(reaction>=0)frame=reaction;
            const reply=s.paused?-1:maru_reply_frame(now-s.replyAt);
            if(reply>=0)frame=reply;

            if(story)frame=life_frame(scene,story,beat,weatherKind);
            const roamFrame=maru_roam_frame(scene,roam,maru_roam_slot(scene,elapsed));
            const away=maru_roam_destination(scene,elapsed,stop[7],stop[8]);
            const flip=!!maru_roam_flip(scene,roam,roamFrame,stop[6],away);
            if(roamFrame>=0)frame=roamFrame;
            const x=MaruHome.actorX(shown,focus,roam,elapsed);
            const lunchIdle=mealPose>=0&&frame===mealPose&&!activity&&guest<0&&reply<0&&roamFrame<0
                ?Math.floor(now/maruPoseFrameMs[3])%12:-1;
            const state={mode:s.mode,scene,shown,wallMinute,frame,ambient,event,guest,meal,lunchFrame,lunchIdle,x,focus,flip,
                story,beat,propFrame:life.propFrame,rim,activity,roaming:roam>=0,weatherKind,weatherText,weatherPhase,glassPhase:s.paused?-1:phase};
            state.motion=PixelMotion.sample(state,now,roam,life.age,now-s.replyAt,now-s.mealAt-1000);
            return state;
        }
        return {preview,real,seek,releaseSeek,pan,releasePan,togglePause,tap,interact,update};
    }
    return {create,railX,railMinute,trackY,railLeft,railRight,timeText,names,samples};
})();
