import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const sizes={sit:[40,42],walk:[40,31],stride:[40,31],sleep:[39,26]};
function rgb(s){
 assert(/^#[0-9a-fA-F]{6}$/.test(s),'颜色请用 #RRGGBB');
 const n=parseInt(s.slice(1),16),v=((n>>8)&0xf800)|((n>>5)&0x7e0)|((n>>3)&31);
 assert(![0,0xf81f,0x1082].includes(v),'请避开透明键、纯黑和保留色');
 return v;
}
export function profile(original){
 const cfg=JSON.parse(readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''));
 assert.deepEqual(Object.keys(cfg).sort(),['colors','marks','name','version']);
 assert(cfg.version===1 && typeof cfg.name==='string'&&/^[\p{L}\p{N}·_-]{1,10}$/u.test(cfg.name),'请用1至10个中英文或数字命名');
 assert(!['豆荚','橘猫','布偶','德文','奶牛猫'].includes(cfg.name),'请给新猫另取名字');
 const palette={...original};
 for(const [k,v] of Object.entries(cfg.colors)){
   assert(Object.hasOwn(original,k)&&typeof v==='string','未知颜色 '+k);
   palette[k]=rgb(v);
 }
 assert(palette.e!==palette['*']&&palette.e!==palette.a,'瞳孔、虹膜和高光须区分');
 assert(Array.isArray(cfg.marks)&&cfg.marks.length<=80,'最多80组花纹');
 const patches={};
 for(const [pose,[w,h]] of Object.entries(sizes))patches[pose]=Array(w*h);
 for(const m of cfg.marks){
   const {pose,x,y,rows}=m;
   assert.deepEqual(Object.keys(m).sort(),['pose','rows','x','y']);
   assert(Object.hasOwn(sizes,pose)&&Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0);
   const [w,h]=sizes[pose];
   assert(Array.isArray(rows)&&rows.length&&rows.length+y<=h,'花纹超出底部');
   rows.forEach((row,j)=>{
     assert(typeof row==='string'&&/^[.bstoyhcwW]+$/.test(row)&&row.length+x<=w,'无效花纹或超出右边界');
     for(const [i,c] of [...row].entries())if(c!=='.')patches[pose][(j+y)*w+x+i]=c;
   });
 }
 palette.mark=(pose,x,y,k)=>{
   const at=y*sizes[pose][0]+x;
   if(pose==='sleep' && y>=15 && y<=16 && (x>=18&&x<=22||x>=30&&x<=35))return k;
   if((pose==='walk'||pose==='stride')&&y>=9&&y<=13&&(x>=26&&x<=29||x>=34&&x<=37))return k;
   return patches[pose][at]??(pose==='stride'&&y<20?patches.walk[at]:null)??k;
 };
 return palette;
}

