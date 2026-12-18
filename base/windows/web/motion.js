// Extra drawings are sampled on the original timeline. Never advance a story
// by counting renders: a slow machine must not delay the clock or the next walk.
const PixelMotion=(()=>{
    const clear=0xf81f;
    const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
    const pulse=(t,a,b,c,d)=>ease((t-a)/(b-a))-ease((t-c)/(d-c));
    const cache=new WeakMap();
    function sample(s,now,roam,age,reply,meal){
        const {frame,scene,story,activity,guest}=s;
        if(s.glassPhase<0)return {key:'still',wait:200};
        const food=s.lunchFrame>=0,action=food||s.propFrame>=0;
        if(action){
            const time=food?meal:age;
            const mid=time>=0&&time<6320&&time%80>=40;
            return {key:mid?'mid':'hold',mid,wait:time< -150||time>=6400?105:33};
        }
        let dy=0,ear=0,tail=0,dx=0,bridge=0;
        const rest=roam-2048,left=maru_roam_dwell(scene)-rest;
        const walking=roam>=0 && (rest<1500||left<=1250);
        const fast=walking||!!activity||guest>=0||reply<2400||s.event>=0;
        if(frame>=31&&frame<=38){
            // Direction is already in the eye drawing. Ear tips follow, then
            // the head, then the tail; the eyes never move independently of the face.
            const side=frame<35?-1:1;
            const t=guest>=0?Math.max(0,(guest-2)*256):age;
            const scale=activity==='gaze'?.55:1;
            ear=side*Math.round(pulse(t/scale,60,180,330,520));
            tail=-side*Math.round(2*pulse(t/scale,360,870,1050,1530));
            const beat=(frame-31)%4;
            const unit=activity==='gaze'?82:200;
            if(guest<0){
                dx=side*(Math.round(2*pulse(t,unit,3*unit,23*unit,25*unit))-(beat===1||beat===2?2:0));
                dy=-Math.round(2*pulse(t,7*unit,11*unit,28*unit,32*unit))+(beat>=2?2:0);
            }else if(guest===3 || guest===4)dx=guest===3?side:-side;
        }else if(walking){
            if(frame===15||frame===16){
                dy=Math.round(2*Math.sin(Math.PI*(roam%256)/256));
                tail=Math.round(Math.sin((roam-90)*Math.PI/256));
            }else{
                // Lift the chest before standing and let it settle after the paws land.
                const t=left<1250?1250-left:rest;
                // Uncurl into the existing low sit before standing, then move
                // the weight forward before the first returning step.
                if(frame===30 && left>476)bridge=27;
                if(frame===30 && left<=384)bridge=26;
                dy=Math.round(left<1250?
                    2*pulse(t,0,85,115,180)-3*pulse(t,190,350,404,500)-2*pulse(t,520,647,678,805):
                    2*pulse(t,0,125,185,355)+2*pulse(t,414,576,630,744)+3*pulse(t,750,848,900,1030));
            }
        }else if(scene!==9 && frame<15){
            const t=story===4?age:reply;
            if(t<2400){
                dy=Math.round(2*pulse(t,0,95,120,205)-2*pulse(t,205,290,355,510)
                    +2*pulse(t,1180,1350,1440,1630));
                ear=Math.round(pulse(t,80,200,300,500));
                tail=Math.round(2*pulse(t,310,700,1030,1480));
            }else if(!story && !s.roaming){
                // Slow breathing, with a delayed counter-motion at the tail tip.
                const phase=now*Math.PI*2/4600;
                dy=-Math.round(1-Math.cos(phase));
                tail=Math.round(Math.sin(phase-.75));
            }
        }
        return {key:[dx,dy,ear,tail,bridge].join(','),dx,dy,ear,tail,bridge,wait:fast?33:116};
    }
    function apply(s,art,pose,action){
        const m=s.motion;
        if(!m)return pose;
        if(action){
            if(!m.mid)return pose;
            const rice=s.story===1?s.propFrame:s.lunchFrame;
            return art.midFood?.[rice]??art.mid?.[(s.story-1)*80+s.propFrame]??pose;
        }
        // Doujia already sits upright in 27. Inserting it while rising from
        // the low landing would send the shoulders down a second time.
        if(m.bridge && !(m.bridge===27 && art.id==='doujia'))pose=art.roam[m.bridge-15];
        if(!m.dx&&!m.dy&&!m.ear&&!m.tail)return pose;
        let variants=cache.get(pose);
        if(!variants)cache.set(pose,variants=new Map());
        if(variants.has(m.key))return variants.get(m.key);
        const f=articulate(pose,m,s);
        variants.set(m.key,f);
        return f;
    }
    function articulate(f,{dx,dy,ear,tail},s){
        const {w,h,pixels}=f;
        const moving=s.frame>=15&&s.frame<=30;
        const neck=moving?Math.floor(h*.69):Math.min(h-10,
            (s.scene===3?47:s.scene===2?43:48));
        const pad=3,width=w+pad*2;
        const out=new Uint16Array(width*(h+pad)).fill(clear);
        // Rigid head, planted feet. Only add/remove rows in the shoulder seam.
        for(let y=-pad;y<h;y++){
            const upper=y<neck;
            const sy=upper?Math.min(neck-1,y-dy):y;
            if(sy<0)continue;
            const row=sy*w,start=(y+pad)*width+pad;
            const tip=sy<7?ear:0;
            out.set(pixels.subarray(row,row+w),start+(upper?dx+tip:0));
        }
        // Only touch the detached silhouette of the raised tail. Stop at the
        // first joined row. A book, monitor or paw must stay on its own plane.
        if(tail){
            const begin=moving?0:neck;
            for(let y=begin;y<Math.min(h-9,begin+16);y++){
                const at=(y+pad)*width+pad;
                let a=0;
                while(a<w&&out[at+a]===clear)a++;
                if(a>8)continue;
                let b=a;
                while(b<w&&out[at+b]!==clear)b++;
                if(b-a<4||b-a>19||b+4>=w)continue;
                let c=b;while(c<w&&out[at+c]===clear)c++;
                if(c>=w||c-b<4)continue;
                const n=Math.round(tail*ease(1-(y-begin)/16));
                if(!n)break;
                out.copyWithin(at+a+n,at+a,at+b);
                out.fill(clear,at+(n>0?a:b+n),at+(n>0?a+n:b));
            }
        }
        // For the four combined packs the terminal shares the sprite canvas.
        if(s.scene===2&&!moving&&f.x+w>110){
            const edge=97-f.x;
            for(let y=97-f.y;y<h;y++){
                const at=(y+pad)*width+edge+pad;
                out.fill(clear,at,(y+pad+1)*width);
                out.set(pixels.subarray(y*w+edge,(y+1)*w),at);
            }
        }
        return {x:f.x-pad,y:f.y-pad,w:width,h:h+pad,pixels:out};
    }
    return {sample,apply};
})();
