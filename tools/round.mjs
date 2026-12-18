import {crc32} from 'node:zlib';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {load} from './render.mjs';
export async function circular(web,catDir,project){
const {MaruHome,Cutout,ClockMount,maruStops,day,pose,cues,arts,mask,state}=await load(web,catDir,'round');
const {names,samples}=day;
const schedule=[];for(let m=0;m<1440;m++){let id=MaruHome.sceneAt(m);if(schedule.at(-1)?.[1]!==id)schedule.push([m,id])}
function output(n,b){writeFileSync(join(project,'main/resource',n),b)}
const D=233,N=D*D,arr=[],data=[],metrics=[];
const cfg=[ // scale, x center, baseline source, baseline target, clock left/top
[1.19,117,114,150,92,29],[1.19,115,128,158,100,40],[1.14,105,123,153,103,33],null,
[1.17,116,121,153,95,32],[1.19,116,121,154,94,30],[1.15,111,122,156,98,21],
[1.19,115,130,160,102,33],[1.19,114,132,162,91,32],[1.12,103,137,153,161,111]];
function box(){return [999,999,-1,-1]}
function add(b,x,y){b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y)}
function loadScene(i){
 const [z,c,y0,base,l,t]=cfg[i],m=mask,world=new Uint16Array(45936*332);
 m.fill(0);
 for(let n=0;n<332;n++){
  const st=n<12?state(i,n*pose[i]):state(i,(n-12)%160*40,n<172?1:2);
  world.set(Cutout.render(st,arts[i],{}),45936*n);
 }
 let a=box(),seen=new Set(),edge=0,over=0,map=[],ink=new Set(),key=[],bad=0;
 const [cx,cy]=ClockMount[i];
 for(let y=0;y<D;y++)for(let x=0;x<D;x++){
 let u=Math.floor(132+(x+.5-c)/z),v=Math.floor(y0+(y+.5-base)/z);
 if(v<5)v=Math.floor(5*y/(base+(5-y0)*z));
 if(v>=157)v=157+Math.floor(17*(y-base-(157-y0)*z)/(D-base-(157-y0)*z));
 v=Math.max(0,Math.min(173,v));
 const j=v*264+u;map.push(j);
 const clock=Cutout.sceneClock(i,cx+x-l,cy+y-t,[10,10,10,10],-1);
 if(m[j]){seen.add(j);add(a,x,y);edge=Math.max(edge,Math.hypot(Math.abs(2*x-232)+.5,Math.abs(2*y-232)+.5));if(clock>=0)over++}
 key.push(clock>=0?clock:-1);
 }
 for(let j=0;j<N;j++)if(key[j]>=0&&Math.hypot(j%D-116,Math.floor(j/D)-116)>115)throw Error('clock');
 const lost=m.reduce((s,v,j)=>s+(v&&!seen.has(j)?1:0),0);
 const frames=[];
 for(let n=0;n<332;n++){
 let f=new Uint16Array(N);for(let j=0;j<N;j++){
 let p=world[n*45936+map[j]];
 if(!m[map[j]] && (p===8615||p===10695&&[1,7].includes(i))){
 const x=map[j]%264+maruStops[i][6]-132,y=Math.floor(map[j]/264);
 const r=i===0?[217,36,8,295,41,37,38]:[1,7].includes(i)?[200,13,7,9,28,60,24]:[4,5,6].includes(i)?[168,38,4,235,39,26,14]:null;
 if(r&&x>=r[0]&&x<r[0]+52&&y>=r[1]&&y<r[1]+38){
  const [a,b,scene,sx,sy,w,h]=r;p=arts[scene].panorama.pixels[(sy+Math.floor((y-b)*h/38))*512+sx+Math.floor((x-a)*w/52)];
 }
 }
 if(key[j]>=0)p=key[j];
 if(!p||p===0xf81f||p===0x1082)bad++;
 f[j]=p;ink.add(p);
 }frames.push(f)}
 metrics[i]={a,lost,edge,over,bad,colors:ink.size};
 return frames;
}
for(let i=0;i<10;i++)if(i!==3){arr[i]=loadScene(i);if(metrics[i].over||metrics[i].lost||metrics[i].bad)console.log(i,metrics[i])}
function pack(src){
 const out=[],index=new Map();let literal=[];
 function flush(){while(literal.length){let a=literal.splice(0,128);out.push(a.length-1,...a)}}
 for(let k=0;k<src.length;){
 let best=0,d=0;
 const hash=j=>src[j]*65536+src[j+1]*256+src[j+2];
 let list=index.get(hash(k))||[];
 for(let n=list.length-1;n>=0&&n>=list.length-80;n--){
 let j=list[n];if(k-j>65535)break;
 let l=0;while(l<130&&k+l<src.length&&src[k+l]===src[j+l])l++;
 if(l>best){best=l;d=k-j;if(best===130)break}}
 if(best<4){literal.push(src[k]);best=1}else{flush();out.push(128+best-3,d&255,d>>8)}
 for(let n=0;n<best;n++,k++){let h=hash(k),l=index.get(h);if(!l)index.set(h,l=[]);l.push(k);if(l.length>180)l.splice(0,90)}
 }flush();return Buffer.from(out);
}
function encode(i,step){
 const fs=arr[i],pal=new Map(),raw=[],off=[],ids=[...Array(12).keys()];
 for(let j=12;j<332;j+=step)ids.push(j);
 function col(p){if(!pal.has(p))pal.set(p,pal.size);return pal.get(p)}
 const dirty=box();
 for(let k=0;k<ids.length;k++){
 let f=fs[ids[k%ids.length]],prev=k?fs[(k===12||k===172)?0:k-1]:null;
 off.push(raw.length);let pos=0;
 for(let j=0;j<N;){
 if(prev&&prev[j]===f[j]){j++;continue}
 let a=j;
 while(j<N&&j-a<255&&(!prev||f[j]!==prev[j])){if(prev)add(dirty,j%D,Math.floor(j/D));j++}
 let delta=a-pos;
 if(delta>=128)raw.push(128|(delta&127),delta>>7&127|((delta>=16384)?128:0));else raw.push(delta);
 if(delta>=16384)raw.push(delta>>14);
 raw.push(j-a);for(let p=a;p<j;p++)raw.push(col(f[p]));pos=j;
 }
 }
 off.push(raw.length);
 const ranges=[0,1,12,92,172,252,332];
 const groups=ranges.slice(1).map((b,k)=>raw.slice(off[ranges[k]],off[b]));

 const head=Buffer.alloc(1200),blocks=[head];
 if(pal.size>256||metrics[i].edge>=233||metrics[i].over||metrics[i].lost||metrics[i].bad)throw Error('coverage '+i);
 pal.forEach((id,c)=>head.writeUInt16LE(c,id*2));
 let size=1200;
 groups.forEach((g,q)=>{
  if(g.length>54715)throw Error('scratch '+i+' '+g.length);
  head.writeUInt32LE(size,1176+4*q);
  for(let k=ranges[q];k<ranges[q+1];k++)head.writeUInt16LE(off[k+1]-off[ranges[q]],512+2*k);
  let b=pack(g);blocks.push(b);size+=b.length;
 });
 const m=metrics[i];Object.assign(m,{dirty,bytes:size,colors:pal.size,unique:new Set(fs.map(f=>crc32(Buffer.from(f.buffer)))).size,peak:Math.max(...groups.map(g=>g.length)),clock:[cfg[i][4]*2,cfg[i][5]*2],scale:cfg[i][0]});
 console.log(i,size,m.colors,m.unique);
 return Buffer.concat(blocks);
}
const head=Buffer.alloc(56),chunks=[head];head.write('DJ04');let size=56;
for(let i=0;i<=10;i++){
 head.writeUInt32LE(size,12+i*4);if(i===3||i===10)continue;
 const b=encode(i,1);chunks.push(b);size+=b.length;
}
const bin=Buffer.concat(chunks);bin.writeUInt32LE(size,4);bin.writeUInt32LE(crc32(bin.subarray(12)),8);
console.log('day466',size);output('day466.bin',bin);
{
const art=arts[3], C=116,X=113,Y=13;
const bg=(x,y)=>Cutout.background(x,y,art,art.ambient[4],null,130,48,3);
function scenery(x,y){
 const bx=x+134;
 const by=y<23?Math.floor(y*8/23):y<43?y-15:y<56?28:y<168?y-28:y<182?140:y<206?y-42:164+(y-206)%10;
 // Repeat the awning stripes, lengthen the bright upper windows and extend the table legs.
 let c=bg(bx,by);
 if(y>=23&&y<=61&&x>=93&&x<=146){
    c=bg(227,y<32?13:20);
    if(y>=32&&(x===116||x===117))c=bg(246,12);
    if(y===32||y===33)c=bg(227,16);
 }
 if(by>=88&&by<144&&(x<60||x>=158))c=bg(212,by);
 if(y>=114&&y<143&&x>=166&&x<182)c=bg(302+x-166,86+y-114);
 if(y>=206)c=bg(bx+(Math.floor((y-206)/10)%2?18:0),164+(y-206)%10);
 if(y>=186){
    const a=y<189?.83:y<192?.7:y<194?.59:.50;
    c=(Math.round((c>>11)*a)<<11)|(Math.round(((c>>5)&63)*a)<<5)|Math.round((c&31)*a);
 }
 return c;
}
const frames=[],inks=new Set(),dirty=box();
let minY=999,maxY=0,minX=999,maxX=0,far=0,edgeMax=0,miss=0,invalid=0,lost=0;
for(let i=0;i<160;i++){
 const seen=new Uint8Array(D*D);
 let k=Math.floor(i/2),mid=(i%2===1&&i<159),f=mid?art.midFood[k]:art.food[k];
 let frame=new Uint16Array(D*D);
 for(let y=0;y<D;y++)for(let x=0;x<D;x++){
  const sx=Math.floor(113+(x+.5-113)/1.12),sy=Math.floor(71+(y+.5-71)/1.12);
  const a=MaruHome.overlay(f,sx-X+64,sy-Y,-1);
  if(a>=0){seen[sy*D+sx]=1;}
  
  if(a>=0){edgeMax=Math.max(edgeMax,Math.hypot(Math.abs(2*x-232)+.5,Math.abs(2*y-232)+.5));if(y*2<=136||y*2+1>=388||edgeMax>=233)miss++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);far=Math.max(far,Math.hypot(x-C,y-C))}
  const c=a<0?scenery(x,y):a;
  if(!Number.isInteger(c)||c<=0||c===0x1082||c===0xf81f)invalid++;frame[y*D+x]=c;inks.add(c);
 }

 for(let y=0;y<f.h;y++)for(let x=0;x<f.w;x++){
  const x0=x+f.x+X-64,y0=y+f.y+Y;
  if(f.pixels[y*f.w+x]!==0xf81f&&!seen[y0*D+x0])lost++;
 }
 frames.push(frame);
}
if(lost||miss||invalid)throw Error('午餐裁切或遮挡 '+JSON.stringify({lost,miss,invalid,edgeMax,minY,maxY}));
if(inks.size>256||far>109||minY*2<62||maxY*2+1>=382)throw Error("safe area");
const palette=[...inks],lut=new Map(palette.map((c,i)=>[c,i]));
// 16 bytes header, 256-entry RGB565 palette, 162 offsets, then 161 packets.
const start=16+512+162*4,head=Buffer.alloc(start),runs=[];
head.write("DJL1");head.writeUInt16LE(466,4);head.writeUInt16LE(466,6);head.writeUInt16LE(160,8);head.writeUInt16LE(40,10);
palette.forEach((c,i)=>head.writeUInt16LE(c,16+2*i));
let maxdiff=0;
for(let i=0;i<=160;i++){
 head.writeUInt32LE(start+runs.length,528+4*i);
 const cur=frames[i%160],prev=frames[i-1];let diff=0;
 for(let p=0;p<cur.length;){
  if(prev&&cur[p]===prev[p]){p++;continue;}
  const a=p,c=cur[p];
  while(p<cur.length&&p-a<255&&cur[p]===c&&(!prev||prev[p]!==cur[p]))p++;
  if(prev)for(let j=a;j<p;j++)add(dirty,j%D,Math.floor(j/D));
  runs.push(a&255,a>>8,p-a,lut.get(c));diff+=p-a;
 }
 if(i)maxdiff=Math.max(maxdiff,diff);
}
head.writeUInt32LE(start+runs.length,528+4*161);
const data=Buffer.concat([head,Buffer.from(runs)]);
head.writeUInt32LE(crc32(data.subarray(16)),12);
head.copy(data);
output('lunch466.bin',data);
arr[3]=frames;
metrics[3]={clock:[197,103],bytes:data.length,unique:new Set(frames.map(f=>crc32(Buffer.from(f.buffer)))).size,colors:inks.size,edge:edgeMax,lost,over:0,bad:invalid,dirty};
}
output('scenes.json',JSON.stringify({names,schedule,samples,pose,cues,metrics,ClockMount},null,2));
const checks=[];
function pixel(i,f,x,y,m){
 const [a,b]=metrics[i].clock,[l,t]=ClockMount[i],digits=m<0?[10,10,10,10]:[Math.floor(m/600),Math.floor(m/60)%10,Math.floor(m%60/10),m%10];
 return Cutout.sceneClock(i,l+((x-a)>>1),t+((y-b)>>1),digits,f[(y>>1)*233+(x>>1)]);
}
for(let i=0;i<10;i++){
 const buf=Buffer.alloc(466*466*2);
 for(const [k,f] of arr[i].entries()){
  for(let y=0;y<466;y++)for(let x=0;x<466;x++)buf.writeUInt16LE(f[(y>>1)*233+(x>>1)],2*(y*466+x));
  const [a,b]=metrics[i].clock;
  for(let y=b;y<b+34;y++)for(let x=a;x<a+76;x++)buf.writeUInt16LE(pixel(i,f,x,y,samples[i]),2*(y*466+x));
  checks.push(crc32(buf));
 }
}
writeFileSync(join(project,'tests/checks.txt'),checks.join('\n')+'\n');
return {metrics,arr,pixel,samples};
}
