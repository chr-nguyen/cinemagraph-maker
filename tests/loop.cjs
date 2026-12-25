const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {writeFileSync,mkdtempSync,readFileSync,rmSync}=require('node:fs');
const {lake}=require('../lake.js');
const {trainColors,renderer}=require('../motion.js');
const {gifWriter}=require('../gif.js');

async function test() {
  const scene=lake(320,200);
  const {data,width:w,height:h,mask}=scene;
  const tiny={width:5,height:1,data:new Uint8ClampedArray([0,0,0,255,4,4,4,255,255,255,255,255,0,0,0,255,0,0,0,255])};
  const selected=new Uint8Array(5);
  trainColors(tiny)(0,0,30,selected);
  assert.deepEqual([...selected],[1,1,0,0,0]);
  for (const mode of ['ripple','sway','drift']) {
    const frame=renderer(scene,mask,mode,5);
    const first=frame(0).slice();
    assert.deepEqual(frame(1),first);
    const gif=gifWriter(w,h,data);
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
