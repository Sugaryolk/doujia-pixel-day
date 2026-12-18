// Repair the original maru31 eye stamps that landed on the back or neck.
// The device archive and the other desktop characters keep their source frames.
const TabbyMotion=(()=>{
    const clear=0xf81f, pupil=0x20c4, gold=0xccca, lid=0x5a07, gleam=0xde33;
    const eyeInks=new Set([pupil,gold,lid,gleam]);
    const poses={
        15:{back:30,eyes:[[46,24],[62,20]],face:[46,19,60,28]},
        16:{back:30,eyes:[[44,22],[60,18]],face:[48,17,61,26]},
        25:{back:26},26:{back:24,eyes:[[34,22],[50,20]],face:[37,17,48,26]},
        28:{back:28},29:{back:28}
    };
    // A side-facing cat has one visible eye. The legacy atlas stamped a second
    // set of eyes a full row too low in all four keys of this landing.
    const windowFrames={1:17,2:17,5:17,7:21};
    function restoreFur(layer,copy,left,top,right,bottom){
        const {w,h,pixels}=layer;
        for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
            const at=y*w+x;
            if(!eyeInks.has(pixels[at]))continue;
            for(const [dx,dy] of [[0,10],[-6,0],[6,6]]){
                const xx=x+dx,yy=y+dy;
                if(xx<0 || xx>=w || yy>=h)continue;
                const fur=pixels[yy*w+xx];
                if(fur!==clear && !eyeInks.has(fur)){
                    copy[at]=fur;
                    break;
                }
            }
        }
    }

    function repair(layer,frame,scene){
        const pose=poses[frame],first=windowFrames[scene];
        const window=first!==undefined && frame>=first && frame<first+4;
        if(!pose&&!window)return layer;
        const {w,h,pixels}=layer,copy=pixels.slice();
        if(window)restoreFur(layer,copy,30,28,44,40);
        else restoreFur(layer,copy,8,14,pose.back,Math.min(h-10,36));
        if(pose?.eyes){
            restoreFur(layer,copy,...pose.face);
            const shape=[[0,lid,0],[lid,pupil,lid],[0,gold,0]];
            for(const [cx,cy] of pose.eyes){
                for(let y=0;y<6;y++)for(let x=0;x<6;x++){
                    const c=shape[y>>1][x>>1],at=(cy+y-2)*w+cx+x-2;
                    if(c && copy[at]!==clear)copy[at]=c;
                }
                if(copy[cy*w+cx]!==clear)copy[cy*w+cx]=gleam;
            }
        }
        return {...layer,pixels:copy};
    }
    // Follow the original pupil in each pose, including the downward gaze.
    // All dimensions are in the atlas grid (one art pixel is 2 x 2).
    const ink={b:0x59e6,e:0x2105,g:0xf5c9,a:0xbba6,'*':0xfffb};
    const open=['.bbb.','be*ea','beeeg','baega','.bgg.'];
    const glanceLeft=['.bbb.','b*eab','beeeg','beegg','.agg.'];
    const glanceRight=['.bbb.','ba*eb','geeeb','ggeeb','.gga.'];
    const small=['.bb.','b*ee','aeea','.gg.'];
    function roundEyes(layer,direction=0){
        const {pixels,w,h}=layer;
        let copy,skipped;
        for(let start=pixels.indexOf(pupil);start!==-1;start=pixels.indexOf(pupil,start+1)){
            if((copy && copy[start]!==pupil)||skipped?.has(start))continue;
            // Walk only connected eye inks. Never use a fixed screen coordinate
            // or a neighbouring prop to find an eye.
            const stack=[start],part=new Set();
            let left=w,top=h,right=0,bottom=0;
            while(stack.length){
                const k=stack.pop();
                if(part.has(k)||!eyeInks.has(pixels[k]))continue;
                part.add(k);
                const x=k%w,y=k/w|0;
                left=Math.min(left,x);right=Math.max(right,x);
                top=Math.min(top,y);bottom=Math.max(bottom,y);
                if(x)stack.push(k-1);
                if(x+1<w)stack.push(k+1);
                stack.push(k-w,k+w);
            }
            const width=right-left+1,height=bottom-top+1;
            // Keep squinting, closed lids and partial eyes behind props intact.
            const walk=height===6 && part.size===20 && pixels[(top+2)*w+left+2]===gleam;
            if(!walk && (height<8 || width<6)){
                skipped??=new Set();
                for(const k of part)skipped.add(k);
                continue;
            }
            // A glance exposes more iris on the side opposite the pupil.
            let irisX=0,irisN=0,pupilX=0,pupilN=0;
            for(const k of part){
                if(pixels[k]===gold){irisX+=k%w;irisN++}
                if(pixels[k]===pupil){pupilX+=k%w;pupilN++}
            }
            const offset=irisN && width>=8 ? irisX/irisN-pupilX/pupilN : 0;
            const shape=walk?small:direction<0?glanceLeft:direction>0?glanceRight:
                offset>1.5?glanceLeft:offset< -1.5?glanceRight:open;
            const x0=left+2*Math.floor((width-shape[0].length*2+2)/4);
            const y0=top+(walk||height>8?0:-2);
            copy??=pixels.slice();
            for(const k of part)copy[k]=ink.b;
            for(let y=0;y<shape.length*2;y++)for(let x=0;x<shape[0].length*2;x++){
                const color=ink[shape[y>>1][x>>1]];
                const px=x0+x,py=y0+y,k=py*w+px;
                if(color && px>=0 && px<w && py>=0 && py<h && pixels[k]!==clear)copy[k]=color;
            }
        }
        return copy?{...layer,pixels:copy}:layer;
    }
    // Keys 31–38 originally sheared the whole face. Keep the seated head rigid:
    // eyes lead, lean one pixel, lift, then settle. Leave props and paws anchored.
    const neck=[46,48,40,46,44,42,48,46,46];
    function lookPose(layer,scene,key){
        const direction=key<4?-1:1,beat=key%4;
        const shift=beat===1||beat===2?direction*2:0,lift=beat>=2?2:0;
        if(!shift&&!lift)return layer;
        const {x,y,w,h,pixels}=layer;
        const width=w+Math.abs(shift),pad=Math.max(0,-shift),join=neck[scene];
        const out=new Uint16Array(width*(h+lift)).fill(clear);
        for(let row=0;row<h;row++){
            const head=row<join;
            out.set(pixels.subarray(row*w,(row+1)*w),
                (head?row:row+lift)*width+pad+(head?shift:0));
        }
        // Extend only the neck seam by one art pixel when the chin lifts.
        if(lift)out.copyWithin(join*width,(join-2)*width,join*width);
        return {x:x-pad,y:y-lift,w:width,h:h+lift,pixels:out};
    }
    return {repair,roundEyes,lookPose};
})();
