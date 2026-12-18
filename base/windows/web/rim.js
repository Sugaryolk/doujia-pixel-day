// Only visiting birds and insects use this small transparent margin.
const RimVisitor=(()=>{
    const margin=20;
    function draw(out,w,type,beat){
        if(!type || beat<0 || beat>=32)return;
        const bird=type==='bird',moth=type==='moth',dir=bird?-1:1;
        const travel=Math.max(0,7-beat,beat-24);
        const wing=(beat&3)<2,hop=bird&&(beat===13||beat===14)?2:0;
        const cx=132+dir*(43+travel*5),cy=margin+14-travel*3-hop;
        const sprite=bird?WX_SPARROW:moth?(wing?WX_MOTH:WX_MOTH_FOLD):(wing?WX_BUTTERFLY:WX_FOLD);
        const colors=bird?WX_FEATHERS[1]:WX_GUEST_INK[1];
        const opacity=Math.min(1,beat/3,(31-beat)/3);
        function paint(x,y,color,weight){
            const i=(y*w+x)*4,k=weight*opacity;
            out[i]=Math.round(out[i]*(1-k)+(color&31)*255/31*k);
            out[i+1]=Math.round(out[i+1]*(1-k)+(color>>5&63)*255/63*k);
            out[i+2]=Math.round(out[i+2]*(1-k)+(color>>11)*255/31*k);
            out[i+3]=Math.round(out[i+3]*(1-k)+255*k);
        }
        // Two short, reflected arcs spread over the lip on contact.
        const age=beat-7;
        if(age>=0 && age<10){
            for(const sign of [-1,1])for(let d=0;d<5;d++){
                const dx=dir*43+sign*(age*2+d+1);
                const y=Math.round(87-Math.sqrt(85**2-dx**2))+margin;
                paint(132+dx,y+1,0xfffe,.95-age*.085);
                paint(132+dx,y+3,0x9e7f,.73-age*.065);
            }
        }
        for(let y=0;y<sprite.length;y++)for(let x=0;x<sprite[y].length;x++){
            let ink=sprite[y][x];
            if(bird && travel && y>7)continue;
            if(bird && travel && wing && x>=4 && x<=8 && y>=1 && y<=4)ink=3;
            if(!ink)continue;
            const left=cx+x-Math.floor(sprite[y].length/2);
            const top=cy+y-sprite.length+(bird?0:(beat&3)===2?-2:0);
            paint(left,top,colors[ink],1);
        }
    }
    return {draw,margin};
})();
