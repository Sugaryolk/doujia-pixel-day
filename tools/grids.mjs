// Original grid art. Each character is one 2x2 game pixel; the same ink,
// stripe, toast, cream and highlight palette is used for every pose.
const original = {
 '#':0x3926, b:0x7288, s:0xa348, t:0xc40b, o:0xe4ed, y:0xf5ee, h:0xfed2,
 c:0xe5d1, w:0xff18, W:0xffbb, p:0xf492, r:0xb30c, e:0x18c4, a:0xac07, g:0xfe0e, '*':0xffff
};
import {profile} from './profile.mjs';
const palette=profile(original);
let pose;
export function grid(w,h,colors=palette){
 const cells=Array.from({length:h},()=>Array(w).fill('.'));
 function paint(x,y,lines){
   const rows=lines.trim().split('/');
   for(const [j,row] of rows.entries())for(const [i,k] of [...row.trim()].entries()){
      if(k==='.')continue;
      if(x+i>=w||y+j>=h||!colors[k])throw Error('Orange grid at '+[x+i,y+j,k]);
      cells[y+j][x+i]=k;
   }
 }
 function eraseBelow(y){
   for(let i=y;i<h;i++)cells[i].fill('.');
 }
 function finish(){
   const data=[];
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     let k=cells[y][x];
     if(k!=='.' && !'#*eagrp'.includes(k))k=palette.mark(pose,x,y,k);
     if(k==='.'&&[[0,-1],[0,1],[-1,0],[1,0]].some(([i,j])=>colors[cells[y+j]?.[x+i]]))k='#';
     if(k!=='.')data.push([x,y,colors[k]]);
   }
   return {data,w,h};
 }
 return {paint,finish,eraseBelow};
}
const open=['.bbb.','be*ea','beeeg','baega','.bgg.'];
const shut=['.....','.....','b...b','.eee.','.....'];
const sitting=()=>{
 pose='sit';
 const {paint,finish}=grid(40,42);
 paint(6,18,`
 ..........ttttooooooooooott/
 ........ttoooooyyyyyyyyyooob/
 .......tooooyyyyyyyyyyyyooocb/
 ......tooyyyyyycccccccccccwwc/
 .....tooyyyyyyowwwwccccwwWWWwc/
 ....tooyyyyooyocwwwwwwWWWWWWwc/
 ...toossssoooooocwWWWWWWWWWWwc/
 ...tossttooooyooowwWWWWWWWWwcb/
 ..tooyyyyyyyyyooyowwwWWWWWwcyb/
 ..tyyyyyyyyyyyoyyyoowwwwwccyob/
 .toyyyooooyyyyoyyyyoccwwwcooob/
 .tooosssttooootooyyyoccwcoooob/
 .tossstttooooottoyyyotccboyyob/
 toooooyyyyyooostoyyyosccbtoyob/
 tooyyyyyyyyootbtoyyyosccbttoob/
 soyyyyyyyyyootbtoyyyosccbssttb/
 soyyyooooyootsbtoooootccbcwWWb/
 btoosssttoottsbsttccwWwcbwWWwc/
 .stsssstoottbsbcwwWWWWWcbwwcwc/
 .bsttttttccwccbwwWWWWWWbbcbbcb/
 ..bbstttcwwwwwbbwwcwwcwbbbbbb/
 ....bbbbbbbbbbbbccbccbcb`);
 // Curled striped tail with a cream tip.
 paint(1,29,`
 .....bbbb/
 ...bboooobb/
 ..booyyyyoobb/
 .boyyssttyooobb/
 .oyosttooyyyoccbb/
 byottyyyyyoocwWWwb/
 byotoyysttocwWWWWwb/
 botooosttocwWWWWWWb/
 .sttostooocwWWWWwwb/
 ..bststtoooccwwccb/
 ....bbssstttcccbb/
 ......bbbbbbbbb`);
 // Separate head drawing keeps the ears up and the chin well above the cup.
 paint(11,1,`
 ...................bb/
 ..................byyb/
 .bb..............byhyo/
 .byybb..........byhppob/
 .byhhyoobbtttttbyhpprob/
 .bohppyyhhytoootyppproob/
 .bothpyyyoytooytooyyyooo/
 .btroyyysyytoyysyyoyyyyo/
 ..toyyytstyyoyysyywyyyyoo/
 ..oyyyyyttoyyyoyywwyyyyyot/
 .tooyyyyyyyyyyyywwwyyyyyyot/
 .oosstyyyyyyyyywwwwwyyyytoo/
 .oyyoooyyyyyyywwwwwwwyyyyoo/
 .yooyyyyyyyyywwwwwwwwwyyyyot/
 .oooyyyyyyywwwwwwwwwwwwyyyot/
 .tywwtttooowwwwwWWWWwwwtttcb/
 ..cwwoooyywwWWWWWWWWWWWooowb/
 ..bcwwwwwWWWWWWWWWWWWWWWwwc/
 ...bcwwwWWWWWWWWWWWWWWwwwcb/
 .....bccwwwwWWWWWWwwwwwccb/
 .......bsccwwwwwwwwwccsb/
 ..........bscccccccsb`);
 return finish();
};
export function walking(step=false,colors=palette){
 pose=step?'stride':'walk';
 const {paint,finish,eraseBelow}=grid(40,31,colors);
 paint(1,1,`
 .....bbbbb/
 ...bbyywwcb/
 ..byyywWWWc/
 .boyyywWWcb/
 .oyssttocb/
 boytttbb/
 byyyyb/
 byyyob/
 bosstb/
 bttttb.....bbbbbbbb/
 .soooob..bbyyyyyyyyobb/
 .boyyyobbyyyoyytooyyyoobb/
 ..boyyoyyysyyosyysyyyyyoobb/
 ...btoyyyystyyoyystyyyyyyyob/
 ....boyyyotttooyyoooyyyyyyoob/
 ....byyyyyyyyyyyyyyyoyyyyyyob/
 ....byyyyttooyyyyyyyoyyyywwcb/
 ....byyoosttoyyyyyyotoywwWWwb/
 ....byyooyyywtooooootowwWWWcb/
 ....booyyywwctoooooootwWWWWcb/
 ....bcwwwwwwbtootttyyowWWWcbob/
 ...bcwwwwwcbbbsotwwwwwWWWcbwwcb/
 ...cwwwwcbssbbstocwwwwwwcbwWWwb/
 ...wwwwcb.bstbbbcwwwwwwb.bwwwwc/
 ..bwwwcb..bsttb.bwwwwwb...bcccb/
 ..bwwwwb...bcccb.bwwwcb/
 ..bwwwcb...bwwwb.bwwwcb/
 ...bccb....bcccbbwwwwcb/
 ................bcccccb`);
 if(step){
   eraseBelow(20);
   paint(5,20,`
 booyyywwctoooooootwWWWWcb/
 .booyywwcttooooooowWWWWcb/
 .bcwwwwwwctttssotoowWWcb/
 .bcwwwwwwwbbtttbooywWWcb/
 ..bcwwwccbbbsstboyowwwbbc/
 ..bcwwwcb.bbccbbocywwb.bcwb/
 ..bwwwcb.bwwwcb.bcwwb.bcwwb/
 ...bccb..bwwwcb.bcwwcb.bccb/
 .........bcwwcb.bcWWWb/
 ..........bbbb..bccccb`);
 }
 paint(19,4,`
 ..............bb/
 ..bb.........byb/
 ..byyb....bbbyhob/
 ..byhybbbyyyyhptb/
 ..byphyyoytyotyyo/
 ..boyyyyoytyoyyyyo/
 .boyyysyyyoyywyyoob/
 .oyttttyyyyywwwyyob/
 .oyyyyyyyyyywwwyyyo/
 .oyyyyyyyyywwwwwyyo/
 .tooyyyyyywwwwwwwyo/
 .bwwtttywwwwwpwwtcb/
 ..cwyywwwwWWbrWwwc/
 ...cwwWWWWWWWWWWcb/
 ....bcwwwwwwwwcb/
 ......bbcccccbb`);
 paint(26,10,'.bbb/be*a/beeg/.bg.');
 paint(34,9,'.bb./be*a/beeg/.bg.');
 return finish();
}
export function sleeping(colors=palette){
 pose='sleep';
 const {paint,finish}=grid(39,26,colors);
 paint(1,1,`
 .............bbbbbb/
 .........bbbbyyyyyybbb/
 .......bbyyyoyyytoyyyybb/
 .....bbyyoyyysyyysoyyyyybb/
 ....byyyystyyystyyotyyyyyob/
 ...byyoyyyotyyotyyooyyyyyyob/
 ..byyysstyyyoyyyyyyyyyyyyyoob/
 ..oyyyoottooyyyyyyooooooyooob/
 .boyyyyyyyyyyyyyoooooooyyyotb/
 .oyysssttoyyyyyoooooooooooosb/
 .oyyyoooottyyyyoooooooooootsb/
 boyyyyyyyyyyyoooooooottttssbb/
 byyyooyyyyoooooottttsstttbb/
 boosttttttttttsssssssb/
 bostbbbbbssssbbbbbbbb/
 bttbcwwwwbbbbb..........bbbbb/
 .sbcwWWWWccbb..........bcwwwwbb/
 .bbcwwwwwwwccbbbbbbbbbbcwwWWWWWb/
 .bbccwwwwwwwwwwwccccbccwwwwwwwwb/
 .btooooooyyooooooooooooooooowwcb/
 ..boyyyyyoyyytttyyooocwwwwwwcb/
 ...bttttoyyyttooyooocwWWWWWcb/
 .....bbsssttttttttttccccccbb/
 ........bbbbbbbbbbbbbbbbbb`);
 paint(14,6,`
 .................bb/
 ..bb............byob/
 ..bybb.......bbbyypb/
 ..byhybbbbbbyyyyhptb/
 ..bopoyytyyytooyyoob/
 ..byyytyyoyysoyyyyyob/
 .boyyystyyoyyoyyyyyyob/
 .oyyyyyyyyyyywyyyyyyob/
 .oyyyyyyyyyywwwyyyyyyob/
 .oyybyyybyywwwwwbyyybob/
 .oyyybbbyywwwwwwwbbbyob/
 .twwtttyywwwwppwwytttcb/
 ..cwwoyywwWWWrWWwwoywc/
 ...bcwwwWWWWWWWWWWWwcb/
 .....bbcwwwwwwwwwccb/
 ........bbbbbbbbbb`);
 return finish();
}
export function orangeFace(x,y,color,blink,call){
 for(const [ex,ey] of [[20,12],[31,11]]){
    const u=x-ex,v=y-ey;
    if(Math.abs(u)>2||Math.abs(v)>2)continue;
    const code=(blink?shut:open)[v+2][u+2];
    if(code!=='.')return palette[code];
 }
 const u=x-26,v=y-16;
 if(Math.abs(u)<=2&&v>=-2&&v<=2){
   const face=call?['.ppp.','..r..','.bbb.','.bpb.','..r..']:['.ppp.','..r..','.b.b.','.....','.....'];
   return palette[face[v+2][u+2]]??color;
 }
 return color;
}
export function orangeLayers(){return {seat:sitting(),step:walking(),stride:walking(true),nap:sleeping(),mouth:[26,16]};}

export const paws=[palette['#'],palette.s,palette.o,palette.w,palette.W];
