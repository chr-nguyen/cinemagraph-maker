// The director uses the same editable layers for suggestions and typed requests.
const eventNames={drop:'Coffee drop',vapor:'Steam curl',rain:'Rainfall',trail:'Rain on glass',
  snow:'Snowfall',rings:'Impact ring',fire:'Flames & sparks',embers:'Embers',
  fireflies:'Fireflies',spin:'Record rotation',blink:'Eyelid study'};
function rectangle(scene,x,y,r,b) {
  const {width:w,height:h}=scene, area=new Uint8Array(w*h);
  const left=Math.max(0,Math.round(x)),right=Math.min(w,Math.round(r));
  if (right>left) for(let v=Math.max(0,Math.round(y));v<Math.min(h,Math.round(b));v++) area.fill(1,v*w+left,v*w+right);
  return area;
}
const language=[
  ['trail',/\b(raindrops?|rain (?:on|down) (?:the )?(?:glass|window)|streaks? on glass)\b/],
  ['drop',/\b(drops?|droplets?|drips?|dripping|dripper|drips? down|dripping coffee)\b/],
  ['vapor',/\b(steam(?:ing)?|vapou?r|smoke|wisps?)\b/],
  ['rain',/\b(rain|raining|rainfall|drizzle|shower)\b/],
  ['snow',/\b(snow(?:fall|flakes?|ing)?)\b/],
  ['rings',/\b(rings?|ripples?|splash(?:es)?)\b/],
  ['fireflies',/\b(fireflies|firefly|lightning bugs?)\b/],
  ['fire',/\b(fire|flames?|campfire|fireplace|bonfire)\b/],
  ['embers',/\b(embers?|sparks?)\b/],
  ['blink',/\b(eyelid study|blink(?:s|ing)?)\b/],
  ['spin',/\b(spin(?:s|ning)?|rotat(?:e|es|ing|ion)|revolv(?:e|es|ing))\b/],
  ['plant',/\b(rooted plant|sway(?:s|ing)?|breeze|rustl(?:e|es|ing))\b/],
  ['flicker',/\b(flicker(?:s|ing)?|twinkle(?:s)?)\b/],
  ['glow',/\b(glow(?:s|ing)?|pulse|pulsing)\b/],
  ['drift',/\bdrift\b/],
  ['ripple',/\b(waves?|water ripples)\b/],
  ['flow',/\b(flow(?:s|ing)?|waterfall)\b/]
];
function interpret(input) {
  const text=input.toLowerCase().trim();
  const allow=new Set(),excluded=new Set();
  const clauses=text.replace(/\b(no|without|avoid|do not|don't|never|except|keep|leave|but)\b/g,',$1 ')
    .split(/[.,;!\n]/);
  for (const clause of clauses) {
    const target=/^\s*(no |without |avoid |do not |don't |never |except )/.test(clause) ||
      /\b(still|stationary|fixed|unchanged|motionless|static)\b/.test(clause)?excluded:allow;
    for(const [key,re] of language) if(re.test(clause)) target.add(key);
  }
  if(excluded.has('rain'))excluded.add('trail');
  if(excluded.has('trail'))excluded.add('rain');
  for(const key of excluded) allow.delete(key);
  if(allow.has('trail')) allow.delete('rain');
  if(allow.has('fire')) allow.delete('embers');
  if(allow.has('drop')||allow.has('ripple')) allow.delete('rings');
  const cycles=/\b(twice|two|2)\b/.test(text)?2:/\b(three|3|thrice)\b/.test(text)?3:1;
  const wind=/\bleft\b/.test(text)?-65:/\bright\b/.test(text)?65:undefined;
  const strength=/\b(gently|gentle|soft|softly|faint|slight|subtle|small)\b/.test(text)?3:
    /\b(strong|heavy|intense|bright|large)\b/.test(text)?10:6;
  return {modes:[...allow],noRings:excluded.has('rings'),noEmbers:excluded.has('embers'),cycles,wind,strength,seconds:/\b(slow|slowly)\b/.test(text)?6:/\b(quick|quickly|fast)\b/.test(text)?2:0,
    caution:/\b(keep|leave|except|avoid|protect|lock|without)\b/.test(text)};
}
function conceptList(title,suggestions,creative) {
  const cards=[],seen=new Set();
  function offer(name,description,...modes) {
    if(cards.length===3 || seen.has(modes.join(',')))return;
    seen.add(modes.join(',')); cards.push({name,description,modes});
  }
  const has=mode=>suggestions.some(s=>s.mode===mode&&!s.review);
  const coffee=/coffee|espresso|café|tea\b|kettle|pour.over|barista/i.test(title)||has('smoke')||has('drip');
  if(creative) offer('Afterglow','Little fireflies trace arcs and fade away.','fireflies');
  if(coffee) {
    offer('One drop','A bead gathers, falls and sends rings across the cup.','drop');
    offer('Fresh brew','A curl of steam rises and dissolves.','vapor');
    offer('Rainy morning','Rain on glass, a falling drop and a plume of steam.','trail','vapor','drop');
  }
  if(/campfire|bonfire|fireplace|lonelyfire/i.test(title)) {
    offer('Stoke the fire','Flame tips bend and cast off sparks.','fire');
    offer('Last embers','Sparks lift out of the ashes.','embers');
    offer('Smoke signals','A wisp unfurls above the embers.','embers','vapor');
  }
  if(/record|vinyl|turntable/i.test(title))offer('One revolution','Frame the disc, then lock the tonearm.','spin');
  if(/rain|umbrella|city|tokyo|street/i.test(title)) {
    offer('Passing shower','Slanting streaks cross the scene.','rain');
    offer('Behind glass','Beads of water trail down the window.','trail');
  }
  if(/lake|stillwater|pond|ocean/i.test(title)||has('ripple')) {
    offer('A single impact','One circular wave expands and settles.','rings');
    offer('Soft weather','Rain falls over moving reflections.','rain','ripple');
  }
  if(has('plant'))offer('Evening breeze','A gust bends the tips while the base stays rooted.','plant');
  if(has('glow')||has('flicker'))offer('Light in the dark','A bright detail shimmers softly.',has('flicker')?'flicker':'glow');
  if(has('flow'))offer('Running water','Follow a stream in one direction.','flow');
  if(has('drift'))offer('Soft drift','A patch of soft texture drifts back into place.','drift');
  if(creative || /rain|umbrella|city|tokyo|street|snow|outdoor|forest/i.test(title)) {
    offer('First snow','Flakes drift past at different depths.','snow');
    offer('Passing shower','Slanting streaks cross the scene.','rain');
  }
  offer('Light pulse','Choose a bright detail to slowly brighten and dim.','glow');
  offer('Gentle movement','Mark a leaf or fabric edge to sway in a breeze.','plant');
  offer('Rising steam','Place a curl above a warm surface.','vapor');
  return cards;
}
function planLayer(scene,suggestions,mode,opts={}) {
  const {width:w,height:h}=scene;
  const item=suggestions.find(s=>s.mode===mode) ||
    (mode==='flicker'&&suggestions.find(s=>s.mode==='glow'));
  let area=mode==='ripple'&&scene.mask?scene.mask:item?.mask, calibrated=false;
  const rect=(x,y,r,b)=>rectangle(scene,x*w,y*h,r*w,b*h);
  if(scene.cafe) {
    const areas={drop:[337,202,464,333],vapor:[310,212,422,322],rings:[340,310,461,333],
      rain:[0,0,215,363],snow:[0,0,215,363],trail:[0,0,215,363]};
    if(areas[mode]) {
      area=rectangle(scene,...areas[mode]);
      calibrated=true;
      // Stop the splash and waves at the near edge of the visible liquid.
      if(mode==='drop'||mode==='rings') {
        for(let y=322;y<333;y++)for(let x=337;x<464;x++) {
          if(((x-400)/74)**2+((y-322)/10)**2>=1)area[y*w+x]=0;
        }
      }
    }
  }
  if(!area && mode==='vapor')area=suggestions.find(s=>s.mode==='smoke')?.mask;
  if(!area && mode==='drop')area=suggestions.find(s=>s.mode==='drip')?.mask;
  if(!area && mode==='rings') {
    const water=scene.mask||suggestions.find(s=>s.mode==='ripple')?.mask;
    if(water) {
      const box=extent(water,w);
      area=rectangle(scene,box.left+.23*box.width,box.top+.18*box.height,box.right-.23*box.width,box.bottom-.17*box.height);
      for(let i=0;i<area.length;i++)area[i]&=water[i];
    }
  }
  const placement=!!item?.review || (!calibrated && (mode==='vapor'||mode==='drop')) || !area && !['snow','rain','fireflies'].includes(mode);
  if(!area) {
    if(mode==='drop')area=rect(.36,.27,.64,.72);
    else if(mode==='vapor')area=rect(.35,.18,.65,.63);
    else if(mode==='fire'||mode==='embers')area=rect(.32,.25,.68,.8);
    else if(mode==='blink')area=rect(.43,.41,.57,.49);
    else if(mode==='spin')area=rect(.18,.31,.82,.79);
    else if(mode==='rings')area=rect(.25,.6,.75,.81);
    else area=rect(0,0,1,1);
  }
  return {...item,noRings:opts.noRings,noEmbers:opts.noEmbers,kind:eventNames[mode]||item?.kind||mode,mode,mask:area,
    strength:opts.strength??item?.strength??6,cycles:opts.cycles??1,phase:0,
    wind:opts.wind??item?.wind??(mode==='rain'?-28:mode==='vapor'?-26:0),placement,
    impact:calibrated&&mode==='drop'?92:85, additive:eventModes.includes(mode)};
}
