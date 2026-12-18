import {orangeLayers,orangeFace,paws} from './grids.mjs';
export function newCat(id,box){
 const {seat,step,stride,nap,mouth}=orangeLayers();
 const [outline,stripe,coat,paw,shine]=paws;
 const floor=[112,128,121,122,119,119,119,128,128,134];
 const dot=(x,y,c)=>box(x,y,2,2,c);
 function sit(scene,{dx=0,dy=0,blink=false,call=false,lick=0,turn=0,tilt=0,depth=0,tail=0,ground=floor[scene],loose=false}={}){
   // An anchored muzzle keeps each breed in contact with the existing food and cup.
   const target=[144,143,144,146,143,143,144,143,144,143][scene];
   const left=loose?132-seat.w:target-mouth[0]*2;
   const top=ground-84,chin=mouth[1]+3;
   if(!loose){
     {
       // Bring the muzzle to the prop only while leaning in.
       if(scene===0)dy+=Math.min(8,2+Math.max(0,dy));
       if(scene===3)dy+=Math.min(6,Math.max(0,dy));
     }
   }
   const shift=(x,y)=>{
     const k=Math.min(1,Math.max(0,(41-y)/(41-chin)));
     const sway=x<seat.w*.27&&y>chin+2?Math.max(0,Math.min(1,(38-y)/6)):0;
     return [left+x*2+Math.round((dx+turn)*k+tail*sway),top+y*2+Math.round((dy+tilt*(x-mouth[0]+2)/12)*k+depth*Math.min(1,(41-y)/18))];
   };
   for(let [x,y,c,closed] of seat.data){
     c=orangeFace(x,y,c,blink,call||lick);
     const [xx,yy]=shift(x,y);
     // Bridge any extra pixel rows introduced by the tilt.
     const [nx]=shift(x+1,y),[,ny]=shift(x,y+1);
     if(yy<ground)box(xx,yy,Math.max(2,nx-xx),Math.min(ground-yy,Math.max(2,ny-yy)),c);
   }
   const [mx,my]=shift(...mouth);
   if(lick){box(mx-1,my,4,lick+1,0x8249);box(mx,my+1,3,lick,0xf472);}
   return [mx,my];
 }
 // Sample in destination order. Forward shifts leave holes in paws and backs.
 function warp(layer,left,ground,source){
    const {w,h,data}=layer;
    if(!layer.map){
       layer.map=new Int32Array(w*h).fill(-1);
       for(const [x,y,c] of data)layer.map[y*w+x]=c;
    }
    for(let y=-3;y<h;y++)for(let x=-3;x<w+3;x++){
       const [u,v]=source(x,y);
       if(u<0||u>=w||v<0||v>=h)continue;
       const c=layer.map[v*w+u];
       if(c>=0)dot(left+x*2,ground+(y-h)*2,c);
    }
 }
 const sat=x=>Math.max(0,Math.min(1,x));
 function walk(scene,phase,stop=false){
   warp(phase&&stride?stride:step,92,floor[scene],(x,y)=>{
      if(stop)return [x+(y>22&&x>28?1:0),y-(x>26?Math.round(1+2*sat((y-17)/6)):0)];
      if(!phase)return [x,y];
      const p=sat((y-19)/8);
      const dx=y<17&&x<10?Math.round((17-y)/7):
          Math.round(p*(x<11?1:x<19?-1:x<29?1:-1));
      const dy=y<19?-1:Math.round(p*(x<11?-1:x<19?0:x<29?-2:1));
      if(stride)return [x-(y<17&&x<10?dx:0),y+(y<19?1:0)];
      return [x-dx,y-dy];
   });
 }
 function sleep(scene,pulse=0,{ear=0,lift=0,lean=0}={}){
   warp(nap,91+lean,floor[scene],(x,y)=>{
     const breath=Math.round(pulse*sat((22-x)/6)*sat((18-y)/7));
     const head=sat((x-13)/6)*sat((24-y)/5);
     const flick=ear*sat((x-27)/4)*sat((13-y)/4);
     return [x,y+breath+Math.round(head*lift+flick)];
   });
 }
 return {id,outline,stripe,coat,paw,shine,sit,walk,sleep,floor};
}
