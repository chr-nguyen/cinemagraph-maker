const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {writeFileSync,mkdtempSync,readFileSync,rmSync}=require('node:fs');
const {lake}=require('../lake.js');
const {trainColors,renderer}=require('../motion.js');
const {gifWriter,animationPalette}=require('../gif.js');

function checkEffects() {
  const width=96,height=96,n=width*height;
  const mask=new Uint8Array(n).fill(1);
  const data=new Uint8ClampedArray(4*n).fill(128);
  const scene={data,width,height};
  for (let i=0;i<n;i++) data[4*i+3]=255;
  for (const mode of ['glow','flicker','sweep']) {
    const frame=renderer(scene,mask,mode,6);
    const gif=gifWriter(width,height,animationPalette(scene,mask,frame));
    for (let i=0;i<60;i++) gif.add(frame(i/60));
    assert.ok(gif.finish().size>0,mode+' should animate even on a single color');
  }
  const at=(x,y)=>4*(y*width+x);
  const right=renderer(scene,mask,'sweep',6,0)(.25);
  const down=renderer(scene,mask,'sweep',6,90)(.25);
  assert.ok(right[at(24,72)]>right[at(72,24)]);
  assert.ok(down[at(24,72)]<down[at(72,24)]);
  for (let i=0;i<n;i++) {
    data[4*i]=2*(i%width);
    data[4*i+1]=2*Math.floor(i/width);
  }
  for (let angle=0;angle<360;angle+=45) {
    const frame=renderer(scene,mask,'flow',12,angle);
    const rgba=frame(.2),p=at(48,48);
    assert.equal(Math.sign(data[p]-rgba[p]),Math.round(Math.cos(angle*Math.PI/180))||0);
    assert.equal(Math.sign(data[p+1]-rgba[p+1]),Math.round(Math.sin(angle*Math.PI/180))||0);
    const start=frame(0).slice();
    assert.deepEqual(frame(.999999),start);
  }
}

async function test() {
  checkEffects();
  const scene=lake(320,200);
  const {data,width:w,height:h,mask}=scene;
  const tiny={width:5,height:1,data:new Uint8ClampedArray([0,0,0,255,4,4,4,255,255,255,255,255,0,0,0,255,0,0,0,255])};
  const selected=new Uint8Array(5);
  trainColors(tiny)(0,0,30,selected);
  assert.deepEqual([...selected],[1,1,0,0,0]);
  for (const mode of ['ripple','sway','drift','flow','glow','sweep','flicker']) {
    const frame=renderer(scene,mask,mode,5);
    const first=frame(0).slice();
    assert.deepEqual(frame(1),first);
    const lighting=['glow','flicker','sweep'].includes(mode);
    const gif=gifWriter(w,h,lighting?animationPalette(scene,mask,frame):data);
    for (let i=0;i<60;i++) {
      const pixels=frame(i/60);
      assert.deepEqual(pixels.subarray(0,mask.indexOf(1)*4),data.subarray(0,mask.indexOf(1)*4));
      gif.add(pixels);
    }
    const buffer=Buffer.from(await gif.finish().arrayBuffer());
    assert.ok(buffer.includes(Buffer.from('NETSCAPE2.0\x03\x01\0\0\0')));
    if (mode==='ripple' && process.argv[2]) writeFileSync(process.argv[2],buffer);
    const tmp=mkdtempSync(require('node:os').tmpdir()+'/cine-');
    let raw;
    try {
      writeFileSync(tmp+'/in.gif',buffer);
      execFileSync('ffmpeg',['-v','error','-xerror','-i',tmp+'/in.gif','-fps_mode','passthrough','-pix_fmt','rgb24','-f','rawvideo',tmp+'/out.rgb'],{stdio:'inherit'});
      raw=readFileSync(tmp+'/out.rgb');
    } finally { rmSync(tmp,{recursive:true}); }
    const size=w*h*3;
    assert.equal(raw.length,size*60);
    const steps=[];
    for (let i=0;i<60;i++) {
      const a=i*size,b=((i+1)%60)*size;
      let diff=0;
      for (let j=0;j<size;j++) {
        if (!mask[Math.floor(j/3)]) assert.equal(raw[a+j],raw[b+j]);
        else diff+=Math.abs(raw[a+j]-raw[b+j]);
      }
      steps.push(diff);
    }
    const seam=steps.pop()/steps.sort((a,b)=>a-b)[29];
    console.log(mode,buffer.length,'bytes, seam / median change',seam.toFixed(3));
    assert.ok(seam>.65 && seam<1.35);
  }
}
test().catch(e=>{ console.error(e); process.exitCode=1; });
