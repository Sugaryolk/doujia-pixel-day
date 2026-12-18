const DesktopOverlay=(()=>{
    
    const timeline=DoujiaDay.create();
    const startTime=()=>performance.now();
    let loaded=false,bubble=false,name='',lastKey='',fault='';
    let shown=null,switchError='';
    function encode(bytes){
        if(bytes.toBase64)return bytes.toBase64();
        let chars='';
        for(let i=0;i<bytes.length;i+=8192)chars+=String.fromCharCode(...bytes.subarray(i,i+8192));
        return btoa(chars);
    }
    function draw(pointer=-1){
        if(switchError){const message=switchError;switchError='';return {switchError:message};}
        if(fault)return {fault};
        if(!loaded)return null;
        const now=startTime(),wall=new Date(),state=timeline.update(wall,now,bubble,pointer<0?null:{x:pointer%512,y:pointer>>9});
        const layer=MaruHome.assets(state.scene);
        if(layer.error)return {fault:layer.error};
        if(!layer.panorama)return null;
        // If a late sample lands in the back half of a new contact key, show
        // the contact first. Never play the missing subframe on the next key.
        if(state.motion.mid && (!shown || shown.scene!==state.scene ||
            shown.mode!==state.mode || shown.activity!==state.activity ||
            shown.propFrame!==state.propFrame || shown.lunchFrame!==state.lunchFrame)){
            state.motion.mid=false;
            state.motion.key='hold';
        }
        shown=state;
        const {scene,frame,ambient,guest,meal,flip,x,mode,weatherKind,weatherText,weatherPhase}=state;
        const glass=bubble?BubbleGlass.lighting(scene,state.glassPhase,state.event):null;
        const wait=glass?.sweep>=0?33:state.motion.wait;
        const key=[scene,frame,ambient,state.event,guest,meal,flip,x,mode,state.shown,bubble,state.motion.key,wait,
            state.activity,state.beat,state.propFrame,state.lunchFrame,state.lunchIdle,state.rim,state.story,glass?.motion,glass?.sweep,weatherText,weatherKind,weatherPhase].join(':');
        if(key===lastKey)return null;
        lastKey=key;
        return {scene,now,activity:state.activity,story:state.story,beat:state.beat,rim:state.rim,minute:state.shown,mode,frame,guest,meal,name,cat:layer.id,bubble,weatherKind,weatherText,stationSweep:glass?.sweep??-1,
                sequence:Math.max(state.propFrame,state.lunchFrame),inbetween:!!state.motion.mid,wait,
                pixels:encode(Cutout.render(state,layer,glass))};
    }
    function command(op,value){
        const now=startTime();
        if(op==='cat'){
            MaruHome.choose(value,shown?.scene).then(actor=>{
                if(actor){name=actor;lastKey='';}
            }).catch(error=>{console.error(error);switchError=error.message;});
            return;
        }
        if(op==='appearance')bubble=!!value;
        if(op==='live')timeline.real();
        if(op==='preview')timeline.preview(value,now);
        if(op==='visitor')timeline.preview(3,now,true);
        if(op==='click'&&shown){
            const {actorX}=Cutout.framing(shown,bubble);
            const x=value%512-actorX-9,y=(value>>9)-LIFE_TOP[shown.scene]-23;
            if(Math.hypot(x,y)<=27)timeline.interact('pet');
            else timeline.tap(now);
        }
        if(op==='rim'&&bubble)timeline.interact('rim');
        if(op==='story')timeline.interact(value===2?'second':'first');
        if(op==='weather'&&shown?.weatherKind&&shown.scene!==9)timeline.interact('weather');
        if(op==='pause')timeline.togglePause();
        if(op==='scroll'&&shown){
            timeline.seek(Math.max(420,Math.min(1410,shown.shown+value)));
            timeline.releaseSeek(now);
        }
    }
    MaruHome.load(new URLSearchParams(location.search).get('cat')).then(actor=>{
        name=actor;
        loaded=true;
    }).catch(error=>fault=error.message);
    
    return {draw,command};
})();
