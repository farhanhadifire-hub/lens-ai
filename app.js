const $=id=>document.getElementById(id);
const video=$('video'), overlay=$('overlay'), ctx=overlay.getContext('2d');
let stream=null,cameraStarting=null,facing='environment',zoom=1,grid='off',ratio='4:3',timer=0,torch=false,aiOn=false,model=null,detectLoop=null,photos=[],mode='PHOTO',recording=false,mediaRecorder=null,recordChunks=[];
const state={flash:false,grid:'off',ratio:'4:3',timer:0,ai:false,macro:false,portrait:false,exposure:0,zoom:1,night:false,minimal:false};
function toast(s){const t=$('toast');t.textContent=s;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),1900)}
function drawer(title,html){$('drawerTitle').textContent=title;$('drawerContent').innerHTML=html;$('drawer').classList.add('open');$('backdrop').classList.add('open')}
function closeDrawer(){$('drawer').classList.remove('open');$('backdrop').classList.remove('open')}
$('closeDrawer').onclick=closeDrawer;$('backdrop').onclick=closeDrawer;
async function startCamera(){
 if(cameraStarting)return cameraStarting;
 cameraStarting=(async()=>{
  try{
   const live=stream?.getVideoTracks?.().some(t=>t.readyState==='live');
   if(live){
    if(video.srcObject!==stream)video.srcObject=stream;
    await video.play().catch(()=>{});
    $('status').textContent='LIVE VIEW';$('hint').style.display='none';resizeCanvas();return;
   }
   if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera API unavailable');
   if(stream)stream.getTracks().forEach(t=>t.stop());
   stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:facing},width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30,max:30}}});
   video.srcObject=stream;await video.play();
   video.classList.toggle('mirror',facing==='user'||mirrorOn);
   $('status').textContent='LIVE VIEW';$('hint').style.display='none';
   resizeCanvas();updateZoomButtons();
   stream.getVideoTracks().forEach(track=>track.addEventListener('ended',()=>{$('status').textContent='CAMERA PAUSED';$('hint').textContent='Camera paused — tap to resume';$('hint').style.display='block'}));
  }catch(e){
   $('status').textContent='CAMERA ACCESS NEEDED';
   $('hint').textContent='Allow camera access once in Safari. If already allowed, reopen this page.';
   $('hint').style.display='block';toast('Camera could not start — check Safari site permissions');
  }finally{cameraStarting=null}
 })();
 return cameraStarting;
}
function resizeCanvas(){const r=video.getBoundingClientRect();overlay.width=Math.max(1,Math.round(r.width*devicePixelRatio));overlay.height=Math.max(1,Math.round(r.height*devicePixelRatio));ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0)}
window.addEventListener('resize',resizeCanvas);
async function switchCamera(){facing=facing==='environment'?'user':'environment';if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;await startCamera()}
$('flipBtn').onclick=switchCamera;$('flipBottom').onclick=switchCamera;
function applyGrid(g){grid=g;$('guideLayer').className='guide-layer'+(g==='thirds'?' grid3':g==='four'?' grid4':g==='square'?' square':g==='golden'?' golden':g==='leading'?' leading':'');$('gridBtn').classList.toggle('on',g!=='off');$('gridBtn').querySelector('small').textContent=g==='off'?'Grid off':g==='thirds'?'3×3 grid':g==='four'?'4×4 grid':g==='square'?'Centre':g==='leading'?'Leading lines':'Golden';}
function setRatio(r){ratio=r;$('ratioReadout').textContent=r;$('ratioBtn').querySelector('small').textContent=r;toast('Aspect ratio '+r)}
function setZoom(z){zoom=z;const track=stream?.getVideoTracks()[0],caps=track?.getCapabilities?.();if(caps?.zoom){const v=Math.max(caps.zoom.min,Math.min(caps.zoom.max,z));track.applyConstraints({advanced:[{zoom:v}]}).catch(()=>{});}else{video.style.setProperty('--zoom',z);} $('zoomReadout').textContent=z.toFixed(1)+'×';state.zoom=z;updateZoomButtons()}
function updateZoomButtons(){document.querySelectorAll('[data-zoom]').forEach(b=>b.classList.toggle('selected',Number(b.dataset.zoom)===zoom))}
async function setTorch(){const track=stream?.getVideoTracks()[0],caps=track?.getCapabilities?.();if(!caps?.torch){toast('Torch control is not available on this camera');return}torch=!torch;try{await track.applyConstraints({advanced:[{torch}]});$('flashBtn').classList.toggle('on',torch);$('flashBtn').querySelector('small').textContent=torch?'Torch on':'Flash off'}catch{toast('Torch unavailable')}}
$('flashBtn').onclick=setTorch;
$('timerBtn').onclick=()=>drawer('Capture timer',`<div class="setting-row"><div><strong>Delay before capture</strong><small>Choose a hands-free timer</small></div><div class="chips">${[0,3,5,10].map(n=>`<button class="chip ${timer===n?'selected':''}" data-timer="${n}">${n===0?'Off':n+'s'}</button>`).join('')}</div></div>`);
$('gridBtn').onclick=()=>drawer('Composition guides',`<div class="feature-grid">${[['off','◻','No grid','Clean viewfinder'],['thirds','▦','Rule of thirds','Place subjects on the lines'],['four','▤','4 × 4 grid','More precise alignment'],['square','⊞','Centre cross','Keep the subject centred'],['golden','φ','Golden ratio','A classic composition guide']].map(x=>`<button class="feature ${grid===x[0]?'active':''}" data-grid="${x[0]}"><div class="feature-art">${x[1]}</div><div class="feature-copy"><strong>${x[2]}</strong><small>${x[3]}</small></div></button>`).join('')}</div>`);
$('ratioBtn').onclick=()=>drawer('Aspect ratio',`<div class="setting-row"><div><strong>Photo shape</strong><small>Preview guide and saved crop</small></div><div class="chips">${['4:3','16:9','1:1'].map(x=>`<button class="chip ${ratio===x?'selected':''}" data-ratio="${x}">${x}</button>`).join('')}</div></div>`);
$('toolsBtn').onclick=$('menuBtn').onclick=()=>showStudio();
function showStudio(){drawer('Camera studio',featureMarkup())}
function featureMarkup(){const items=[['ai','◎','AI director','Find common subjects and show a framing box','SMART'],['focus','⊙','Tap to focus','Tap the viewfinder to request focus','FOCUS'],['level','⌁','Horizon level','Keep your camera level for straighter photos','LEVEL'],['mirror','⇋','Mirror preview','Flip the live preview for selfie composition','SELFIE'],['burst','▤','Burst capture','Capture a short sequence of three stills','ACTION'],['styles','◐','Photo styles','Choose a colour look for your preview','LOOK'],['symmetry','⌗','Symmetry guide','Centre your subject for balanced architecture','COMPOSE'],['leading','╱','Leading lines','Show diagonal framing guides','COMPOSE'],['minimal','◌','Clean viewfinder','Hide labels for a distraction-free preview','DISPLAY'],['gallery','▧','Photo review','Review photos captured in this session','REVIEW']];return `<div class="feature-grid">${items.map(x=>`<button class="feature ${featureActive(x[0])?'active':''}" data-feature="${x[0]}"><div class="feature-art">${x[1]}</div><div class="feature-copy"><span class="feature-tag">${x[4]}</span><strong>${x[2]}</strong><small>${x[3]}</small></div></button>`).join('')}</div>`}
function featureActive(k){return ({ai:aiOn,macro:state.macro,portrait:state.portrait,grid:grid!=='off',timer:timer>0,exposure:state.exposure!==0,zoom:zoom!==1,ratio:ratio!=='4:3'})[k]||false}
function activateFeature(k){closeDrawer();if(k==='ai')toggleAI();if(k==='night'){state.night=!state.night;setMode(state.night?'NIGHT':'PHOTO');toast(state.night?'Night assist on':'Night assist off')}if(k==='symmetry'){applyGrid(grid==='square'?'off':'square');toast(grid==='square'?'Symmetry guide off':'Symmetry guide on')}if(k==='leading'){applyGrid(grid==='leading'?'off':'leading');toast(grid==='leading'?'Leading lines off':'Leading lines on')}if(k==='minimal'){state.minimal=!state.minimal;document.querySelector('.viewfinder').classList.toggle('minimal-view',state.minimal);toast(state.minimal?'Clean viewfinder on':'Camera labels visible')}if(k==='macro'){state.macro=!state.macro;setMode(state.macro?'MACRO':'PHOTO');toast(state.macro?'Macro assist on':'Macro assist off')}if(k==='portrait'){state.portrait=!state.portrait;setMode(state.portrait?'PORTRAIT':'PHOTO');toast(state.portrait?'Portrait guide on':'Portrait guide off')}if(k==='grid')$('gridBtn').click();if(k==='timer')$('timerBtn').click();if(k==='exposure')openExposure();if(k==='zoom')openZoom();if(k==='ratio')$('ratioBtn').click();if(k==='focus')toast('Tap anywhere on the live view to focus');if(k==='gallery')showGallery();if(k==='level')toggleLevel();if(k==='mirror')toggleMirror();if(k==='burst')burstCapture();if(k==='styles')openStyles()}
function openExposure(){drawer('Exposure compensation',`<div class="setting-row"><div><strong>Brightness</strong><small id="evText">0.0 EV</small></div><input class="slider" id="evSlider" type="range" min="-2" max="2" step=".1" value="${state.exposure}"></div><button class="wide-action" id="resetEv">Reset exposure</button>`)}
function openZoom(){drawer('Zoom controls',`<div class="chips" style="justify-content:center;padding:20px 0">${[.5,1,2,3].map(x=>`<button class="chip ${zoom===x?'selected':''}" data-z="${x}">${x}×</button>`).join('')}</div><small style="color:#9da9b9">Available zoom depends on your iPhone camera. Digital zoom may reduce detail.</small>`)}
function setMode(m){
 mode=m;document.querySelectorAll('.mode').forEach(b=>b.classList.toggle('active',b.dataset.mode===m));
 $('modePill').textContent=m==='NIGHT'?'NIGHT ASSIST':m;
 $('viewfinder').classList.toggle('night-assist',m==='NIGHT');
 if(m==='NIGHT'){$('hint').textContent='Low light: hold steady, brace your elbows and look for a light source.';$('hint').style.display='block'}
 else if(m==='MACRO'){$('hint').textContent='Move close slowly and tap your subject to focus.';$('hint').style.display='block'}
 else if(m==='PORTRAIT'){$('hint').textContent='Leave space above the subject and keep the background uncluttered.';$('hint').style.display='block'}
 else if(m!=='VIDEO'){$('hint').style.display='none'}
}
document.querySelectorAll('.mode').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>{document.querySelectorAll('.nav').forEach(x=>x.classList.toggle('active',x===b));if(b.dataset.page==='studio')showStudio();else if(b.dataset.page==='gallery')showGallery();else closeDrawer()});
$('drawerContent').addEventListener('click',e=>{const g=e.target.closest('[data-grid]');if(g){applyGrid(g.dataset.grid);showStudio();return}const t=e.target.closest('[data-timer]');if(t){timer=Number(t.dataset.timer);$('timerBtn').classList.toggle('on',timer>0);$('timerBtn').querySelector('small').textContent=timer?timer+'s timer':'Timer off';closeDrawer();toast(timer?`Timer set to ${timer} seconds`:'Timer off');return}const r=e.target.closest('[data-ratio]');if(r){setRatio(r.dataset.ratio);$('ratioBtn').classList.toggle('on',ratio!=='4:3');$('ratioBtn').querySelector('small').textContent=ratio;closeDrawer();return}const f=e.target.closest('[data-feature]');if(f){activateFeature(f.dataset.feature);return}const z=e.target.closest('[data-z]');if(z){setZoom(Number(z.dataset.z));openZoom();return}});
$('drawerContent').addEventListener('input',e=>{if(e.target.id==='evSlider'){state.exposure=Number(e.target.value);$('evText').textContent=state.exposure.toFixed(1)+' EV';video.style.filter=`brightness(${1+state.exposure*.12})`;}});$('drawerContent').addEventListener('click',e=>{if(e.target.id==='resetEv'){state.exposure=0;video.style.filter='';openExposure()}});
$('viewfinder').addEventListener('click',e=>{if(e.target.closest('button'))return;const r=$('viewfinder').getBoundingClientRect();const x=e.clientX-r.left,y=e.clientY-r.top;const ring=$('focusRing');ring.style.left=x+'px';ring.style.top=y+'px';toast('Focus point set');ring.classList.remove('show');void ring.offsetWidth;ring.classList.add('show');const track=stream?.getVideoTracks()[0];track?.applyConstraints?.({advanced:[{focusMode:'single-shot'}]}).catch(()=>{});});
function showGallery(){const imgs=photos.map((p,i)=>`<img src="${p.url}" alt="Captured photo ${i+1}" data-photo="${i}">`).join('');drawer('Your photos',photos.length?`<div class="photo-grid">${imgs}</div><button class="wide-action" id="saveAll">Save photos to device</button>`:'<div class="empty">Your captured photos will appear here.</div>')}
$('drawerContent').addEventListener('click',e=>{const im=e.target.closest('[data-photo]');if(im){const p=photos[Number(im.dataset.photo)];const a=document.createElement('a');a.href=p.url;a.download='lens-ai-'+Date.now()+'.jpg';a.click()}if(e.target.id==='saveAll')photos.forEach((p,i)=>{const a=document.createElement('a');a.href=p.url;a.download=`lens-ai-${i+1}.jpg`;a.click()})});
function capture(){if(!stream||!video.videoWidth){toast('Camera is still starting');return}const c=document.createElement('canvas');let w=video.videoWidth,h=video.videoHeight;if(ratio==='1:1'){const s=Math.min(w,h);w=s;h=s}else if(ratio==='16:9'){const target=16/9;if(w/h>target)w=h*target;else h=w/target}c.width=w;c.height=h;const x=(video.videoWidth-w)/2,y=(video.videoHeight-h)/2;const cx=c.getContext('2d');if(facing==='user'){cx.translate(w,0);cx.scale(-1,1)}cx.filter=video.style.filter||'none';cx.drawImage(video,x,y,w,h,0,0,w,h);if(aiOn&&lastPrediction){/* guides are intentionally not burned into the photo */}c.toBlob(blob=>{const url=URL.createObjectURL(blob);photos.unshift({url,blob});$('lastPhoto').textContent='✓';toast('Photo captured — tap the thumbnail to review')},'image/jpeg',.94);const f=document.createElement('div');f.className='capture-flash';document.body.appendChild(f);setTimeout(()=>f.remove(),220)}
$('shutter').onclick=async()=>{if(mode==='VIDEO'){toggleRecording();return}if(timer){$('hint').textContent='Get ready…';$('hint').style.display='block';for(let n=timer;n>0;n--){$('hint').textContent='Capturing in '+n;await new Promise(r=>setTimeout(r,1000))}$('hint').style.display='none'}capture()};
$('lastPhoto').onclick=showGallery;
async function toggleRecording(){if(!stream)return;if(!recording){if(!window.MediaRecorder){toast('Video recording is not supported here');return}recordChunks=[];try{mediaRecorder=new MediaRecorder(stream);mediaRecorder.ondataavailable=e=>{if(e.data.size)recordChunks.push(e.data)};mediaRecorder.onstop=()=>{const blob=new Blob(recordChunks,{type:mediaRecorder.mimeType||'video/webm'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='lens-ai-video.webm';a.click();toast('Video saved')};mediaRecorder.start();recording=true;$('shutter').classList.add('recording');toast('Recording started')}catch{toast('Could not start video recording')}}else{mediaRecorder.stop();recording=false;$('shutter').classList.remove('recording')}}
let lastPrediction=null;
async function toggleAI(){aiOn=!aiOn;$('aiState').textContent=aiOn?'AI DIRECTOR ON':'AI DIRECTOR OFF';$('aiState').style.color=aiOn?'#ffe27c':'#a9caff';if(aiOn){toast('Loading on-device object detector…');try{if(!model){if(!window.cocoSsd)throw Error('Model library unavailable');model=await cocoSsd.load({base:'lite_mobilenet_v2'})}$('status').textContent='OBJECT DETECTION READY';toast('AI director ready');detect()}catch(e){aiOn=false;$('aiState').textContent='AI DIRECTOR OFF';toast('AI model could not load — check internet');}}else{clearTimeout(detectLoop);ctx.clearRect(0,0,overlay.width,overlay.height);$('status').textContent='LIVE VIEW';$('hint').style.display='none';toast('AI director off')}}
async function detect(){
 if(!aiOn||!model)return;
 try{
  if(video.readyState>=2){
   const [preds,light]=await Promise.all([model.detect(video),analyseLight()]);
   lastPrediction=preds.filter(p=>p.score>.48).sort((a,b)=>b.score-a.score)[0]||null;
   drawPrediction(lastPrediction,light);
  }
 }catch{}
 if(aiOn)detectLoop=setTimeout(detect,1650);
}
const lightCanvas=document.createElement('canvas');lightCanvas.width=48;lightCanvas.height=36;
function analyseLight(){
 try{
  const c=lightCanvas.getContext('2d',{willReadFrequently:true});c.drawImage(video,0,0,48,36);
  const d=c.getImageData(0,0,48,36).data;let total=0,high=0,low=0;
  for(let i=0;i<d.length;i+=4){const y=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];total+=y;if(y>246)high++;if(y<18)low++;}
  const n=d.length/4;return {average:total/n,high:high/n,low:low/n};
 }catch{return {average:128,high:0,low:0}}
}
function aiAdvice(p,light,box){
 if(light.average<62)return mode==='NIGHT'?'Low light detected · brace your phone and keep still':'Scene is dim · try Night Assist and steady your phone';
 if(light.high>.13)return 'Bright highlights · lower exposure slightly';
 if(!p)return light.average>205?'Bright scene · protect highlights and find softer light':'Scanning scene · move slowly for a clearer subject';
 const [x,y,bw,bh]=box,area=(bw*bh)/(overlay.clientWidth*overlay.clientHeight),cx=(x+bw/2)/overlay.clientWidth,cy=(y+bh/2)/overlay.clientHeight;
 if(mode==='PORTRAIT')return area<.13?'Portrait idea · move closer and simplify the background':'Portrait framing · leave a little space around the subject';
 if(mode==='MACRO')return 'Macro assist · move closer slowly and keep the subject steady';
 if(area<.10)return 'Subject found · move a little closer';
 if(area>.58)return 'Subject fills the frame · step back slightly';
 if(cx>.66)return 'Subject on the right · leave breathing room in front';
 if(cx<.34)return 'Subject on the left · leave space in its direction';
 if(cy<.27)return 'Subject near the top · check headroom';
 if(cy>.76)return 'Subject low in frame · try raising the camera';
 return `Good subject lock · ${p.class} detected`;
}
function drawPrediction(p,light){
 const w=overlay.clientWidth,h=overlay.clientHeight;ctx.clearRect(0,0,w,h);
 if(!p){$('hint').style.display='block';$('hint').textContent=aiAdvice(null,light,[]);return}
 const sx=w/video.videoWidth,sy=h/video.videoHeight;let [x,y,bw,bh]=p.bbox.map((v,i)=>v*(i%2===0?sx:sy));if(facing==='user')x=w-x-bw;
 // Four luminous corner brackets are less intrusive than a heavy detection rectangle.
 const L=Math.max(15,Math.min(30,Math.min(bw,bh)*.22));ctx.save();ctx.lineWidth=2.4;ctx.strokeStyle='#ffe77b';ctx.shadowColor='#ffe77b';ctx.shadowBlur=13;ctx.lineCap='round';
 for(const [px,py,dx,dy] of [[x,y,1,1],[x+bw,y,-1,1],[x,y+bh,1,-1],[x+bw,y+bh,-1,-1]]){ctx.beginPath();ctx.moveTo(px+dx*L,py);ctx.lineTo(px,py);ctx.lineTo(px,py+dy*L);ctx.stroke()}
 ctx.restore();
 const label=`${p.class.toUpperCase()}  ${Math.round(p.score*100)}%`;ctx.font='700 10px -apple-system';const tw=ctx.measureText(label).width+18;const ly=Math.max(8,y-30);ctx.fillStyle='rgba(4,40,57,.82)';ctx.strokeStyle='rgba(255,242,168,.8)';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(x,ly,Math.min(tw,w-x-8),23,9);ctx.fill();ctx.stroke();ctx.fillStyle='#fff2a8';ctx.fillText(label,x+9,ly+15);
 $('hint').style.display='block';$('hint').textContent=aiAdvice(p,light,[x,y,bw,bh]);
}

let levelOn=false,mirrorOn=false,photoStyle='Natural',orientationHandler=null;
async function toggleLevel(){
 levelOn=!levelOn;
 let el=document.getElementById('levelOverlay');
 if(levelOn&&!el){el=document.createElement('div');el.id='levelOverlay';el.innerHTML='<div class="level-line"></div><div class="level-dot"></div><span class="level-label">LEVEL</span>';$('viewfinder').appendChild(el)}
 if(el)el.style.display=levelOn?'block':'none';
 if(levelOn){
  if(typeof DeviceOrientationEvent!=='undefined' && typeof DeviceOrientationEvent.requestPermission==='function'){
   try{const permission=await DeviceOrientationEvent.requestPermission();if(permission!=='granted'){levelOn=false;if(el)el.style.display='none';toast('Motion permission was not granted');return}}catch{levelOn=false;if(el)el.style.display='none';toast('Horizon level permission unavailable');return}
  }
  orientationHandler=e=>{const a=Number(e.gamma||0);const line=document.querySelector('.level-line');if(line)line.style.transform=`translate(-50%,-50%) rotate(${Math.max(-45,Math.min(45,a))}deg)`;const label=document.querySelector('.level-label');if(label)label.textContent=Math.abs(a)<2?'LEVEL':`${Math.abs(a).toFixed(0)}°`};
  window.addEventListener('deviceorientation',orientationHandler);
  toast('Horizon level enabled');
 }else{window.removeEventListener('deviceorientation',orientationHandler);toast('Horizon level off')}
}
function toggleMirror(){mirrorOn=!mirrorOn;video.classList.toggle('mirror',mirrorOn||(facing==='user'));toast(mirrorOn?'Mirror preview enabled':'Mirror preview disabled')}
async function burstCapture(){if(!stream)return;toast('Burst capture starting');for(let i=0;i<3;i++){capture();await new Promise(r=>setTimeout(r,350))}}
function openStyles(){
 drawer('Photo styles',`<div class="feature-grid">${[['Natural','◉','True-to-life colour'],['Vivid','✦','Brighter colour and contrast'],['Warm','☀','Golden warm tone'],['Cool','❄','Cool blue atmosphere'],['Mono','◐','Black and white']].map(x=>`<button class="feature ${photoStyle===x[0]?'active':''}" data-style="${x[0]}"><div class="feature-art">${x[1]}</div><div class="feature-copy"><strong>${x[0]}</strong><small>${x[2]}</small></div></button>`).join('')}</div><small style="display:block;color:#b9d9e4;margin-top:12px">Styles affect the live preview and the saved still photo.</small>`);
}
$('drawerContent').addEventListener('click',e=>{const s=e.target.closest('[data-style]');if(s){photoStyle=s.dataset.style;const filters={Natural:'none',Vivid:'saturate(1.35) contrast(1.08)',Warm:'sepia(.22) saturate(1.18)',Cool:'hue-rotate(12deg) saturate(1.08)',Mono:'grayscale(1)'};video.style.filter=filters[photoStyle];toast(photoStyle+' style selected');openStyles()}});

$('menuBtn').onclick=showStudio;
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
startCamera();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')startCamera()});
window.addEventListener('pageshow',()=>startCamera());