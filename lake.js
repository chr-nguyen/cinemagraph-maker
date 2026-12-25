// A small original landscape, also used as the test fixture.
function lake(width=640,height=400) {
  const data=new Uint8ClampedArray(width*height*4);
  const mask=new Uint8Array(width*height);
  const mix=(a,b,f)=>a.map((v,j)=>v+(b[j]-v)*Math.min(1,Math.max(0,f)));
  const {sin,cos}=Math;
  let seed=41;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const horizon=Math.floor(height*.59);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const i=y*width+x,u=x/width,v=y/height;
    let rgb;
    if (y<horizon) {
      rgb=mix([60,71,118],[255,163,123],v*1.95);
      const r=Math.hypot((u-.64)*width/height,v-.215);
      rgb=mix(rgb,[255,219,145],.7*Math.exp(-r*6));
      if (r<.083) rgb=[255,239,181];
      for (let k=0;k<4;k++) {
        const z=u*9+k*11;
        const ridge=.343+.075*k+.085*sin(z)+.033*sin(3*z)+.011*cos(8*z)+.005*sin(21*z);
        if (v>ridge) rgb=[[173,97,111],[119,76,104],[63,58,88],[30,40,65]][k];
      }
      if (v>.572) rgb=[29,37,58];
    } else {
      mask[i]=1;
      const depth=(y-horizon)/(height-horizon);
      const f=sin((u*16+v*240)+4*sin(v*91)+cos(u*6))+sin(v*410+u*24+3*sin(v*82));
      const band=cos(v*380+sin(u*44+v*41))+f;
      rgb=mix([204,124,112],[31,51,81],depth+.07*f);
      rgb=mix(rgb,[255,192,113],Math.exp(-Math.abs(u-.64)*12)*.65);
      if (Math.abs(u-.64)<.015+.085*depth+.035*f && band>.1) rgb=[255,221,149];
      if (band<-.5) rgb=mix(rgb,[42,48,79],.32);
      if (u<.26-depth*.5+f*.023 || u>.77+depth*.47+f*.03) rgb=mix(rgb,[39,43,70],.72);
    }
    const grain=(random()-.5)*7;
    for (let j=0;j<3;j++) data[4*i+j]=rgb[j]+grain;
    data[4*i+3]=255;
  }
  return {data,width,height,mask};
}
if (typeof module!=='undefined') module.exports={lake};
