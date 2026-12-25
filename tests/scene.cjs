const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {animationPalette,gifWriter}=require('../gif.js');
const {renderer,feather}=require('../motion.js');
const runtime=vm.createContext({renderer,feather,Uint8Array,Float32Array,Uint32Array,Math});
for (const file of ['dynamics','scene']) vm.runInContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),runtime);
const {scenePlan,composeScene}=runtime;
const width=180,height=128,n=width*height;
const scene={width,height,data:new Uint8ClampedArray(n*4)};
function region(label,x,y,w,h) {
  const mask=new Uint8Array(n);
  for(let j=y;j<y+h;j++) mask.fill(1,j*width+x,j*width+x+w);
  return {label,mask};
}
const sceneLabels=[region('plant',4,10,36,93),region('lamp',48,40,28,22),
  region('waterfall',80,3,20,88),region('lake',60,101,116,26),
  region('sink',110,40,26,55),region('pot',140,70,36,16),region('person',140,30,10,32)];
for(let i=0;i<n;i++){
  const a=sceneLabels[1].mask[i]?216:60+(i%39);
  scene.data.set([a,a,a,255],4*i);
}
const plan=scenePlan(scene,sceneLabels,[]);
const layer=mode=>plan.find(item=>item.mode===mode);
for (const mode of ['drip','smoke','plant','flicker','ripple','flow']) assert.ok(layer(mode),mode);
assert.equal(layer('flow').direction,90);
assert.equal(layer('plant').strength,2);
assert.equal(scenePlan(scene,[...sceneLabels,region('sky',0,0,40,8)],[]).find(l=>l.mode==='plant').strength,5);
assert.ok(layer('drip').review && layer('smoke').review);
assert.ok(!layer('smoke').mask.some((v,i)=>v && sceneLabels[6].mask[i]));
const layers=plan.map((l,i)=>({...l,strength:l.strength||6,cycles:i%2+1,phase:i*25,opacity:90,wind:18}));
for(const item of layers){
  const render=composeScene(scene,[item]);
  const start=render(0).slice();
  assert.deepEqual(render(1),start);
  assert.notDeepEqual(render(.23),start,item.mode+' has motion');
  const hidden=composeScene(scene,[{...item,hidden:true}]);
  assert.deepEqual(hidden(.23),scene.data);
}
const plant=composeScene(scene,[layer('plant')])(.3);
const root=4*(102*width+4);
assert.deepEqual(plant.slice(root,root+36*4),scene.data.slice(root,root+36*4));
const frame=composeScene(scene,layers);
const gif=gifWriter(width,height,animationPalette(scene,frame.union,frame));
for(let j=0;j<60;j++) gif.add(frame(j/60));
async function test(){
  const tmp=fs.mkdtempSync(require('node:os').tmpdir()+'/scene-');
  try{
    fs.writeFileSync(tmp+'/output.gif',Buffer.from(await gif.finish().arrayBuffer()));
    execFileSync('ffmpeg',['-v','error','-xerror','-i',tmp+'/output.gif','-fps_mode','passthrough','-f','rawvideo','-pix_fmt','rgb24',tmp+'/out.rgb'],{stdio:'inherit'});
    const bytes=fs.readFileSync(tmp+'/out.rgb');
    assert.equal(bytes.length,n*3*60);
    const changes=[];
    for(let j=0;j<60;j++){
      let change=0;
      for(let p=0;p<n*3;p++){
        const diff=Math.abs(bytes[j*n*3+p]-bytes[(j+1)%60*n*3+p]);
        if (!frame.union[Math.floor(p/3)]) assert.equal(diff,0);
        change+=diff;
      }
      changes.push(change);
    }
    const wrap=changes.pop();
    assert.ok(wrap>0 && wrap<=Math.max(...changes)*1.15);
    console.log('Scene rules, root anchoring, six-layer decoded GIF and static background passed');
  }finally{fs.rmSync(tmp,{recursive:true});}
}
test().catch(e=>{console.error(e);process.exitCode=1;});
