import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
export async function load(web,catDir,mode='scene',id='mine'){
 const config={active:id,characters:{mine:{file:'mine.bin',combined:true,inbetweens:true,name:'我的猫'},doujia:{file:'doujia.bin',inbetweens:true,name:'豆荚'}}};
 const context=vm.createContext({console,Blob,Response,DecompressionStream,fetch:async path=>{
   if(path==='characters.json')return new Response(JSON.stringify(config));
   if(!/^(world|characters\/(mine|doujia)(-(props|motion|lunch))?)\.bin$/.test(path))throw Error(path);
   return new Response(readFileSync(path.startsWith('characters/mine')?join(catDir,path.slice(11)):join(web,path)));
 }});
 const js=['maru30-rules','tabby-motion','renderer','quiet','life','rim','motion','day','props','glass','cutout'];
 for(const name of js){
   let code=readFileSync(join(web,name+'.js'),'utf8');
   if(name==='cutout'){
    code=code.replace('[7,5,7,1,7]','[7,5,7,1,7],[0,0,7,0,0]');
    for(const [a,b] of [
      ['return {render,framing};','return {render,framing,sceneClock,background};'],
      ['if(actorPixel!==key)color=actorPixel;', 'if(actorPixel!==key){color=actorPixel;globalThis.mask[at]=1;}'],
      ['BubbleGlass.draw(world,pixels,width,height,glass,viewShift);','return world;'],
      ...(mode==='round'?[['if(bubble)color=sceneClock','if(false)color=sceneClock']]:[])
    ]){if(!code.includes(a))throw Error('渲染接口变化 '+a);code=code.replace(a,b);}
   }
   vm.runInContext(code,context,{filename:name+'.js'});
 }
 const api=vm.runInContext('({ClockMount,maruStops,MaruHome,Cutout,day:DoujiaDay,pose:maruPoseFrameMs,cues:readerCues})',context);
 const {MaruHome,day:{samples},pose}=api;
 await MaruHome.load(id);
 const arts=[];
 for(let i=0;i<10;i++){
   const a=MaruHome.assets(i);await a.ready;
   if(a.id!==id||a.error)throw Error(a.error||'角色选择失败');
   arts.push(a);
 }
 context.mask=new Uint8Array(264*174);
 function state(i,t,story=0){
   const shown=samples[i],focus=MaruHome.centeredFocus(shown);
   return {scene:i,shown,focus,x:MaruHome.actorX(shown,focus),ambient:4,frame:Math.floor(t/pose[i])%12,story,propFrame:story?Math.floor(t/80):-1,lunchFrame:-1,lunchIdle:-1,guest:-1,event:-1,motion:story?{mid:t%80>=40&&t<6320}:null};
 }
 return {...api,arts,mask:context.mask,state};
}
