// Regenerate both native and desktop action packs from Doujia's original frames.
import {readFileSync,writeFileSync} from 'node:fs';
import {inflateSync,deflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {newCat} from './rig.mjs';
import {pathToFileURL} from 'node:url';
import {resolve,sep} from 'node:path';
const id='mine',pet=newCat('orange',box);
let idle=-1;
const root=pathToFileURL(resolve(process.argv[3])+sep);
const src=readFileSync(process.argv[4]),key=0xf81f;
const cache=new Map();
function get(scene,frame,x,y){
 const i=(scene*44+frame)*16;
 if(!cache.has(i)){
    const [x0,y0,w,h]=[0,2,4,6].map(k=>src.readUInt16LE(i+k));
    const start=7040+src.readUInt32LE(i+8);
    cache.set(i,{x0:x0+68,y0:y0-18,w,h,raw:inflateSync(src.subarray(start,start+src.readUInt32LE(i+12)))});
 }
 const a=cache.get(i);
 x-=a.x0;y-=a.y0;
 return x<0||y<0||x>=a.w||y>=a.h?key:a.raw.readUInt16LE((y*a.w+x)*2);
}
const sat=x=>Math.min(1,Math.max(0,x)),ease=x=>(x=sat(x),x*x*(3-2*x)),mix=(a,b,x)=>a+(b-a)*x,
    ramp=(t,a,b)=>ease((t-a)/(b-a)),pulse=(t,a,b,c,d)=>ramp(t,a,b)-ramp(t,c,d),
    clampRound=Math.round;
const ink=0x4186,outline=0x5a48,fur=0xb4ce,light=0xd5b1,brown=0x8b8b,cream=0xeed6,toast=0xc48e,peach=0xcdb3;
const W=176,ox=68;
let pix;
function put(x,y,c){x=Math.round(x);y=Math.round(y);if(x>=ox&&x<ox+W&&y>=0&&y<156)pix[y*W+x-ox]=c}
function box(x,y,w,h,c){
 x=Math.round(x);y=Math.round(y);w=Math.round(w);h=Math.round(h);
 for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)put(i,j,c);
}
function line(x1,y1,x2,y2,col,w=1){
 let n=Math.max(1,Math.ceil(Math.hypot(x2-x1,y2-y1)));
 for(let i=0;i<=n;i++)box(mix(x1,x2,i/n),mix(y1,y2,i/n),w,w,col);
}
function poly(coords,c){
 let top=Math.ceil(Math.min(...coords.map(p=>p[1]))),end=Math.ceil(Math.max(...coords.map(p=>p[1])));
 for(let y=top;y<end;y++){
  let hits=[];
  for(let i=0;i<coords.length;i++){
   const [a,b]=coords[i],[d,e]=coords[(i+1)%coords.length];
   if((b<=y&&y<e)||(e<=y&&y<b))hits.push(a+(d-a)*(y-b)/(e-b));
  }
  hits.sort((a,b)=>a-b);
  for(let i=0;i<hits.length;i+=2)box(Math.round(hits[i]),y,Math.round(hits[i+1])-Math.round(hits[i]),1,c);
 }
}
function stamp(x,y,pattern,pal,zoom=2,flip=false){
 pattern.forEach((row,j)=>Array.from(row).forEach((s,i)=>{
  if(s!=='.')box(x+(flip?row.length-i-1:i)*zoom,y+j*zoom,zoom,zoom,pal[parseInt(s,16)]);
 }));
}
function paw(x,y,flip=false,shade=false){
 stamp(Math.round(x)-7,Math.round(y)-6,['..111..','.13541.','1355441','1444441','1424241','.11111.'],
 pet?[0,pet.outline,pet.stripe,pet.coat,pet.paw,pet.shine]:[0,outline,brown,light,shade?0xbcaf:peach,shade?0xd591:cream],2,flip);
}
// Short overlapping cuffs keep both paws attached to the original shoulder.
function cuff(x,y,bx,by,flip=false){
 const [ outline,brown,light,fur]=pet?[pet.outline,pet.stripe,pet.paw,pet.coat]:[0x5a48,0x8b8b,0xd5b1,0xb4ce];
 const dx=flip?-1:1;
 const elbow=x-dx*4,ey=by+(y-by)*.65;
 const pts=[[bx-7,by],[bx+5,by-1],[elbow+7,ey-2],[x+5,y+2],[x-4,y+4],[elbow-6,ey+3]];
 poly(pts,outline);
 poly([[bx-5,by],[bx+3,by],[elbow+5,ey],[x+3,y],[x-3,y+2],[elbow-4,ey+2]],fur);
 line(elbow-4,ey-2,elbow+2,ey-3,brown,2);
 line(elbow-4,ey+1,elbow-1,ey+1,light,2);
}
function face(scene,dx,dy,blink=0,lick=0){
 if(pet)return drawSeat(scene,0,{dx,dy,blink,lick});
 const b={2:[87,[[134,75],[156,69]]],3:[85,[[133,72],[153,68]]],8:[91,[[131,78],[153,72]]]}[scene];
 dx=Math.round(dx);dy=Math.round(dy);
 const boundary=x=>b[0]-(x<124?4:x<130?2:0);
 const eyes=b[1];
 if(scene===2){
    poly([[117,82],[151,80],[149,94],[123,94]],brown);
    box(125,83,21,9,fur);box(132,85,9,4,toast);
 }else if(scene===8){
    poly([[122,87],[151,89],[154,104],[121,104]],brown);
    poly([[123,88],[148,90],[150,99],[129,99]],fur);
    line(126,94,136,99,0x93ec,2);line(148,95,137,99,0x93ec,2);
 }
 for(let y=32;y<=b[0];y++)for(let x=110;x<=171;x++){
    if(y>boundary(x))continue;
    let col=get(scene,0,x,y);
    if(col===key)continue;
    if(blink)for(const [ex,ey] of eyes){
      if(x<ex-5||x>=ex+5||y<ey-5||y>ey+4)continue;
      if([0x5a07,0x20c4,0xccca,0xde33].includes(col))col=y>ey?0xc48e:0xbd0f;
    }
    put(x+dx,y+dy,col);
 }
 if(blink)for(const [ex,ey] of eyes){
   const x=ex+dx-4,y=ey+dy;
   box(x,y,2,2,outline);box(x+2,y+1,5,2,0x3105);box(x+7,y-1,2,2,outline);
 }
 if(lick>0){box(145+dx,77+dy,5,lick+1,0x8229);box(146+dx,78+dy,3,lick,0xf472)}
}
function base(scene){
 pix=new Uint16Array(W*156).fill(key);
 if(pet)return;
 const low=scene===2?87:scene===3?85:91;
 for(let y=79;y<155;y++)for(let x=78;x<190;x++){
   if(y<=low-(x<124?4:x<130?2:0)&&x>=110)continue;
   let c=get(scene,0,x,y);if(c===key)continue;
   if(scene===2&&x>=116&&y>=99&&y<=120)continue;
   if(scene===8&&x>=122&&y>=94&&y<118)continue;
   if(scene===3&&x>=142&&x<=159&&y>=110&&y<124)continue;
   put(x,y,c);
 }
 if(scene===2){
   poly([[115,96],[148,95],[154,112],[115,116]],outline);
   poly([[116,96],[146,96],[151,110],[116,114]],fur);
   box(117,98,6,4,brown);
 }else if(scene===3){
   for(let y=114;y<124;y++)box(141,y,19,1,get(3,0,137,y));
 }else{
   poly([[120,94],[152,91],[159,120],[119,120]],outline);
   poly([[122,94],[150,94],[154,110],[122,110]],fur);
 }
}
function keyboard(t){
 base(2);
 const hits=[[.62,0],[1.02,1],[1.36,0],[1.74,1],[2.26,0],[2.64,1],[2.96,0],[3.52,1],[3.92,0],[4.50,1]];
 const hit=i=>hits.filter(h=>h[1]===i).reduce((a,[p])=>a+pulse(t,p-.15,p,p+.07,p+.22),0);
 const l=hit(0),r=hit(1),finish=hit(1)*pulse(t,4.2,4.3,4.8,4.9);
 const done=idle>=0?0:hits.filter(([p])=>t>=p).length;
 const lean=pulse(t,.24,.62,4.56,4.92),look=pulse(t,4.58,5.04,5.93,6.34);
 face(2,lean+look*3,2*lean+Math.max(l,r)-look,(t>2&&t<2.15)||(t>5.4&&t<5.63));
 // A physical terminal. Each strike adds a line to the tiny cat drawing.
 const x=165,y=79;
 box(x+14,112,6,7,0x52ec);box(x+9,117,16,3,0x424a);
 box(x+2,y,30,35,0x31a9);box(x,y+2,34,31,0x31a9);
 box(x+2,y+2,30,30,0x85b4);box(x+3,y+3,28,26,0x1948);
 box(x+4,y+4,26,2,0x320c);box(x+5,y+4,4,1,0x9777);box(x+27,y+30,3,1,done===10?0x8fad:0xff57);
 const kitten=['11......11','121....121','1221111221','1222222221','1232222321','1232222321','1222442221','.12222221.','..111111..'];
 if(t<6.14){
   let m=kitten.slice(0,Math.min(9,done));
   if(done===10 && t>5.14&&t<5.58)m[4]='1222222221',m[5]='1233223321';
   if(t>5.8)m=m.slice(0,Math.floor(9*(6.14-t)/.34));
   stamp(x+7,y+8,m,[0,0xffbc,0xf50a,0x29a8,0xb2c7]);
   if(done<9&&Math.floor(t*6)%2===0)box(x+7,y+8+2*done,4,1,0x97bb);
 }
 box(111,109,54,12,ink);box(113,107,50,12,0x3969);box(113,117,50,2,0x5b2d);
 for(let j=0;j<2;j++)for(let i=0;i<8;i++){
   let p=i===2?l:i===5?r-finish:i===7?finish:0,xx=114+6*i,yy=108+j*4;
   box(xx,yy+1,5,3,0x5b6d);
   box(xx,yy+Math.round(p*2),5,2,i===7?0xecea:p>.6?0xffb0:0xa616);
 }
 const lx=127+2*Math.round(Math.sin(t*5)*lean),rx=146+Math.round(pulse(t,4.18,4.5,4.72,4.95)*10);
 cuff(lx,102+5*l,123,95);cuff(rx,102+5*r,148,95,true);
 paw(lx,102+5*l);paw(rx,102+5*r,true);
}
function bowl(cx,cy,fill,t,steam){
 const x=Math.round(cx),y=Math.round(cy);
 if(steam>0)for(let j=0;j<2;j++)for(let i=0;i<10;i++){
   let a=(t*9+j*4+i)%15;
   if(a<12&&i<6&&a<steam*12)box(x+4+j*6+Math.round(1.7*Math.sin(a*.5)),y-9-a,1,2,0xffba);
 }
 stamp(x-16,y-4,['..111111111111..','.13333333333331.','1334444444444331','1223333333333221','.12222222222221.','.15666555555571.','..165585585571..','...1555555571...','....11111111....','.....122221.....','.....111111.....'],
 [0,0x4188,0xc75b,0x8c31,0x732a,0x44b5,0x96fd,0x3af0,0xff58]);
 if(fill){
   let high=fill===2?9:5;
   for(let j=0;j<high;j++){
      const w=12-Math.round(9*(j/high)**2);
      box(x-w,y-j,w*2,1,j<2?0xeef5:0xffbb);
   }
   box(x-6,y-high+2,4,3,0xf4ac);box(x+4,y-high+3,3,2,0x7d6b);
   if(fill===2)box(x+1,y-3,4,3,0xec4c);
 }
}
function lunch(t){
 base(3);
 const raise=pulse(t,.96,1.8,3.90,4.76),hold=pulse(t,.42,.96,4.76,5.4);
 const first=pulse(t,1.77,2.04,2.3,2.62),second=pulse(t,2.85,3.16,3.5,3.86);
 const sip=first+second,lean=pulse(t,.16,.95,4.82,5.42);
 const nibble=pulse(t,5.04,5.19,5.27,5.49);
 const cx=148+Math.round(5*(1-raise)),cy=Math.round(104-13*raise-1*sip);
 const cl=t>1.82&&t<2.55||t>2.98&&t<3.8||t>5.1&&t<5.63;
 face(3,Math.round(2*lean),Math.round(3*lean+5*sip-2*nibble),cl,Math.round(4*nibble));
 const ax=Math.round(mix(129,cx-14,hold)),bx=Math.round(mix(160,cx+13,hold));
 const ay=Math.round(mix(112,cy+6,hold)),by=Math.round(mix(110,cy+5,hold));
 box(137,120,30,2,0x9b4b);
 if(raise<.12)box(144,118,17,2,0x824a);
 cuff(ax,ay,128,96);cuff(bx,by,152,96,true);
 bowl(cx,cy,0,t,1-raise);
 // The soup leans towards the near lip just as the muzzle meets the bowl.
 const level=cy-1+Math.round(1.5*sip);
 box(cx-11,level-1,22,3,0xee0b);
 box(cx-9,level+1,18,1,0xe4a8);
 box(cx-9+Math.round(sip*3),level-2,5,2,0xff99);
 box(cx+4-Math.round(sip*3),level-1,3,2,0x9571);
 box(cx-2,level-2,3,2,0xfa69);
 if(sip>.2){
   box(cx-2,level-4,3,3,0xff33);
   box(cx,level-6,2,3,0xff37);
 }
 paw(ax,ay);paw(bx,by,true,true);
}
function reading(t,scene=8,bookmark=false){
 base(scene);
 const lift=pulse(t,1.03,1.82,3.65,4.56);
 const u=ramp(t,1.54,3.98),turn=Math.sin(u*Math.PI),fold=2*u-1;
 const head=pulse(t,.28,1.1,4.45,5.16),back=pulse(t,2,3.58,5.1,6.28);
 face(scene,Math.round(2*head-4*back),Math.round(2*head+turn+Math.sin(t*3)*.7),t>1.06&&t<1.3||t>4.27&&t<4.51||t>5.74&&t<5.89);
 const spine=143,top=108;
 // The book is anchored at the spine. Both boards and the gilt edges keep their perspective.
 const cover=0x3b6e,shade=0x328b;
 // Tipped page block behind the turning leaf.
 for(let d=-1;d<=1;d+=2)for(let i=0;i<21;i++){
   const x=spine+i*d,y=100-Math.round(i*.39);
   box(x,y,1,8,0xe5ce);box(x,y,1,4,0xff79);
   if(i>=3&&i<15&&i!==8)put(x,y+2,0xc4ae);
 }
 for(let d=-1;d<=1;d+=2){
   for(let i=0;i<23;i++){
     const x=spine+i*d,y=top-Math.floor(i*.38);
     box(x,y-3,1,23,ink);
     if(i===22)continue;
     box(x,y-2,1,4,0xe5ae);box(x,y-3,1,2,0xff9b);
     box(x,y+1,1,17,i>17?shade:cover);
     if(i>2&&i<19){box(x,y+2,1,1,0x7671);box(x,y+16,1,1,0x324a)}
     if(d===1&&i>=6&&i<14)box(x,y+6,1,1,0xf60f);
   }
 }
 box(141,108,5,18,0x21a8);box(142,109,3,15,0x6c52);
 for(const y of [110,120])box(142,y,3,2,0xf650);
 // Front edges bow as the leaf goes vertical. A warm reverse is revealed past halfway.
 if(u>0&&u<1){
    // A page hinged along the binding with the outside corner curled towards the reader.
    const ax=143-20*fold,ay=93-12*turn,edge=4+9*turn;
    const topMid=143-9*fold+5*turn;
    const page=[[143,101],[topMid,97-11*turn],[ax,ay],[ax+turn*2,ay+edge],[topMid+turn*3,101-3*turn],[143,106]];
    poly(page,0xff99);
    line(143,100,topMid,97-11*turn,0xcca9);
    line(topMid,97-11*turn,ax,ay,0xcca9);
    line(ax,ay,ax+turn*2,ay+edge,0xd5d1);
    line(ax+turn*2,ay+edge,topMid+turn*3,101-3*turn,0xe50c,2);
    if(turn>.27)for(let i=1;i<=2;i++){
       line(topMid+1,98-11*turn+2*i,mix(topMid,ax,.70)+1,mix(97-11*turn,ay,.70)+2*i,0xc590);
    }
 }
 const x=162-Math.round(15*pulse(t,1.89,2.98,3.15,4.13)),y=109-Math.round(11*lift+2*turn);
 if(lift>.06){
   poly([[159,109],[165,109],[x+5,y-1],[x-3,y+1],[x-2,y+5]],outline);
   poly([[161,108],[164,108],[x+4,y+2],[x+1,y+3]],fur);
 }
 if(!bookmark)paw(x,y,true,true);
 paw(123,111+Math.round(2*turn),false);
}

// The moving portion is rendered before compression. No live skeleton stretching on either platform.
function original(s,frame=0,drop=()=>false){
 pix=new Uint16Array(W*156).fill(key);
 if(pet){
   if(s===9)sleepingPose(frame);
   else drawSeat(s,frame);
   return;
 }
 for(let y=24;y<151;y++)for(let x=80;x<186;x++){
   const p=get(s,frame,x,y);
   if(p!==key&&!drop(x,y))put(x,y,p);
 }
}
function circle(cx,cy,r,c){
 for(let j=-r;j<=r;j++){
   let w=Math.round(Math.sqrt(r*r-j*j));box(cx-w,cy+j,w*2+1,1,c);
 }
}
function morning(t,alt){
 const h=pulse(t,.86,1.93,3.87,4.95),sip=pulse(t,1.82,2.2,2.77,3.03)+(alt?pulse(t,3.08,3.28,3.57,3.9):0);
 original(0,sip>.4?5:0,(x,y)=>x>=128&&y>=79&&y<101);
 if(!pet){
 poly([[126,77],[155,77],[155,101],[126,102]],outline);
 poly([[128,78],[153,78],[153,99],[129,100]],fur);
 poly([[131,80],[151,79],[146,95],[140,98],[136,93]],light);
 line(128,87,134,90,brown,2);line(129,92,134,94,brown,2);
 }
 const x=149-4*h,y=84-h*12-2*sip-(pet&&pet.id==='orange'?4*h:0);
 cuff(x-11,y+7,129,82);cuff(x+9,y+7,152,83,true);
 stamp(x-12,y,['.1111111111...','133333333331..','1244444444211.','12222222222121','125552222221.1','12555222222121','1255522222211.','.1222222221...','.1111111111...'],[0,ink,0x5492,0xc739,0x9208,0x970f]);
 paw(x-12,y+8);paw(x+10,y+8,true,true);
 if(h<.4)for(let i=0;i<2;i++)for(let j=0;j<10;j++){
    const z=(j+Math.round(t*6))%13;
    if(z<7)box(x+9+i*5+Math.round(Math.sin(z*.6)),y-z-1,1,2,0xffba);
 }
}
function commute(t,alt){
 const h=pulse(t,.72,1.55,4.4,5.18),push=pulse(t,1.5,1.71,1.96,2.16)+pulse(t,3,3.27,3.5,3.76);
 const nod=Math.sin((t-1.6)*5)*h;
 original(1,h>.95?(nod>.22?3:2):0);
 const x=133-13*h+push*2,y=113-23*h+2*nod;
 // Ear cushion, brass pivot, and paw overlap. The band itself stays under the fur.
 if(pet||h>.03){
   circle(120+push,87+nod,9,0x31a9);
   circle(120+push,87+nod,7,0x546e);
   circle(120+push,87+nod,5,push>.2?0xc771:0x7d53);
   box(115+push,84+nod,3,4,0x9eb6);
 }
 cuff(x,y,127,102,true);
 paw(x,y,true,true);
 if(alt&&h>.4)box(117,84+nod,3,2,0xff13);
}
function sketch(t,alt){
 const u=ramp(t,.9,4.88),h=pulse(t,.34,.94,4.9,5.65);
 original(4,t>2.8&&t<3?6:0,(x,y)=>y>=85&&x>=125&&x<151);
 if(!pet)box(125,85,26,20,fur);
 poly([[124,98],[163,98],[168,118],[119,118]],ink);
 poly([[126,99],[161,99],[166,116],[121,116]],0xff37);
 const pts=alt?[[126,111],[131,104],[136,109],[144,101],[155,112],[162,111]]:[[126,111],[130,103],[136,108],[143,108],[150,102],[155,112],[150,114],[132,114],[126,111]];
 const z=u*(pts.length-1),j=Math.min(pts.length-2,Math.floor(z));
 const x=mix(pts[j][0],pts[j+1][0],z-j),y=mix(pts[j][1],pts[j+1][1],z-j);
 const pen=alt?0x3472:0xba66;
 for(let k=0;k<j;k++)line(...pts[k],...pts[k+1],pen,2);
 line(...pts[j],x,y,pen,2);
 if(u>.95&&!alt){box(135,110,2,2,ink);box(145,110,2,2,ink);}
 const px=mix(132,x-7,h),py=mix(92,y-11,h);
 cuff(px,py,129,86);
 line(px-5,py-9,px+7,py+11,ink,4);
 line(px-4,py-8,px+7,py+9,0xf5ab,2);
 box(px-5,py-10,4,4,0xe391);
 paw(px,py);
}
function proofread(t,alt){
 const h=pulse(t,.4,1.42,4.78,5.68);
 const sweep=pulse(t,1.5,2.64,3.3,4.6);
 original(5,t>3.45&&t<3.61?6:0);
 box(140,83,23,24,outline);box(142,84,19,21,0xff59);
 for(let k=0;k<4;k++)box(144,88+4*k,10+(k%2)*3,1,0xb46d);
 const x=Math.round(mix(123,144+10*sweep,h)),y=Math.round(mix(109,89+6*sweep,h));
 const hx=x-10,hy=y+11;
 cuff(hx,hy,127,93);
 line(x-4,y+5,hx-3,hy+2,ink,4);line(x-3,y+5,hx-2,hy+1,0xb488,2);
 circle(x,y,10,0x31a8);circle(x,y,8,0x94b1);circle(x,y,7,0xb6d9);
 if(h>.7){
    box(x-5,y-3,10,2,0x5b0e);box(x-5,y+2,8,2,0x5b0e);
    if(sweep>.7){box(x+1,y-3,3,2,alt?0x2cee:0xd226);box(x,y+2,4,2,0xd226);}
 }
 box(x-4,y-5,4,2,0xffdd);box(x-5,y-3,2,2,0xffdd);
 paw(hx,hy,true);
}
function pencil(x,y,m,alt){
 box(x-14,y+4,29,2,0x9250);
 box(x-14,y-2,25,6,ink);box(x-13,y-1,22,4,alt?0x2cba:0xf509);
 box(x-13,y-1+Math.round(m*2),22,1,0xff36);
 box(x+8,y-1,4,4,0xf307);box(x+6,y-1,2,4,0xfeb2);
 box(x-16,y,3,2,0xe611);box(x-18,y,2,2,ink);
}
function closeDay(t,alt){
 const out=ramp(t,1,2.42),back=ramp(t,3.43,4.94),reach=pulse(t,2.46,3.3,3.78,4.85);
 const roll=out-back,press=pulse(t,.59,.93,1.34,1.72);
 original(6,roll>.5?36:32,(x,y)=>x>=120&&y>=91&&y<115);
 if(!pet){
 poly([[118,90],[151,89],[158,115],[120,115]],outline);
 poly([[121,91],[149,91],[153,113],[121,113]],fur);
 poly([[130,91],[147,91],[143,110],[133,109]],light);
 line(135,94,141,95,brown,2);
 }
 const x=138+21*roll;
 const px=128+press*8,py=101+press*7;
 const rx=150+reach*9,ry=102+reach*6;
 cuff(px,py,125,91);cuff(rx,ry,150,94,true);
 pencil(x,115,Math.sin(roll*14)*.5+.5,alt);
 paw(px,py);paw(rx,ry,true);
}
function trainBook(t,alt){
 const h=pulse(t,.68,1.45,4.0,5.28),u=pulse(t,1.31,2.38,3.78,4.92);
 if(pet)reading(0,7,true);
 else original(7,t>3.41&&t<3.63?3:0,(x,y)=>x>=158&&y>=102&&y<115);
 const x=161-u*16,y=105-h*13+u*3;
 if(h>.03){
   const tab=alt?0xfee8:0xf248, depth=5+Math.round(13*ramp(t,2.3,3.31));
   box(x-3,y-2,7,depth,0x6946);
   box(x-2,y-1,5,depth,tab);
   box(x-1,y+2,3,2,0xff73);
   box(x,y+depth-2,1,2,0x6946);
 }
 cuff(x+2,y+2,156,109,true);paw(x+2,y+2,true,true);
}
function toy(x,y,alt){
 stamp(x,y,['......11......','..111133111.11','.1223223222121','12332443222221','12232223222121','.1332333221.11','..11111111....'],[0,0x4188,alt?0x7655:0x761b,0xeffa,0x38e8]);
}
function dream(t,alt){
 const h=pulse(t,.96,2.3,3.91,5.72),knead=pulse(t,2.17,2.45,2.76,3.06)+pulse(t,3.16,3.45,3.63,3.84);
 original(9,Math.floor(t*1.8)%12);
 const x=112+h*9, y=124-h*4;
 toy(x,y,alt);
 const px=x+16,py=y+1+knead*2;
 stamp(px-6,py-5,['.11111.','1233321','1332331','1232321','.11111.'],pet?[0,pet.outline,pet.coat,pet.paw]:[0,0x51cb,0x944f,0xddb3]);
}


// Desktop lunch. The plate stays fixed; both cuffs are connected to the
// shoulders, and the bite changes the silhouette as the rice moves away.
function serving(){
 box(132,119,41,3,0x924b);
 box(128,113,47,6,ink);box(131,111,41,10,ink);
 box(130,114,43,3,0x96fa);box(133,113,37,6,0x5456);
 box(134,113,35,3,0xdffb);box(136,114,31,2,0x9676);
 box(132,116,38,1,0xe7fb);
 box(134,118,8,1,0xad9a);
}
function rice(x,y,bite){
 const rows=[
 '..111111111111..',
 '.12223333333221.',
 '1223334554333221',
 '1233334554333321',
 '1233334554333321',
 '1236334444333631',
 '.12333333333331.',
 '.13373333333321.',
 '..133388883321..',
 '..133388883321..',
 '...1333883321...',
 '....13333321....',
 '.....133321.....',
 '......1111......'
 ];
 if(bite){
   rows.splice(10,4,'...133311.......','....1331........','.....131........','......1.........');
   rows[9]='..13338111......';
   rows[8]='..133388883311..';
 }
 if(bite===2)rows.splice(7,7,'.1337333333311..','..1333118831....','..1331..111.....','...11...........');
 stamp(x-16,y-rows.length*2,rows.reverse(),[0,0x4168,0xe64f,0xfffe,0x2148,0x234c,0xdf18,0xa56e,0xfa87]);
}
function onigiri(t){
 base(3);
 const grip=pulse(t,.25,.92,5.36,6.12);
 const up=pulse(t,.91,1.65,2.14,2.8)+pulse(t,3.18,3.86,4.28,5.35);
 const lift=pulse(t,.95,1.65,4.35,5.35);
 const chomp=pulse(t,1.59,1.86,2.0,2.28)+pulse(t,3.76,4,4.17,4.47);
 const chew=pulse(t,2.25,2.62,3.22,3.54)+pulse(t,4.28,4.6,5.43,5.72);
 const bite=t<1.95?0:t<4.14?1:2;
 const nod=Math.round(chew*(1+Math.cos(t*14)));
 const x=Math.round(151-4*up+3*chew),y=115-Math.round(4*lift+5*up+chomp+2*up*(t>3?1:0));
 const blink=chomp>.45||t>4.46&&t<5.08;
 const tongue=pulse(t,5.37,5.56,5.62,5.87);
 face(3,Math.round(grip+up),Math.round(2*grip+chomp*4+nod-tongue),blink,Math.round(tongue*4));
 if(chew>.25)box(146,79+nod,4,1+nod,0x5946);
 if(t>2.2&&t<3.45){box(152,80+nod,2,2,0xfffe);box(154,79+nod,2,1,0xfffe);}
 serving();
 const px=Math.round(mix(123,x-15,grip)),qx=Math.round(mix(168,x+14,grip));
 const py=Math.round(mix(111,y-6,grip));
 cuff(px,py,125,96);cuff(qx,py,154,96);
 rice(x,y,bite);paw(px,py);paw(qx,py,true,true);
}

// One packed RGB565 sprite per distinct pose. The last record in each scene
// holds the loose prop at rest, anchored to the furniture during walks.
const sequences=[morning,commute,keyboard,lunch,sketch,proofread,closeDay,trainBook,reading,dream];
const lunchOnly=process.argv.includes('--desktop-lunch');
const extra=process.argv.includes('--inbetweens');
const records=extra?80:pet?286:lunchOnly?81:161,header=Buffer.alloc((extra?21:!pet&&lunchOnly?1:10)*records*16),chunks=[],saved=new Map();
let offset=0;
function pack(scene,i){
 let left=244,top=156,right=0,bottom=0;
 for(let y=0;y<156;y++)for(let x=ox;x<ox+W;x++)if(pix[y*W+x-ox]!==key){
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 if(right===0){left=right=132;top=bottom=99;}
 const w=right-left+1,h=bottom-top+1,raw=Buffer.alloc(w*h*2);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)raw.writeUInt16LE(pix[(top+y)*W+left-ox+x],(y*w+x)*2);
 const hash=createHash('sha256').update(raw).digest('hex');
 if(!saved.has(hash)){
   const data=deflateSync(raw,{level:9});
   assert.deepEqual(inflateSync(data),raw);
   saved.set(hash,[offset,data.length]);offset+=data.length;
   chunks.push(data);
 }
 const pos=(scene*records+i)*16;
 [left-ox,top+18,w,h].forEach((v,k)=>header.writeUInt16LE(v,pos+2*k));
 saved.get(hash).forEach((v,k)=>header.writeUInt32LE(v,pos+8+4*k));
}
function drawSeat(s,frame,opt={}){
 const i=idle<0?frame:idle;
 const blink = [5,3,8,5,6,6,3,3,3,-1][s];
 const look=i>=31&&i<=38?(i<35?-1:1):0;
 const strength=look?[1,3,4,2][(i-31)%4]:0;
 const reply=i>=12&&i<=14;
 const bob=reply?[0,-3,1][i-12]:0;
 const sway=idle>=0?Math.sin(i*Math.PI/6):0;
 const k=idle>=0&&idle<12?i:0;
 const listen=[0,1,2,1,0,-1,-2,-1,0,1,1,0][k];
 const stretch=s===6?[0,1,2,3,5,6,6,5,3,2,1,0][k]:0;
 const read=s===7||s===8;
 const lean=s===5?[0,0,1,2,3,4,4,3,2,1,0,0][k]:0;
 let tilt=look*strength*.74+(reply?[1,3,0][i-12]:0);
 let dx=opt.dx||0,dy=opt.dy||0;
 if(s===1){tilt+=listen;dy+=Math.abs(listen);}
 if(s===3&&idle>=0){tilt+=listen*.6;dy+=Math.max(0,listen);}
 if(s===4){dx+=listen;tilt+=listen*.6;}
 if(s===5){dx+=lean;dy+=Math.round(lean*.7);tilt+=listen;}
 if(s===6){dy-=stretch;tilt+=listen*.75;}
 if(read&&idle>=0){
   const glance=i===10||i===11;
   dy+=glance?(i===10?-2:-5):i===2?2:0;
   tilt+=glance?2:i===1?-1:i===2?1:0;
 }
 const [mx,my]=pet.sit(s,{dx,turn:look*strength,tilt,dy:dy+bob-Math.round(sway),
   tail:Math.round(3*sway),call:i===12||i===13||i===40,
   blink:opt.blink||i===blink||i===40||stretch>=5||i===14,lick:opt.lick});
 // The yawn opens with the stretch, closes before the eyes reopen.
 if(stretch>=3){
   const gape=stretch-2;
   box(mx-2,my,6,gape*2,0x61a8);
   if(gape>=3)box(mx-3,my+2,8,gape*2-4,0x61a8);
   box(mx-1,my+2*gape-2,4,2,0xf493);
 }
 if(s===3){
    for(let y=114;y<145;y++)for(let x=82;x<=181;x++){
      const c=get(3,0,x>=141&&x<=160&&y<124?137:x,y);
      if(c!==key)put(x,y,c);
    }
    if(idle>=0){
       const y=111-Math.max(0,listen);
       cuff(121,y,125,101);paw(121,y);
    }
 }
}
function resting(s,i){
 // Match the two existing destinations and keep a separate pose for each.
 const slot=(i-17)>>2,k=(i-17)%4;
 const low=[[1,0],[0,1],[0,1],[1,0],[1,1],[0,0],[1,1],[1,0],[0,1],[1,1]][s][slot];
 if(low)return pet.sleep(s,[0,1,2,1][k],{
    lean:slot?2:-1,ear:[0,0,2,0][k],lift:slot?[3,2,1,0][k]:[2,1,0,0][k]
 });
 const side=slot?1:-1;
 pet.sit(s,{loose:true,turn:side*[1,3,4,2][k],tilt:side*[0,2,3,1][k],
   dy:[0,-2,-1,0][k],tail:side*[0,1,2,0][k],blink:k===2});
}
function sleepingPose(i){
 if(i>=31&&i<=38){
   const k=(i-31)%4,left=i<35;
   return pet.sleep(9,[0,1,2,1][k],{lean:left?-1:1,lift:[1,2,3,1][k],ear:[0,1,2,1][k]});
 }
 if(i>=12&&i<=14)return pet.sleep(9,1,{lift:[1,3,1][i-12],ear:[1,2,0][i-12]});
 const k=i%12;
 pet.sleep(9,[0,1,2,2,2,1,0,0,1,2,1,0][k],{
    ear:[0,0,0,1,0,0,0,0,1,2,0,0][k],lift:[0,0,0,1,1,0,0,1,1,0,0,0][k]});
}
function basic(s,i){
 pix=new Uint16Array(W*156).fill(key);
 if(i===15||i===16||i===25)return pet.walk(s,i===16,i===25);
 if(i>=17&&i<25)return resting(s,i);
 if(i>=26&&i<=30){
   if(i===28||i===29)return pet.sleep(s,i-28,{lift:i===28?4:1});
   return pet.sit(s,{loose:true,depth:i===27?14:i===26?6:3,tilt:i===30?-2:0,blink:i===27});
 }
 const k=i<12?i:0;
 if(s===0)return morning([0,.45,.92,1.19,1.52,1.95,2.14,4.14,4.4,4.7,5,5.4][k]);
 if(s===1)return commute([0,.33,.56,.83,.98,1.09,4.79,4.97,5.16,5.31,5.43,5.68][k]);
 if(s===2)return keyboard([0,.62,.88,1.02,1.36,1.58,1.74,1.94,2.05,2.26,2.64,0][k]);
 if(s===4)return sketch(i<12?1.15+i*.12:1);
 if(s===5)return proofread([0,.44,.58,.74,.93,1.04,1.18,5.18,5.29,5.42,5.54,5.68][k]);
 if(s===7||s===8)return reading(i>=4&&i<=9?1.54+(i-4)*.49:0,s);
 if(s===9)return sleepingPose(i);
 drawSeat(s,i);
}
if(extra){
 // Sample the drawing functions themselves between adjacent contact keys.
 // The second take has its own clock: interpolate its rounded endpoints.
 const time=(i,alt)=>alt?Math.round(i+4*Math.sin(i*Math.PI/40)):i;
 for(const [s,render] of sequences.entries())for(let variant=0;variant<2;variant++){
    for(let i=0;i<80;i++){
       const t=(time(i,variant)+time(Math.min(i+1,79),variant))*.04;
       if(s===8)reading(t);else render(t,!!variant);
       pack(2*s+variant,i);
    }
 }
 for(let i=0;i<80;i++){onigiri(Math.min(i+.5,79)*.08);pack(20,i);}
 const data=Buffer.concat([header,...chunks]);
 writeFileSync(new URL((id||'doujia')+'-motion.bin',root),data);
 console.log(id||'doujia',saved.size,'unique extra frames',data.length,'bytes');
}else{
for(const [s,render] of sequences.entries()){
 const before=offset;
 if(pet){
    for(idle=0;idle<44;idle++){basic(s,idle);pack(s,idle);}
    idle=-1;
    if(s===3){
       for(let i=0;i<80;i++){onigiri(i*.08);pack(s,205+i);}
       pix=new Uint16Array(W*156).fill(key);
       serving();rice(151,115,0);pack(s,285);
    }
 }
 for(let k=0;k<160;k++){
    const alt=k>=80,i=k%80;
    // The alternate take pauses briefly in the middle, using the same contact poses.
    const frame=alt?Math.round(i+4*Math.sin(i*Math.PI/40)):i;
    if(s===8)reading(frame*.08);else render(frame*.08,alt);
    pack(s,pet?44+k:k);
 }
 pix=new Uint16Array(W*156).fill(key);
 if(s===2){
   keyboard(0);
   for(let y=0;y<156;y++)for(let x=ox;x<ox+W;x++)
     if(x<165||y<79)put(x,y,key);
 }
 if(s===6)pencil(138,115,.5,false);
 if(s===9)toy(112,124,false);
 pack(s,pet?204:160);
 console.log(s,offset-before);
}
const archive=Buffer.concat([header,...chunks]);
console.log('Total bytes',archive.length,'unique poses',saved.size);
writeFileSync(new URL(id+'.bin',root),archive);
}
