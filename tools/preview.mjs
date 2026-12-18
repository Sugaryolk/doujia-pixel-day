import {crc32,deflateSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {load} from './render.mjs';
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
function chunk(name,...data){
 const b=Buffer.concat([Buffer.from(name),...data]);
 return Buffer.concat([u32(b.length-4),b,u32(crc32(b))]);
}
export function png(file,w,h,fn){
 const buf=Buffer.alloc((4*w+1)*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const c=fn(x,y);
  if(c>=0)buf.set([((c>>11)&31)*255/31|0,((c>>5)&63)*255/63|0,(c&31)*255/31|0,255],(4*w+1)*y+4*x+1);
 }
 writeFileSync(file,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',u32(w),u32(h),Buffer.from([8,6,0,0,0])),chunk('IDAT',deflateSync(buf)),chunk('IEND')]));
}
export async function preview(web,out,name){
 const {arts,Cutout,state,day}=await load(web,out);
 const frames=[];
 function render(s,i,t=1){
   const st=state(s,i*40,t);return Cutout.render(st,arts[s],{}).slice();
 }
 const still=render(3,0,0);
 png(join(out,'still.png'),528,348,(x,y)=>still[(y>>1)*264+(x>>1)]);
 for(let i=0;i<160;i++)frames.push(render(3,i));
 png(join(out,'lunch.png'),264*10,174*16,(x,y)=>frames[Math.floor(y/174)*10+Math.floor(x/264)][(y%174)*264+x%264]);
 const poses=[arts[1].frames[0],arts[1].roam[0],arts[1].roam[1],arts[9].frames[0]];
 png(join(out,'poses.png'),4*256,256,(x,y)=>{
   const f=poses[x>>8],u=Math.floor(((x%256)-128)/2)+Math.floor(f.w/2),v=Math.floor((y-128)/2)+Math.floor(f.h/2);
   const p=u>=0&&u<f.w&&v>=0&&v<f.h?f.pixels[v*f.w+u]:0xf81f;
   return p===0xf81f?(((x>>4)^(y>>4))&1?0x3188:0x31a9):p;
 });
 const pick=[38,27,49,36,45,35,24,64,61,39];
 const all=arts.map((a,i)=>render(i,pick[i]));
 png(join(out,'day.png'),264*5,174*2,(x,y)=>all[Math.floor(y/174)*5+Math.floor(x/264)][(y%174)*264+x%264]);
 const shots=[still,...[25,42,63,90,126].map(n=>frames[n])];
 png(join(out,'review.png'),3*360,2*284,(x,y)=>shots[Math.floor(y/284)*3+Math.floor(x/360)][((y%284>>1)+23)*264+(x%360>>1)+42]);
 writeFileSync(join(out,'index.html'),page.replaceAll('CATNAME',name).replace('SCENES',day.names.join('  ·  ')));
}
const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CATNAME · 午餐小馆</title>
<style>body{font:16px/1.65 "Microsoft YaHei",sans-serif;background:#191d28;color:#fcf5e8;margin:auto;padding:24px;max-width:1100px}h1,h2{line-height:1.3}h1{font-size:29px}h2{font-size:20px}small,p{color:#c2c5d2}section{display:grid;grid-template-columns:1fr 1fr;gap:24px}img,canvas{image-rendering:pixelated;width:100%;display:block;border-radius:8px}input{width:100%;accent-color:#efbd79}button{color:#191d28;background:#efbd79;border:none;font:inherit;border-radius:8px;padding:3px 14px;cursor:pointer}output{margin-left:10px;font-variant-numeric:tabular-nums}@media(max-width:680px){section{display:block}}</style>
<small>豆荚的一天　 /　 角色试镜</small><h1>CATNAME · 午餐小馆</h1>
<section><div><h2>静态 · 脸和花纹</h2><img src="still.png"></div>
<div><h2>互动 · 捧饭团</h2><canvas width="264" height="174"></canvas>
<input type="range" aria-label="逐帧查看" min="0" max="159" value="0"><button>暂停</button><output></output></div></section>
<p>拖动滑条逐帧看眼睛、爪尖、饭团和盘子。画面使用场景示例时间，省略气泡玻璃层。</p>
<h2>姿态检查</h2><img src="poses.png"><p>通勤坐姿　·　左步　·　右步　·　蜷睡</p><h2>十幕检查</h2><img src="day.png"><p>SCENES</p>
<script>
const el=s=>document.querySelector(s),ctx=el('canvas').getContext('2d'),r=el('input'),b=el('button'),img=new Image();
let playing=true,origin=0;
function draw(i){ctx.drawImage(img,i%10*264,Math.floor(i/10)*174,264,174,0,0,264,174);r.value=i;el('output').value=(i+1)+' / 160'}
function tick(t){if(playing)draw(Math.max(0,Math.floor((t-origin)/40))%160);requestAnimationFrame(tick)}
function toggle(v){playing=v;b.textContent=v?'暂停':'播放';origin=performance.now()-40*r.value}
b.onclick=()=>toggle(!playing);r.oninput=()=>{toggle(false);draw(+r.value)};
img.onload=()=>{origin=performance.now();requestAnimationFrame(tick)};img.src='lunch.png';
</script></html>`;

