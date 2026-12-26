// Local coordinates let each motion follow the scale of its own subject.
function extent(mask,w) {
  let left=w,right=-1,top=Infinity,bottom=-1,count=0;
  for (let i=0;i<mask.length;i++) if (mask[i]) {
    const x=i%w,y=Math.floor(i/w);
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);count++;
  }
  return {left,right,top,bottom,count,width:right-left+1,height:bottom-top+1};
}

function physicalRenderer(scene,layer,indices) {
  const {width:w,height:h,data}=scene;
  const {mask,mode,strength,wind=0,origin=50}=layer;
  const box=extent(mask,w),out=data.slice();
  const height=Math.max(1,box.height-1),width=Math.max(1,box.width-1);
  const intensity=strength/12,air=wind/100;
  const edge=feather(mask,w,h,Math.max(2,Math.min(9,Math.round(width*.08))));
  const tau=2*Math.PI;
  // Interpolate only from inside the subject. Missing samples retain the still.
  function sample(i,x,y,blend) {
    const u=Math.floor(x),v=Math.floor(y),fx=x-u,fy=y-v;
    if (u<0||v<0||u>=w-1||v>=h-1) return;
    const p=v*w+u;
    const a=(1-fx)*(1-fy)*mask[p]*blend,b=fx*(1-fy)*mask[p+1]*blend;
    const c=(1-fx)*fy*mask[p+w]*blend,d=fx*fy*mask[p+w+1]*blend;
    for (let k=0;k<3;k++) {
      const base=data[i*4+k];
      out[i*4+k]=out[i*4+k]+a*(data[p*4+k]-base)+b*(data[p*4+4+k]-base)
        +c*(data[(p+w)*4+k]-base)+d*(data[(p+w+1)*4+k]-base);
    }
  }
  return phase=>{
    const f=phase%1,t=tau*f;
    const fall=Math.max(0,Math.min(1,(f-.16)/.64));
    const center=box.left+width*origin/100;
    const radius=Math.max(1.4,Math.min(width*.36,height*.067,12)*(.45+intensity));
    const dropY=box.top+radius+(height-2*radius)*fall*fall;
    const fade=Math.min(1,f/.14,Math.max(0,(.83-f)/.06));
    const blend=.5-.5*Math.cos(Math.PI*f);
    const splash=Math.max(0,(f-.78)/.22);
    for (let j=0;j<indices.length;j++) {
      const i=indices[j],x=i%w,y=Math.floor(i/w);
      const z=(box.bottom-y)/height,u=(x-box.left)/width;
      const k=i*4;
      out[k]=data[k];out[k+1]=data[k+1];out[k+2]=data[k+2];
      if (mode==='plant') {
        // A fixed root, delayed tip, and a weaker second gust.
        const flex=z*z*(3-2*z);
        const gust=Math.sin(t-1.3*z+u*.45)+.26*Math.sin(2*t+u*4-z*2);
        const dx=flex*intensity*Math.min(24,height*.13)*(gust+.45*air)*edge[i];
        sample(i,x-dx,y-.5*dx*dx/height,1);
      } else if (mode==='smoke') {
        // Carry the photographed texture upward while the column spreads.
        const curl=Math.sin(t-5*z)+.36*Math.sin(2*t-11*z+u*3);
        const travel=height*(.10+.42*intensity);
        const dx=width*intensity*z*(.15*curl+.32*air)*edge[i];
        sample(i,x-dx,y+travel*f,1-blend);
        sample(i,x-dx,y-travel*(1-f),blend);
        const offset=(u-origin/100-.22*air*z-.08*curl*z)/(.12+.22*z);
        const density=Math.exp(-offset*offset)*Math.sin(Math.PI*z)*edge[i];
        const mist=intensity*density*(.21+.12*Math.sin(3*t-z*13+u*4)+.07*Math.cos(2*t-z*9));
        for (let c=0;c<3;c++) out[k+c]+=(235-out[k+c])*mist;
      } else {
        // Grow at the nozzle, accelerate under gravity and dissipate on impact.
        const px=(x-center)/radius,py=(y-dropY)/(radius*(1.18+.55*fall));
        const r2=px*px+py*py;
        if (r2<1 && fade>0) {
          sample(i,x-px*radius*.6,y-py*radius*.65,fade);
          const shine=Math.exp(-18*((px+.32)**2+(py+.38)**2));
          const gain=(.17+.57*shine+.34*r2**4)*fade*(.5+.5*intensity);
          for (let c=0;c<3;c++) out[k+c]+=(255-out[k+c])*gain;
        }
        if (splash>0 && box.bottom-y<radius*2) {
          const r=Math.hypot(x-center,(box.bottom-radius*.6-y)*3)/radius;
          const gain=.48*intensity*Math.sin(Math.PI*splash)*Math.exp(-5*(r-3*splash)**2);
          for (let c=0;c<3;c++) out[k+c]+=(255-out[k+c])*gain;
        }
      }
    }
    return out;
  };
}

// Every layer uses a whole number of cycles per exported loop.
function composeScene(scene,layers,locks) {
  const out=scene.data.slice(),union=new Uint8Array(scene.width*scene.height);
  const passes=[];
  for (const layer of layers) {
    if (layer.hidden) continue;
    const indices=[];
    for (let i=0;i<union.length;i++) if (layer.mask[i] && !locks?.[i]) { indices.push(i);union[i]=1; }
    if (!indices.length) continue;
    const render=typeof eventModes!=='undefined' && eventModes.includes(layer.mode)?eventRenderer(scene,layer):
      ['plant','smoke','drip'].includes(layer.mode)?
      physicalRenderer(scene,layer,indices):renderer(scene,layer.mask,layer.mode,layer.strength,layer.direction);
    passes.push({layer,indices,render});
  }
  function frame(phase) {
    out.set(scene.data);
    for (const {layer,indices,render} of passes) {
      const f=((phase%1)*(layer.cycles||1)+(layer.phase||0)/360)%1;
      const pixels=render(layer.pixel?Math.floor(f*12)/12:f),alpha=(layer.opacity??100)/100;
      for (let j=0;j<indices.length;j++) {
        const k=indices[j]*4;
        for (let c=0;c<3;c++) out[k+c]+=(pixels[k+c]-(layer.additive?scene.data[k+c]:out[k+c]))*alpha;
      }
    }
    return out;
  }
  frame.union=union;
  return frame;
}
if (typeof module!=='undefined') module.exports={extent,composeScene,physicalRenderer};
