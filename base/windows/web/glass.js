// Feather the glass contour while sampling the panorama on its original pixel grid.
const BubbleGlass=(()=>{
    const centerX=132,centerY=87,radius=85,cell=2;
    const clamp=value=>Math.max(0,Math.min(1,value));
    const smooth=value=>{
        const u=clamp(value);
        return u*u*(3-2*u);
    };
    const stepShift=value=>Math.round(value/cell)*cell;
    const palette={
        pearl:[249,253,255],sky:[184,229,250],mint:[130,222,209],
        lilac:[167,155,229],rose:[245,177,216],
        lamp:[255,205,136],station:[224,246,255]
    };

    function lighting(scene,phase,event){
        const motion=phase<0?0:Math.floor(phase/1120)%24;
        let sweep=-1;
        if(event>=0 && phase>=0 && (scene===1||scene===7)){
            // One arrival out of three carries a brief reflection.
            const at=scene===7?phase%110700-5900:phase%126720-10010;
            if(at>=0 && at<1440)sweep=Math.floor(at/90)/16;
        }
        return {scene,motion,sweep};
    }

    // The contour and normals do not depend on the weather or scene.
    const normals=new Float64Array(176*174*3);
    for(let y=0;y<174;y++)for(let x=0;x<176;x++){
        const dx=x+.5-88,dy=(y+.5-centerY)*.995;
        const distance=Math.hypot(dx,dy),nx=dx/distance,ny=dy/distance;
        const i=(y*176+x)*3;
        normals[i]=nx;normals[i+1]=ny;
        normals[i+2]=radius+.85*nx*(3*ny*ny-nx*nx)-.35*nx*ny-distance;
    }
    function draw(surface,out,width,height,glass,viewShift){
        const {scene,motion,sweep}=glass;
        const drift=Math.sin(motion*Math.PI/12)*.060;
        const lampX=60-viewShift,lampLength=Math.hypot(lampX,5);
        const beamAngle=-2.68+2.08*(scene===7?1-sweep:sweep);
        const beamX=Math.cos(beamAngle),beamY=Math.sin(beamAngle);
        const trainLevel=sweep<0?0:Math.round(Math.sin(Math.PI*sweep)*4)/4;
        let p=0;
        for(let y=0;y<height;y++)for(let x=centerX-88;x<centerX+88;x++){
            const nx=normals[p++],ny=normals[p++],depth=normals[p++];
            const alpha=Math.round(255*clamp(depth+.55));
            if(!alpha)continue;
            const at=y*width+x,base=surface[at];
            const i=at*4;
            if(depth>=15){
                out[i]=(base&31)*255/31;
                out[i+1]=((base>>5)&63)*255/63;
                out[i+2]=(base>>11)*255/31;
                out[i+3]=255;
                continue;
            }

            const top=-.53*nx-.85*ny;
            const across=.85*nx-.53*ny+drift;
            const bottom=.42*nx+.91*ny;
            const warm=scene===8?(lampX*nx+5*ny)/lampLength:-1;
            const beam=nx*beamX+ny*beamY;
            const film=ny>.43?(nx>-.12?palette.lilac:palette.rose):
                nx<-.26?palette.mint:nx>.43?palette.lilac:palette.sky;
            // One lip, fading into the scene. Local reflections brighten portions
            // of that lip without tracing a second contour.
            const edge=clamp(1-depth/8);
            let ink=top>.63?palette.pearl:film;
            let blend=(top>.63?.87:.69)*edge*edge;
            if(bottom>.94 && depth<4){
                ink=palette.rose;
                blend=Math.max(blend,.46);
            }else if(warm>.9 && depth<15){
                ink=palette.lamp;
                blend=Math.max(blend,.54*smooth((warm-.9)/.085)*smooth((15-depth)/9));
            }
            // Two tapered glints on the glass face, strongest towards the light.
            const softbox=smooth(1-Math.abs((across+.23)/.34));
            const smallGlint=smooth(1-Math.abs((across-.42)/.13));
            const glint=top>.55?Math.max(
                .82*softbox*smooth(1-Math.abs(depth-6)/5.8),
                .67*smallGlint*smooth(1-Math.abs(depth-4)/3.4)
            ):0;
            const rail=trainLevel*.86*smooth((beam-.91)/.073)*smooth((15-depth)/9);

            const sx=stepShift(-nx*2),sy=stepShift(-ny*2);
            const bend=.65*edge*edge;
            const split=depth<4 && (nx<-.64||nx>.67||ny>.77);
            const redX=split?stepShift(nx*2):0,redY=split?stepShift(ny*2):0;
            const sampleX=x+sx,sampleY=y+sy;
            const refracted=bend?surface[sampleY*width+sampleX]:base;
            const red=split?surface[(sampleY+redY)*width+sampleX+redX]:refracted;
            const blue=split?surface[(sampleY-redY)*width+sampleX-redX]:refracted;
            let rr=((base>>11)*(1-bend)+(red>>11)*bend)*255/31;
            let gg=(((base>>5)&63)*(1-bend)+((refracted>>5)&63)*bend)*255/63;
            let bb=((base&31)*(1-bend)+(blue&31)*bend)*255/31;
            rr+=(ink[0]-rr)*blend;
            gg+=(ink[1]-gg)*blend;
            bb+=(ink[2]-bb)*blend;
            rr+=(palette.pearl[0]-rr)*glint;
            gg+=(palette.pearl[1]-gg)*glint;
            bb+=(palette.pearl[2]-bb)*glint;
            if(rail){
                rr+=Math.max(0,palette.station[0]-rr)*rail;
                gg+=Math.max(0,palette.station[1]-gg)*rail;
                bb+=Math.max(0,palette.station[2]-bb)*rail;
            }
            out[i]=bb*alpha/255;
            out[i+1]=gg*alpha/255;
            out[i+2]=rr*alpha/255;
            out[i+3]=alpha;
        }
    }
    return {draw,lighting};
})();

