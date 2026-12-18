import {readFileSync as read,writeFileSync as write,existsSync,mkdirSync,renameSync,lstatSync,copyFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,dirname,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {wide} from './tools/wide.mjs';
import {preview,png} from './tools/preview.mjs';
import {circular} from './tools/round.mjs';
import {layer} from './tools/tiles.mjs';
const home=dirname(fileURLToPath(import.meta.url)),base=join(home,'base');
const sha=b=>createHash('sha256').update(b).digest('hex'),sum=f=>sha(read(f));
const [mode,input,tag]=process.argv.slice(2);
assert(['preview','build'].includes(mode)&&input&&/^[a-zA-Z][a-zA-Z0-9_-]{0,30}$/.test(tag??'')&&!/^(con|nul|prn|aux|com\d|lpt\d)$/i.test(tag),'node studio.mjs preview example.json look01 或 node studio.mjs build example.json look01');
const profile=resolve(input);
assert(/\.json$/i.test(profile)&&lstatSync(profile).isFile()&&lstatSync(profile).size<65536,'只接受小于64KB的 JSON 配方');
const cfg=JSON.parse(read(profile,'utf8').replace(/^\uFEFF/,''));
const listPath=join(home,'files.json'),list=JSON.parse(read(listPath,'utf8'));
const web=join(base,existsSync(join(base,'windows'))?'windows/web':'engine');
const origin=join(web,'characters/doujia.bin');
function folder(p){if(!existsSync(p))mkdirSync(p);assert(lstatSync(p).isDirectory(),'输出目录不能是链接')}
const out=join(home,'output'),job=join(out,tag),proof=join(job,'preview');
function validate(){
 for(const [name,h] of Object.entries(list)){
   assert(/^[a-zA-Z0-9_./-]+$/.test(name)&&!name.includes('..')&&!name.startsWith('/'));
   const file=join(home,name);
   assert(lstatSync(file).isFile()&&sum(file)===h,'模板校验失败 '+name);
 }
}
function stamp(){
 return {node:process.version,recipe:sum(profile),base:sum(listPath),...Object.fromEntries(['mine.bin','mine-motion.bin','poses.png','lunch.png','still.png','review.png','day.png','index.html'].map(f=>[f,sum(join(proof,f))]))};
}
function checkMasks(target,reference,n,per){
 const a=read(target),b=read(reference);let visited=0,diff=0;
 for(let i=0;i<n;i++){
   if(per===286&&i%286>=205&&Math.floor(i/286)!==3)continue;
   const l=layer(a,i,n),r=layer(b,i,n);
   assert.deepEqual([l.x,l.y,l.w,l.h],[r.x,r.y,r.w,r.h],'帧锚点变化 '+i);
   for(let j=0;j<l.pixels.length;j++){
     if((l.pixels[j]===0xf81f)!==(r.pixels[j]===0xf81f))throw Error('透明边缘变化 '+i);
     diff+=l.pixels[j]!==r.pixels[j]?1:0;
   }
   visited++;
 }
 return {visited,diff};
}
validate();
if(mode==='preview'){
 folder(out);
 assert(!existsSync(job),'已有版本请换一个新编号');
 mkdirSync(job);mkdirSync(proof);
 for(const more of [[],['--inbetweens']])execFileSync(process.execPath,[join(home,'tools/actions.mjs'),profile,proof,origin,...more],{windowsHide:true});
 const checks=['','-motion'].map((suffix,i)=>checkMasks(join(proof,'mine'+suffix+'.bin'),join(web,'characters/orange'+suffix+'.bin'),i?1680:2860,i?80:286));
 await preview(web,proof,cfg.name);
 write(join(job,'proof.json'),JSON.stringify({stamp:stamp(),checks},null,2));
 console.log(checks,join(proof,'index.html'));
}else{
 for(const p of [out,job,proof])assert(existsSync(p)&&lstatSync(p).isDirectory(),'请先生成同版本预览');
 const record=JSON.parse(read(join(job,'proof.json')));
 assert.deepEqual(stamp(),record.stamp,'配方、预览或工具已变化，请重新预览');
 const work=join(job,'staging'),final=join(job,'projects');
 assert(!existsSync(work)&&!existsSync(final),'请换一个新编号重新预览');
 mkdirSync(work);
 const cat=read(join(proof,'mine.bin')),mid=read(join(proof,'mine-motion.bin'));
 const report={...record,projects:{}};
 for(const id of ['windows','esp32-800x480','round466']){
   const prefix='base/'+id+'/',names=Object.keys(list).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length));
   if(!names.length)continue;
   const dir=join(work,id),path=f=>join(dir,f);
   for(const n of names){
     mkdirSync(dirname(path(n)),{recursive:true});
     copyFileSync(join(base,id,n),path(n));
   }
   if(id==='windows'){
     for(const n of ['mine.bin','mine-motion.bin']){
       const f='web/characters/'+n;copyFileSync(join(proof,n),path(f));names.push(f);
     }
     const c=path('web/characters.json'),db=JSON.parse(read(c,'utf8'));
     db.characters.mine={name:cfg.name,file:'mine.bin',combined:true,inbetweens:true};db.active='mine';
     write(c,JSON.stringify(db,null,2));
     const shell=path('src/Shell.cs'),s=read(shell,'utf8');
     // Rebuild both menu arrays in registry order. Never shift a name without its id.
     const entries=Object.entries(db.characters);
     assert.deepEqual(entries.map(([id])=>id),['doujia','orange','ragdoll','devon','tuxedo','mine']);
     assert.equal(new Set(entries.map(([,item])=>item.name)).size,entries.length);
     let updated=s;
     for(const [key,values] of [['CatIds',entries.map(([id])=>id)],['CatNames',entries.map(([,v])=>v.name)]]){
       const prefix='private static readonly string[] '+key+' = { ';
       const start=updated.indexOf(prefix);
       const end=updated.indexOf(' };',start);
       assert(start>=0&&end>start&&updated.lastIndexOf(prefix)===start,'菜单结构变化');
       const old=JSON.parse('['+updated.slice(start+prefix.length,end)+']');
       assert.deepEqual(old,values.slice(0,-1),'预设菜单与角色清单不一致');
       updated=updated.slice(0,start+prefix.length)+values.map(v=>JSON.stringify(v)).join(', ')+updated.slice(end);
     }
     write(shell,updated);
   }else if(id==='esp32-800x480')wide(dir,cat,mid);
   else{
     const {metrics,arr,pixel,samples}=await circular(web,proof,dir);
     png(join(job,'round.png'),233*5,233*2,(x,y)=>{
       const i=Math.floor(y/233)*5+Math.floor(x/233);x%=233;y%=233;
       return Math.hypot(x-116,y-116)>116?-1:pixel(i,arr[i][i===3?40:82],2*x,2*y,samples[i]);
     });
     assert.equal(metrics.length,10);
   }
   const md=path('README.md');
   write(md,'> 本地定制角色「'+cfg.name+'」。下文为原工程说明。当前角色沿用通用猫动作，验收数据以本次输出为准。'+(id==='windows'?'右键切换猫咪可选回豆荚。':'此副本已重新打包动画，未刷机验证。')+'\n\n'+read(md,'utf8').replace(/^\uFEFF/,''));
   const hashes=names.filter(n=>n!=='SHA256SUMS.txt').sort().map(n=>sum(path(n))+'  '+n).join('\n')+'\n';
   write(path('SHA256SUMS.txt'),hashes);report.projects[id]=sum(path('SHA256SUMS.txt'));
 }
 assert(Object.keys(report.projects).length);
 assert.deepEqual(stamp(),record.stamp);validate();
 write(join(work,'result.json'),JSON.stringify(report,null,2));renameSync(work,final);
 console.log('已生成独立源码副本，未刷机。',final);
}

