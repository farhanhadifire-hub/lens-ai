'use strict';
const KEY='lens-v7';let prefs={};try{prefs=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
const P={hist:false,warn:false,mark:false,op:.7,...prefs};
let all=[],light=null,shotBusy=false;
function save(){try{localStorage.setItem(KEY,JSON.stringify({...P,grid,ratio,timer,style:photoStyle,ev:state.exposure,mirror:mirrorOn,minimal:state.minimal}))}catch{}}
function buzz(){navigator.vibrate?.(8)}

document.querySelector('.viewfinder').insertAdjacentHTML('beforeend','<canvas id="hist" width="96" height="44" hidden></canvas><div id="warn"></div><section id="ai" aria-label="AI Director"></section>');
$('menuBtn').textContent='⚙';$('menuBtn').ariaLabel='Settings';
$('flipBtn').textContent='✦';$('flipBtn').ariaLabel='AI Director';$('flipBtn').id='aiBtn';
$('gridBtn').hidden=true;
$('ratioBtn').insertAdjacentHTML('afterend','<button class="control" id="evBtn"><b>☼</b><small>Exposure</small></button>');
$('evBtn').onclick=openExposure;

const GROUPS={Composition:[['g:thirds','▦','Thirds'],['g:golden','φ','Golden ratio'],['g:square','⊞','Centre cross'],['g:symmetry','◫','Symmetry'],['g:leading','╱','Leading lines'],['g:portrait','▯','Portrait frame'],['g:landscape','▭','Landscape'],['level','⌁','Horizon level']],
Lighting:[['hist','▟','Histogram'],['warn','!','Light warnings']],
Utilities:[['mirror','⇋','Mirror'],['burst','▤','Burst of 3'],['styles','◐','Photo styles'],['mark','©','Watermark'],['minimal','◌','Clean view']]};
function isOn(k){return k.startsWith('g:')?grid===k.slice(2):({level:levelOn,hist:P.hist,warn:P.warn,mirror:mirrorOn,mark:P.mark,minimal:state.minimal})[k]}
featureMarkup=()=>Object.entries(GROUPS).map(([n,l])=>`<h3>${n}</h3><div class="tiles">${l.map(([k,i,t])=>`<button class="tile ${isOn(k)?'active':''}" data-tool="${k}" aria-pressed="${!!isOn(k)}"><b>${i}</b>${t}</button>`).join('')}</div>`).join('')+`<label class="op">Guide strength <input class="slider" id="op" type="range" min=".2" max="1" step=".05" value="${P.op}"></label>`;
showStudio=()=>{$('ai').classList.remove('open');drawer('Tools',featureMarkup())};
$('toolsBtn').onclick=showStudio;
applyGrid=g=>{grid=g;$('guideLayer').className='guide-layer '+({thirds:'grid3',four:'grid4',square:'square',golden:'golden',leading:'leading',symmetry:'symmetry',portrait:'pframe',landscape:'lframe'}[g]||'')};
function settings(){drawer('Settings',`<p>Settings are remembered on this iPhone. Photos last only for this session, so save them from the gallery.</p><p>0.5×, torch, focus and zoom depend on what Safari exposes. Video is recorded without sound and uses the full sensor frame.</p><button class="wide-action" id="wipe">Reset all settings</button>`)}
$('menuBtn').onclick=settings;
$('drawerContent').addEventListener('click',async e=>{
 if(e.target.id==='wipe'){try{localStorage.removeItem(KEY)}catch{}location.reload()}
 const b=e.target.closest('[data-tool]');if(!b)return;const k=b.dataset.tool;buzz();
 if(k==='styles')return openStyles();
 if(k==='burst'){closeDrawer();return burstCapture()}
 if(k.startsWith('g:'))applyGrid(grid===k.slice(2)?'off':k.slice(2));
 else if(k==='level')await toggleLevel();
 else if(k==='mirror')toggleMirror();
 else if(k==='minimal'){state.minimal=!state.minimal;$('viewfinder').classList.toggle('minimal-view',state.minimal)}
 else P[k]=!P[k];
 save();showStudio();tick(true)});
$('drawerContent').addEventListener('input',e=>{if(e.target.id==='op'){P.op=+e.target.value;$('guideLayer').style.opacity=P.op}});
document.addEventListener('click',()=>setTimeout(save));document.addEventListener('change',save);

function stamp(x,w,h){if(!P.mark)return;const s=Math.max(16,w*.028);x.save();x.setTransform(1,0,0,1,0,0);x.font=`600 ${s}px -apple-system,sans-serif`;x.textAlign='right';x.shadowColor='#000';x.shadowBlur=6;x.fillStyle='#fffd';x.fillText('LENS AI',w-s,h-s);x.restore()}

// Light analysis on a tiny copy of the frame
function measure(){if(video.readyState<2)return null;const c=lightCanvas.getContext('2d',{willReadFrequently:true});c.drawImage(video,0,0,48,36);const d=c.getImageData(0,0,48,36).data,h=Array(48).fill(0);let sum=0,hi=0,lo=0,L=0,R=0,mid=0,edge=0;
 for(let i=0;i<d.length;i+=4){const y=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2],n=i/4,px=n%48,py=n/48|0;sum+=y;h[y/5.34|0]++;if(y>246)hi++;if(y<18)lo++;px<24?L+=y:R+=y;if(px>11&&px<36&&py>8&&py<27)mid+=y;else edge+=y}
 const n=1728,side=(mirrored()?-1:1)*(L-R)/864;
 return {average:sum/n,high:hi/n,low:lo/n,h,side,back:edge/(n-432)-mid/432>45}}
analyseLight=()=>measure()||{average:128,high:0,low:0};
function lightTips(l){if(!l)return['Waiting for the camera'];const t=[];
 if(l.average<62)t.push('Low light: brace your phone or find a lamp or window');
 if(l.high>.13)t.push('Highlights are clipping: lower exposure');
 if(l.low>.3)t.push('Deep shadows: turn the subject towards the light');
 if(l.back)t.push('Possible backlight: move so the light is beside you');
 if(Math.abs(l.side)>30)t.push(`Stronger light from the ${l.side>0?'left':'right'}: use it to shape your subject`);
 return t.length?t:['Exposure looks balanced']}
function shots(){const out=[],has=(...c)=>all.find(p=>c.includes(p.class));
 if(has('person'))out.push('Portrait: put their eyes near the upper third');
 if(has('dog','cat','bird','horse'))out.push('Get down to the animal’s eye level');
 if(has('pizza','cake','sandwich','bowl','donut','banana','apple'))out.push('Food: try straight overhead, then 45°');
 if(has('potted plant','vase'))out.push('Move close and let the background fall away');
 if(has('car','bus','truck','bicycle','motorcycle','boat'))out.push('Shoot from low down, with room ahead of the vehicle');
 if(has('chair','couch','bench','dining table','bed'))out.push('Step back and use the furniture’s lines to lead the eye');
 if(light&&Math.abs(light.side)>30)out.push('Side light: capture the texture it picks out');
 return out.length?out:['Nothing I recognise yet. Try a symmetry or leading-lines guide on architecture or landscapes.']}
function panel(){const el=$('ai');if(!el.classList.contains('open'))return;const names=all.map(p=>`${p.score<.65?'possibly ':''}${p.class} ${Math.round(p.score*100)}%`);
 const tip=aiOn&&lastPrediction?$('hint').textContent:'No subject locked';
 el.innerHTML=`<header><strong>AI Director</strong><button id="aiToggle" class="${aiOn?'active':''}">${aiOn?'On':'Off'}</button><button id="aiClose" aria-label="Close">×</button></header>${aiOn?`<p><b>${$('aiState').textContent.replace('AI ON · ','')}</b> ${tip}</p><p>Sees: ${names.join(', ')||'no known objects'}</p><p>${lightTips(light).join('<br>')}</p><button class="wide-action" id="find">Find the Shot</button>${shotBusy?`<ul>${shots().map(s=>`<li>${s}</li>`).join('')}</ul>`:''}`:'<p>Turn on for subject detection, lighting advice and shot ideas. Runs on your iPhone; the first load needs internet.</p>'}`}
$('aiBtn').onclick=()=>{closeDrawer();$('ai').classList.toggle('open');panel()};
$('ai').onclick=async e=>{e.stopPropagation();const id=e.target.id;if(id==='aiClose')$('ai').classList.remove('open');if(id==='find')shotBusy=!shotBusy;if(id==='aiToggle'){const p=toggleAI();panel();await p;all=[];lastPrediction=null}panel()};
let detecting=false;
detect=async()=>{clearTimeout(detectLoop);if(!aiOn||!model||detecting)return;detecting=true;try{if(!document.hidden&&video.readyState>=2){const r=await model.detect(video);if(aiOn){all=r.filter(p=>p.score>.48).sort((a,b)=>b.score-a.score);lastPrediction=all[0]||null;light=measure();drawPrediction(lastPrediction,light);panel()}}}catch{}detecting=false;if(aiOn)detectLoop=setTimeout(detect,1100)};

function tick(){$('hist').hidden=!P.hist;if(!P.warn)$('warn').textContent='';if(document.hidden||!(P.hist||P.warn))return;const l=measure();if(!l)return;
 if(P.hist){const c=$('hist').getContext('2d'),m=Math.max(...l.h);c.clearRect(0,0,96,44);c.fillStyle='#8ff6ff';l.h.forEach((v,i)=>c.fillRect(i*2,44-v/m*42,2,v/m*42))}
 if(P.warn)$('warn').textContent=lightTips(l)[0]}
setInterval(tick,700);

grid=prefs.grid||'off';applyGrid(grid);$('guideLayer').style.opacity=P.op;
if(AR[prefs.ratio]){ratio=prefs.ratio;$('ratioReadout').textContent=ratio;$('ratioBtn').querySelector('small').textContent=ratio;layoutFrame()}
if(prefs.timer){timer=prefs.timer;$('timerBtn').querySelector('small').textContent=timer+'s timer';$('timerBtn').classList.add('on')}
photoStyle=prefs.style||'Natural';state.exposure=prefs.ev||0;applyLook();
mirrorOn=!!prefs.mirror;applyMirror();state.minimal=!!prefs.minimal;$('viewfinder').classList.toggle('minimal-view',state.minimal);
