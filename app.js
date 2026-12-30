const $=id=>document.getElementById(id);
const video=$('video'), overlay=$('overlay'), ctx=overlay.getContext('2d');
let stream=null,cameraStarting=null,facing='environment',zoom=1,grid='off',ratio='4:3',timer=0,torch=false,aiOn=false,model=null,detectLoop=null,photos=[],mode='PHOTO',recording=false,mediaRecorder=null,recordChunks=[];
const state={flash:false,grid:'off',ratio:'4:3',timer:0,ai:false,macro:false,portrait:false,exposure:0,zoom:1,night:false,minimal:false};
let toastT;function toast(s){const t=$('toast');t.textContent=s;t.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('show'),1900)}function drawer(title,html){$('drawerTitle').textContent=title;$('drawerContent').innerHTML=html;$('drawer').classList.add('open');$('backdrop').classList.add('open')}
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
   stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{...(deviceId?{deviceId:{exact:deviceId}}:{facingMode:{ideal:facing}}),width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30,max:30}}});
   video.srcObject=stream;await video.play();
   applyMirror();
   $('status').textContent='LIVE VIEW';$('hint').style.display='none';
   resizeCanvas();setZoom(zoom);
   stream.getVideoTracks().forEach(track=>track.addEventListener('ended',()=>{$('status').textContent='CAMERA PAUSED';$('hint').textContent='Camera paused — tap to resume';$('hint').style.display='block'}));
  }catch(e){
   $('status').textContent='CAMERA ACCESS NEEDED';
   $('hint').textContent='Allow camera access once in Safari. If already allowed, reopen this page.';
   $('hint').style.display='block';toast('Camera could not start — check Safari site permissions');
  }finally{cameraStarting=null}
 })();
 return cameraStarting;
}
const AR={'4:3':3/4,'16:9':9/16,'1:1':1};let dz=1,deviceId=null;
function geom(){const v=$('viewfinder'),W=v.clientWidth,H=v.clientHeight,vw=video.videoWidth||1,vh=video.videoHeight||1,a=AR[ratio],fw=Math.min(W,H*a),fh=fw/a;return {W,H,vw,vh,fw,fh,k:Math.max(W/vw,H/vh)*dz}}
function layoutFrame(){const g=geom();for(const id of ['frame','guideLayer'])Object.assign($(id).style,{left:(g.W-g.fw)/2+'px',top:(g.H-g.fh)/2+'px',width:g.fw+'px',height:g.fh+'px',right:'auto',bottom:'auto'})}
function resizeCanvas(){const v=$('viewfinder');overlay.width=Math.round(v.clientWidth*devicePixelRatio)||1;overlay.height=Math.round(v.clientHeight*devicePixelRatio)||1;ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);layoutFrame()}
video.addEventListener('resize',resizeCanvas);
window.addEventListener('resize',resizeCanvas);
async function restart(){stream?.getTracks().forEach(t=>t.stop());stream=null;await startCamera()}
async function switchCamera(){if(recording){toast('Stop recording first');return}facing=facing==='environment'?'user':'environment';deviceId=null;zoom=1;torch=false;$('flashBtn').classList.remove('on');$('flashBtn').querySelector('small').textContent='Flash off';await restart()}
$('flipBtn').onclick=switchCamera;$('flipBottom').onclick=switchCamera;
function applyGrid(g){grid=g;$('guideLayer').className='guide-layer'+(g==='thirds'?' grid3':g==='four'?' grid4':g==='square'?' square':g==='golden'?' golden':g==='leading'?' leading':'');$('gridBtn').classList.toggle('on',g!=='off');$('gridBtn').querySelector('small').textContent=g==='off'?'Grid off':g==='thirds'?'3×3 grid':g==='four'?'4×4 grid':g==='square'?'Centre':g==='leading'?'Leading lines':'Golden';}
function setRatio(r){ratio=r;$('ratioReadout').textContent=r;layoutFrame();toast('Aspect ratio '+r)}
async function setZoom(z){
 if(recording&&(z<1)!==!!deviceId){toast('Stop recording to change lens');return}
 if(z<1){if(!deviceId){const u=facing==='environment'&&(await navigator.mediaDevices?.enumerateDevices()||[]).find(d=>/ultra.?wide/i.test(d.label));if(!u){toast('0.5× is not available on this camera');return}deviceId=u.deviceId;zoom=z;dz=1;await restart()}}
 else if(deviceId){deviceId=null;zoom=z;await restart();return}
 zoom=z;const t=stream?.getVideoTracks()[0],c=t?.getCapabilities?.();dz=Math.max(1,z);
 if(!deviceId&&c?.zoom){const v=Math.max(c.zoom.min,Math.min(c.zoom.max,z));try{await t.applyConstraints({advanced:[{zoom:v}]});dz=Math.max(1,z/v)}catch{}}
 video.style.setProperty('--zoom',dz);$('zoomReadout').textContent=z.toFixed(1)+'×';updateZoomButtons();layoutFrame()
}
document.querySelectorAll('[data-zoom]').forEach(b=>b.onclick=()=>setZoom(+b.dataset.zoom));
let pinch=0,pz=1,sx=null,lastZ=0;
const dist=e=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
$('viewfinder').addEventListener('touchstart',e=>{if(e.touches.length===2){pinch=dist(e);pz=zoom;sx=null}else sx=e.touches[0].clientX},{passive:true});
$('viewfinder').addEventListener('touchmove',e=>{if(e.touches.length===2&&pinch){e.preventDefault();if(Date.now()-lastZ>80){lastZ=Date.now();setZoom(Math.round(Math.max(1,Math.min(3,pz*dist(e)/pinch))*10)/10)}}},{passive:false});
$('viewfinder').addEventListener('touchend',e=>{if(sx!==null&&!pinch&&!recording){const d=e.changedTouches[0].clientX-sx;if(Math.abs(d)>60){const l=['PHOTO','PORTRAIT','MACRO','NIGHT','VIDEO'];setMode(l[Math.max(0,Math.min(4,l.indexOf(mode)+(d<0?1:-1)))])}}if(!e.touches.length){pinch=0;sx=null}});
function updateZoomButtons(){document.querySelectorAll('[data-zoom]').forEach(b=>b.classList.toggle('selected',Number(b.dataset.zoom)===zoom))}
async function setTorch(){const track=stream?.getVideoTracks()[0],caps=track?.getCapabilities?.();if(!caps?.torch){toast('Torch control is not available on this camera');return}torch=!torch;try{await track.applyConstraints({advanced:[{torch}]});$('flashBtn').classList.toggle('on',torch);$('flashBtn').querySelector('small').textContent=torch?'Torch on':'Flash off'}catch{toast('Torch unavailable')}}
$('flashBtn').onclick=setTorch;
$('timerBtn').onclick=()=>drawer('Capture timer',`<div class="setting-row"><div><strong>Delay before capture</strong><small>Choose a hands-free timer</small></div><div class="chips">${[0,3,5,10].map(n=>`<button class="chip ${timer===n?'selected':''}" data-timer="${n}">${n===0?'Off':n+'s'}</button>`).join('')}</div></div>`);
$('gridBtn').onclick=()=>drawer('Composition guides',`<div class="feature-grid">${[['off','◻','No grid','Clean viewfinder'],['thirds','▦','Rule of thirds','Place subjects on the lines'],['four','▤','4 × 4 grid','More precise alignment'],['square','⊞','Centre cross','Keep the subject centred'],['golden','φ','Golden ratio','A classic composition guide']].map(x=>`<button class="feature ${grid===x[0]?'active':''}" data-grid="${x[0]}"><div class="feature-art">${x[1]}</div><div class="feature-copy"><strong>${x[2]}</strong><small>${x[3]}</small></div></button>`).join('')}</div>`);
$('ratioBtn').onclick=()=>drawer('Aspect ratio',`<div class="setting-row"><div><strong>Photo shape</strong><small>Preview guide and saved crop</small></div><div class="chips">${['4:3','16:9','1:1'].map(x=>`<button class="chip ${ratio===x?'selected':''}" data-ratio="${x}">${x}</button>`).join('')}</div></div>`);
$('toolsBtn').onclick=$('menuBtn').onclick=()=>showStudio();
function showStudio(){drawer('Camera studio',featureMarkup())}
function featureMarkup(){const items=[['ai','◎','AI director','Find common subjects and show a framing box','SMART'],['focus','⊙','Tap to focus','Tap the viewfinder to request focus','FOCUS'],['level','⌁','Horizon level','Keep your camera level for straighter photos','LEVEL'],['mirror','⇋','Mirror preview','Flip the live preview for selfie composition','SELFIE'],['burst','▤','Burst capture','Capture a short sequence of three stills','ACTION'],['exposure','☼','Exposure','Brighten or darken the picture','LIGHT'],['styles','◐','Photo styles','Choose a colour look for your preview','LOOK'],['symmetry','⌗','Symmetry guide','Centre your subject for balanced architecture','COMPOSE'],['leading','╱','Leading lines','Show diagonal framing guides','COMPOSE'],['minimal','◌','Clean viewfinder','Hide labels for a distraction-free preview','DISPLAY'],['gallery','▧','Photo review','Review photos captured in this session','REVIEW']];return `<div class="feature-grid">${items.map(x=>`<button class="feature ${featureActive(x[0])?'active':''}" data-feature="${x[0]}"><div class="feature-art">${x[1]}</div><div class="feature-copy"><span class="feature-tag">${x[4]}</span><strong>${x[2]}</strong><small>${x[3]}</small></div></button>`).join('')}</div>`}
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
$('drawerContent').addEventListener('input',e=>{if(e.target.id==='evSlider'){state.exposure=Number(e.target.value);$('evText').textContent=state.exposure.toFixed(1)+' EV';applyLook();}});$('drawerContent').addEventListener('click',e=>{if(e.target.id==='resetEv'){state.exposure=0;applyLook();openExposure()}});
$('viewfinder').addEventListener('click',e=>{if(e.target.closest('button'))return;const r=$('viewfinder').getBoundingClientRect();const x=e.clientX-r.left,y=e.clientY-r.top;const ring=$('focusRing');ring.style.left=x+'px';ring.style.top=y+'px';toast(track0()?.getCapabilities?.().focusMode?'Refocusing':'iPhone is focusing automatically');ring.classList.remove('show');void ring.offsetWidth;ring.classList.add('show');const track=stream?.getVideoTracks()[0];track?.applyConstraints?.({advanced:[{focusMode:'single-shot'}]}).catch(()=>{});});
function track0(){return stream?.getVideoTracks()[0]}
function showGallery(){drawer('Your captures',photos.length?`<div class="photo-grid">${photos.map((p,i)=>p.video?`<video src="${p.url}" controls playsinline></video>`:`<img src="${p.url}" alt="Photo ${i+1}" data-photo="${i}">`).join('')}</div><button class="wide-action" id="saveAll">Save to iPhone</button><small>This session only. Save before closing the app.</small>`:'<div class="empty">Your captures will appear here.</div>')}
async function share(list){const files=list.map((p,i)=>new File([p.blob],`lens-ai-${Date.now()}-${i}.${p.video?(p.blob.type.includes('mp4')?'mp4':'webm'):'jpg'}`,{type:p.blob.type}));if(navigator.canShare?.({files})){try{await navigator.share({files})}catch{}return}files.forEach(f=>{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click()})}
$('drawerContent').addEventListener('click',e=>{const im=e.target.closest('[data-photo]');if(im)share([photos[+im.dataset.photo]]);if(e.target.id==='saveAll')share(photos)});
const LOOKS={Natural:'',Vivid:'saturate(1.35) contrast(1.08)',Warm:'sepia(.22) saturate(1.18)',Cool:'hue-rotate(12deg) saturate(1.08)',Mono:'grayscale(1)'};
function applyLook(){video.style.filter=`brightness(${1+state.exposure*.12}) ${LOOKS[photoStyle]}`}
function bake(c,w,h){if(photoStyle==='Natural'&&!state.exposure)return;const im=c.getImageData(0,0,w,h),d=im.data,b=1+state.exposure*.12,sat=photoStyle==='Vivid'?1.35:photoStyle==='Mono'?0:1,con=photoStyle==='Vivid'?1.08:1,r=photoStyle==='Warm'?1.09:photoStyle==='Cool'?.92:1,bl=photoStyle==='Warm'?.86:photoStyle==='Cool'?1.1:1;for(let i=0;i<d.length;i+=4){const R=d[i]*b,G=d[i+1]*b,B=d[i+2]*b,y=.2126*R+.7152*G+.0722*B,f=v=>(y+(v-y)*sat-128)*con+128;d[i]=f(R)*r;d[i+1]=f(G);d[i+2]=f(B)*bl}c.putImageData(im,0,0)}
function capture(){if(!stream||!video.videoWidth){toast('Camera is still starting');return}const g=geom(),w=Math.round(g.fw/g.k),h=Math.round(g.fh/g.k),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');if(mirrored()){x.translate(w,0);x.scale(-1,1)}x.drawImage(video,(g.vw-w)/2,(g.vh-h)/2,w,h,0,0,w,h);bake(x,w,h);stamp(x,w,h);c.toBlob(blob=>{if(!blob)return toast('Photo could not be saved');const url=URL.createObjectURL(blob);photos.unshift({url,blob});$('lastPhoto').innerHTML=`<img src="${url}" alt="">`;toast('Photo captured')},'image/jpeg',.94);const f=document.createElement('div');f.className='capture-flash';document.body.appendChild(f);setTimeout(()=>f.remove(),220)}
$('shutter').onclick=async()=>{if(mode==='VIDEO'){toggleRecording();return}const b=$('shutter');if(b.disabled)return;b.disabled=true;if(timer){$('hint').style.display='block';for(let n=timer;n>0;n--){$('hint').textContent='Capturing in '+n;await new Promise(r=>setTimeout(r,1000))}$('hint').style.display='none'}capture();b.disabled=false};
$('lastPhoto').onclick=showGallery;
async function toggleRecording(){if(!stream)return;if(!recording){if(!window.MediaRecorder){toast('Video recording is not supported here');return}recordChunks=[];try{mediaRecorder=new MediaRecorder(stream);mediaRecorder.ondataavailable=e=>{if(e.data.size)recordChunks.push(e.data)};mediaRecorder.onstop=()=>{const blob=new Blob(recordChunks,{type:mediaRecorder.mimeType||'video/mp4'});const url=URL.createObjectURL(blob);photos.unshift({url,blob,video:true});$('lastPhoto').textContent='▶';toast('Video ready in Gallery')};mediaRecorder.start();recording=true;$('shutter').classList.add('recording');toast('Recording started')}catch{toast('Could not start video recording')}}else{mediaRecorder.stop();recording=false;$('shutter').classList.remove('recording')}}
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
 const g=geom();ctx.clearRect(0,0,g.W,g.H);$('hint').style.display='block';
 if(!p){$('aiState').textContent='AI ON · NO SUBJECT';$('hint').textContent=aiAdvice(null,light,[]);return}
 let [x,y,bw,bh]=p.bbox;x=g.W/2+(x-g.vw/2)*g.k;y=g.H/2+(y-g.vh/2)*g.k;bw*=g.k;bh*=g.k;if(mirrored())x=g.W-x-bw;
 const L=Math.max(15,Math.min(30,Math.min(bw,bh)*.22));ctx.save();ctx.lineWidth=2.4;ctx.strokeStyle='#ffe77b';ctx.shadowColor='#ffe77b';ctx.shadowBlur=13;
 for(const [px,py,dx,dy] of [[x,y,1,1],[x+bw,y,-1,1],[x,y+bh,1,-1],[x+bw,y+bh,-1,-1]]){ctx.beginPath();ctx.moveTo(px+dx*L,py);ctx.lineTo(px,py);ctx.lineTo(px,py+dy*L);ctx.stroke()}
 ctx.fillStyle='#fff2a8';ctx.font='700 11px -apple-system';ctx.fillText(`${p.class.toUpperCase()} ${Math.round(p.score*100)}%`,Math.max(8,x),Math.max(52,y-8));ctx.restore();
 const fx=(x+bw/2-(g.W-g.fw)/2)/g.fw,fy=(y+bh/2-(g.H-g.fh)/2)/g.fh,off=Math.min(...[[.5,.5],[1/3,1/3],[2/3,1/3],[1/3,2/3],[2/3,2/3]].map(a=>Math.hypot(fx-a[0],fy-a[1])));
 const score=Math.round(Math.max(0,100-off*120-(bw*bh/(g.fw*g.fh)<.1?15:0)-(light.average<62?20:0)-light.high*100));
 $('aiState').textContent=`AI ON · SCORE ${score}`;$('hint').textContent=aiAdvice(p,light,[x,y,bw,bh]);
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
function mirrored(){return (facing==='user')!==mirrorOn}
function applyMirror(){video.classList.toggle('mirror',mirrored())}
function toggleMirror(){mirrorOn=!mirrorOn;applyMirror();toast(mirrorOn?'Mirror preview enabled':'Mirror preview disabled')}
async function burstCapture(){if(!stream)return;toast('Burst capture starting');for(let i=0;i<3;i++){capture();await new Promise(r=>setTimeout(r,350))}}
function openStyles(){
 drawer('Photo styles',`<div class="feature-grid">${[['Natural','◉','True-to-life colour'],['Vivid','✦','Brighter colour and contrast'],['Warm','☀','Golden warm tone'],['Cool','❄','Cool blue atmosphere'],['Mono','◐','Black and white']].map(x=>`<button class="feature ${photoStyle===x[0]?'active':''}" data-style="${x[0]}"><div class="feature-art">${x[1]}</div><div class="feature-copy"><strong>${x[0]}</strong><small>${x[2]}</small></div></button>`).join('')}</div><small style="display:block;color:#b9d9e4;margin-top:12px">Styles affect the live preview and the saved still photo.</small>`);
}
$('drawerContent').addEventListener('click',e=>{const s=e.target.closest('[data-style]');if(s){photoStyle=s.dataset.style;const filters={Natural:'none',Vivid:'saturate(1.35) contrast(1.08)',Warm:'sepia(.22) saturate(1.18)',Cool:'hue-rotate(12deg) saturate(1.08)',Mono:'grayscale(1)'};applyLook();toast(photoStyle+' style selected');openStyles()}});

$('menuBtn').onclick=showStudio;
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
startCamera();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')startCamera()});
window.addEventListener('pageshow',()=>startCamera());