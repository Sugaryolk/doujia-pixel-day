import {inflateSync,deflateSync} from 'node:zlib';
import assert from 'node:assert/strict';
export function layer(data,i,records){
 const at=i*16,start=records*16+data.readUInt32LE(at+8);
 const [x,y,w,h]=[0,2,4,6].map(d=>data.readUInt16LE(at+d));
 const raw=inflateSync(data.subarray(start,start+data.readUInt32LE(at+12)));
 assert.equal(raw.length,w*h*2);
 return {x,y,w,h,pixels:new Uint16Array(raw.buffer,raw.byteOffset,w*h)};
}
export function motion(cat,mid){
const scenes=[];
for(let s=0;s<10;s++){
 const poses=[];
 for(let i=0;i<160;i++)poses.push(layer(cat,s*286+44+i,2860),layer(mid,s*160+i,1680));
 poses.push(layer(cat,s*286+204,2860));
 const x=Math.min(...poses.map(f=>f.x)),y=Math.min(...poses.map(f=>f.y));
 let w=Math.max(...poses.map(f=>f.x+f.w))-x,h=Math.max(...poses.map(f=>f.y+f.h))-y;
 w=Math.ceil(w/8)*8;h=Math.ceil(h/8)*8;
 const frames=poses.map(f=>{
    const buf=Buffer.alloc(w*h*2,Buffer.of(0x1f,0xf8));
    for(let j=0;j<f.h;j++)buf.set(Buffer.from(f.pixels.buffer,f.pixels.byteOffset+j*f.w*2,f.w*2),((f.y-y+j)*w+f.x-x)*2);
    return buf;
 });
 scenes.push({x,y,w,h,frames});
}

function tiles(frames,w,h){
 const tiles=[],ids=new Map(),map=Buffer.alloc(frames.length*w*h/32);
 let pos=0;
 for(const frame of frames){
   for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=8){
     const tile=Buffer.alloc(128);
     for(let j=0;j<8;j++)frame.copy(tile,j*16,((y+j)*w+x)*2,((y+j)*w+x)*2+16);
     const key=tile.toString('latin1');
     if(!ids.has(key)){ids.set(key,tiles.length);tiles.push(tile);}
     map.writeUInt16LE(ids.get(key),pos);pos+=2;
   }
 }
 return Buffer.concat([map,...tiles]);
}

const group=16, blocks=320/group+1, records=10*blocks;
const table=Buffer.alloc(records*16),blobs=[];
let count=0,offset=0,peak=0;
function add(x,y,w,h,raw,tiled){
 const bytes=Buffer.alloc(4);bytes.writeUInt32LE(raw.length);
 const z=deflateSync(raw,{level:9});
 const data=tiled?Buffer.concat([bytes,z]):z;
 const p=count++*16;
 [x,y,w,h].forEach((v,j)=>table.writeUInt16LE(v,p+2*j));
 table.writeUInt32LE(offset,p+8);
 table.writeUInt32LE(data.length,p+12);
 blobs.push(data);offset+=data.length;peak=Math.max(peak,raw.length);
}
for(const {x,y,w,h,frames} of scenes){
 assert(x>=0 && x+w<=144 && y>=0 && y+h<=192);
 for(let i=0;i<320;i+=group)add(x,y,w,h,tiles(frames.slice(i,i+group),w,h),true);
 add(x,y,w,h,frames[320],false);
}
assert.equal(count,records);
assert(peak<=96*1024);
const file=Buffer.concat([table,...blobs]);
let changes=0;
for(let s=0;s<10;s++){
 const {x,y,w,h,frames}=scenes[s];
 for(let i=0;i<320;i+=group){
   const p=(s*blocks+i/group)*16;
   assert.deepEqual([0,2,4,6].map(d=>file.readUInt16LE(p+d)),[x,y,w,h]);
   const at=table.length+file.readUInt32LE(p+8);
   const raw=inflateSync(file.subarray(at+4,at+file.readUInt32LE(p+12)));
   assert.equal(raw.length,file.readUInt32LE(at));
   let k=0;
   for(let j=0;j<group;j++){
     const out=Buffer.alloc(w*h*2);
     for(let r=0;r<h;r+=8)for(let c=0;c<w;c+=8){
       const start=w*h*group/32+raw.readUInt16LE(k)*128;k+=2;
       for(let t=0;t<8;t++)raw.copy(out,((r+t)*w+c)*2,start+t*16,start+t*16+16);
     }
     assert(out.equals(frames[i+j]));
     if(j%2 && !out.equals(frames[i+j-1]))changes++;
   }
 }
 const rest=layer(file,s*blocks+blocks-1,records);
 assert(Buffer.from(rest.pixels.buffer,rest.pixels.byteOffset,rest.pixels.byteLength).equals(frames[320]));
}
console.log({bytes:file.length,peak,records,verified:3210,changes});

return file;
}
