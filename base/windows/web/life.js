// Single activity channel per view. A visitor replaces a story, never queues behind it.
const QuietLife=(()=>{
    function create(now,scene){
        return {due:now+(scene===9?175000:75000)+Math.random()*35000,last:'',lastRim:'',
            at:-Infinity,type:'',kind:0,near:false,hoverAt:Infinity,gazeAfter:0,
            direction:0,turnAt:0,petAfter:0,quietUntil:0,request:''};
    }
    const duration={pet:2240,gaze:2600,rim:6400,guest:8192,first:6400,second:6400,weather:6400};
    function guestStart(scene){return scene===7?17900:16384+(scene%3)*2048;}
    function sample(s,now,bubble,kind,roam,eating,cursor){
        const a=s.life,scene=s.scene;
        const near=cursor && Math.hypot(cursor.x-132,cursor.y-84)<(bubble?108:124);
        if(near&&!a.near)a.hoverAt=now;
        a.near=!!near;
        if(!near)a.hoverAt=Infinity;
        const side=near?(cursor.x<124?-1:cursor.x>146?1:0):0;
        const free=roam< -8500 &&
            !s.paused && s.mode!=='scrub' && now-s.replyAt>=2400;
        const ask=a.request;a.request='';
        const start=type=>{
            a.at=now;a.type=type;a.kind=kind;a.direction=side||1;a.turnAt=now;
            if(type==='pet')a.petAfter=now+6000;
            a.gazeAfter=now+90000;
            a.quietUntil=now+45000;
            a.due=Math.max(a.due,a.quietUntil);
        };
        if(!free || now-a.at>=duration[a.type] || (a.type==='rim'&&!bubble) ||
            (a.type==='weather' && a.kind!==kind))a.type='';
        if(free){
            if(ask==='pet'&&now>=a.petAfter)start('pet');
            else if(ask && ask!=='pet')start(ask);
            else if(!eating && !a.type && now>=a.quietUntil && now>=a.gazeAfter &&
                now-a.hoverAt>=420 && now-a.hoverAt<2000 && side && scene!==9)start('gaze');
            else if(!eating && !a.type && s.mode==='live' && now>=a.due && now>=a.quietUntil){
                const options=['first','second'];
                if(scene!==9){
                    if(kind)options.push('weather');
                    if(bubble)options.push('rim');
                    if(maru_guest_step(scene,guestStart(scene),kind)===0)options.push('guest');
                }
                const pool=options.filter(id=>id!==a.last);
                const type=a.station?'guest':pool[Math.floor(Math.random()*pool.length)];
                const trip=(now-s.entered)%12300;
                a.station=type==='guest' && scene===7 && (trip<5600 || trip>6000);
                if(a.station)a.due=now+(trip<5600?5600:17900)-trip;
                else{
                    start(type);a.last=type;
                    a.due=now+(scene===9?260000:150000)+Math.random()*80000;
                }
            }
        }
        const age=now-a.at,type=a.type;
        if(type==='gaze' && side && now-a.turnAt>=420 && side!==a.direction){
            a.direction=side;a.turnAt=now;
        }
        if(type==='rim' && a.rimAt!==a.at){
            a.rimAt=a.at;
            a.lastRim=kind>=4||scene>=7?'moth':a.lastRim==='bird'?'butterfly':a.lastRim==='butterfly'?'bird':scene%2?'butterfly':'bird';
        }
        let story=type==='pet'?4:type==='first'?1:type==='second'?2:type==='weather'?3:0;
        let beat=type?Math.floor(age/(type==='pet'?160:200)):-1;
        if(type==='gaze'){story=a.direction<0?5:6;beat=Math.floor(age/82);}
        if(type==='rim'){story=a.lastRim==='bird'?5:6;}
        const propFrame=story===1||story===2?Math.floor(age/80):-1;
        return {story,beat,propFrame,age,activity:type,rim:type==='rim'?a.lastRim:'',
            guest:type==='guest'?maru_guest_step(scene,guestStart(scene)+Math.floor(age),kind):-1};
    }
    return {create,sample};
})();

