import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {motion} from './tiles.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const sha=b=>createHash('sha256').update(b).digest('hex');
export function wide(dir,cat,mid){
 const base=join(dir,'main/maru_frames.bin'),moves=join(dir,'main/maru_motion.bin'),test=join(dir,'tests/assets.py');
 const prev=readFileSync(base),header=Buffer.alloc(690*16),chunks=[header],used=new Map();
 let offset=0;
 for(let scene=0;scene<10;scene++)for(let i=0;i<69;i++){
   const bg=i<25,src=bg?prev:cat,n=bg?690:2860;
   const dest=(scene*69+i)*16,j=bg?dest:(scene*286+i-25)*16;
   const start=16*n+src.readUInt32LE(j+8),len=src.readUInt32LE(j+12);
   const blob=src.subarray(start,start+len),key=sha(blob);
   assert(len>0&&len===blob.length);
   if(!used.has(key)){used.set(key,offset);chunks.push(blob);offset+=len}
   src.copy(header,dest,j,j+8);
   header.writeUInt32LE(used.get(key),dest+8);
   header.writeUInt32LE(len,dest+12);
 }
 const data=Buffer.concat([...chunks,prev.subarray(-720)]),actions=motion(cat,mid);
 let text=readFileSync(test,'utf8');
 for(const [file,buf] of [[base,data],[moves,actions]]){
   const old=sha(readFileSync(file));assert(text.includes(old));
   text=text.replace(old,sha(buf));writeFileSync(file,buf);
 }
 writeFileSync(test,text);
}
