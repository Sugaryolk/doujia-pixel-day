// Keep the full-color panorama in world coordinates as it pans behind Doujia.
const MaruHome = (() => {
    const starts=maruStops.map(s=>s[0]);
    const scenes=new Map();
    const ambientFrames=24,worldBlocks=1+ambientFrames,actorBlocks=maruBlockCount-worldBlocks;
    let world,config,current,request=0;
    async function load(preferred) {
        config=await readLocal('characters.json','json');
        if(!Object.hasOwn(config.characters??{},config.active))throw Error('找不到当前角色配置');
        world=await archive('world.bin',worldBlocks,true);
        if(preferred && preferred!==config.active && Object.hasOwn(config.characters,preferred)){
            try{return await choose(preferred)}catch(e){console.warn(e.message)}
        }
        return choose(config.active);
    }
    // Keep drawing the old cat while the requested pack and current scene decode.
    async function choose(id,scene){
        if(!Object.hasOwn(config.characters,id))throw Error('找不到角色');
        const ticket=++request,actor=config.characters[id];
        if(current?.id===id)return actor.name;
        if(typeof actor.name!=='string' || typeof actor.file!=='string' || !/^[a-z0-9_-]+[.]bin$/.test(actor.file))
            throw Error('角色名称或角色包路径无效');
        const [pack,props,food,extra]=await Promise.all([
            archive('characters/'+actor.file,actor.combined?286:actorBlocks,false),
            id==='doujia'?archive('characters/doujia-props.bin',161,false):null,
            id==='doujia'?archive('characters/doujia-lunch.bin',81,false,1):null,
            actor.inbetweens?archive('characters/'+actor.file.replace('.bin','-motion.bin'),80,false,21):null
        ]);
        const next={id,pack,props,food,extra};
        const first=decodeScene(scene??0,next);
        await first.ready;
        if(ticket!==request)return null;
        if(first.error)throw Error(first.error);
        current=next;
        scenes.clear();
        scenes.set(scene??0,first);
        return actor.name;
    }

    async function readLocal(path,type){
        const response=await fetch(path,{cache:'no-store'});
        if(!response.ok)throw Error('无法打开本地资源 '+path);
        return response[type]();
    }

    async function archive(path,blocks,clock,count=starts.length){
        const bytes=new Uint8Array(await readLocal(path,'arrayBuffer'));
        const header=count*blocks*16,end=bytes.length-(clock?60*6*2:0);
        if(end<=header)throw Error('资源包不完整 '+path);
        return {bytes,table:new DataView(bytes.buffer),header,end,blocks,cache:new Map()};
    }
    const worldScale=800/290;
    // Long reading holds separate short page-turn poses. Times are in ms.
    function trainFrames(elapsed,reacting){
        const reading=elapsed%28000;
        const actor=reacting?11:readerCues.find(([end])=>reading<end)[1];
        const trip=elapsed%12300;
        const ambient=trip<5600?Math.floor(trip/350):trip<9100?16:
            17+Math.min(6,Math.floor((trip-9100)*7/3200));
        return [actor,ambient];
    }
    function sceneAt(minute){
        let i=starts.length-1;
        while(i>0 && minute>=420 && minute<starts[i])i--;
        return i;
    }
    async function unpack(pack,index){
        const {table,bytes,header,end,cache}=pack;
        const n=index*16,[x,y,w,h]=[0,2,4,6].map(k=>table.getUint16(n+k,true));
        const offset=header+table.getUint32(n+8,true),length=table.getUint32(n+12,true);
        if(!length || offset+length>end || !w || !h || x+w>512 || y+h>174)
            throw Error('场景或角色包的像素索引超出范围');
        if(!cache.has(offset)){
            const compressed=new Blob([bytes.subarray(offset,offset+length)]);
            cache.set(offset,new Response(compressed.stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
        }
        const pixels=new Uint16Array(await cache.get(offset));
        if(pixels.length!==w*h)throw Error('像素图层数据不完整');
        return {pixels,x,y,w,h};
    }
    function assets(scene){
        if(!scenes.has(scene))scenes.set(scene,decodeScene(scene,current));
        return scenes.get(scene);
    }
    function decodeScene(scene,{id,pack,props,food,extra}){
            const record={frames:[],ambient:[],id};
            const base=scene*pack.blocks,combined=pack.blocks===286;
            const rows=(source,start,count)=>source?
                Promise.all(Array.from({length:count},(_,i)=>unpack(source,start+i))):null;
            record.ready=Promise.all([
                rows(world,scene*worldBlocks,worldBlocks),
                rows(pack,base,actorBlocks),
                rows(combined?pack:props,combined?base+44:scene*161,161),
                scene===3?rows(combined?pack:food,combined?base+205:0,81):null,
                rows(extra,scene*160,160),scene===3?rows(extra,1600,80):null
            ]).then(([background,actor,props,food,mid,midFood])=>{
                if(id==='doujia'){
                    // At closing time the idle pose stretches with eyes shut.
                    // Use the relaxed, open-eyed seated pose for that scene.
                    const resting=actor[scene===6?31:0];
                    actor=actor.map((f,i)=>scene!==9 && i>=31 && i<=38
                        ? TabbyMotion.roundEyes(TabbyMotion.lookPose(resting,scene,i-31),i<35?-1:1)
                        : TabbyMotion.roundEyes(i>=15 && i<=30 ? TabbyMotion.repair(f,i,scene) : f));
                    props=props.map(f=>TabbyMotion.roundEyes(f));
                    food=food?.map(f=>TabbyMotion.roundEyes(f))??null;
                    mid=mid?.map(f=>TabbyMotion.roundEyes(f));
                    midFood=midFood?.map(f=>TabbyMotion.roundEyes(f));
                }
                record.mid=mid;
                record.midFood=midFood;
                record.food=food;
                record.props=props;
                record.panorama=background[0];
                record.ambient=background.slice(1);
                record.frames=actor.slice(0,12);
                record.replies=actor.slice(12,15);
                record.roam=actor.slice(15,31);
                record.moments=actor.slice(31);
            }).catch(e=>{record.error=e.message;console.error(e)});
        return record;
    }
    function overlay(layer,x,y,base){
        x-=layer.x;y-=layer.y;
        if(x<0 || x>=layer.w || y<0 || y>=layer.h)return base;
        const pixel=layer.pixels[y*layer.w+x];
        return pixel===0xf81f?base:pixel;
    }
    function actorX(minute,focus,roam=-1,elapsed=0){
        const scene=sceneAt(minute),stop=maruStops[scene];
        const away=maru_roam_destination(scene,elapsed,stop[7],stop[8]);
        return (maru_roam_x(scene,roam,stop[6],away)-Math.round(222*focus))*worldScale;
    }
    function centeredFocus(minute){
        return Math.max(0,Math.min(1,(maruStops[sceneAt(minute)][6]-145)/222));
    }
    const digits=new Uint32Array(6);
    function timeRows(minute){
        const hours=Math.floor(minute/60),mins=minute%60;
        const {table,end}=world;
        for(let y=0;y<6;y++){
            const colon=y===1||y===4?1<<11:0;
            digits[y]=(table.getUint16(end+(hours*6+y)*2,true)<<13)
                |colon|table.getUint16(end+(mins*6+y)*2,true);
        }
        return digits;
    }
    return {load,choose,assets,sceneAt,trainFrames,overlay,actorX,centeredFocus,timeRows};
})();
