import * as THREE from "three";

const $ = (id) => document.getElementById(id);
const canvas = $("game-canvas");
const ui = {
  start: $("start-screen"), pause: $("pause-screen"), end: $("end-screen"),
  hud: $("hud"), mobile: $("mobile-ui"), crosshair: $("crosshair"),
  health: $("health-value"), healthFill: $("health-fill"), objective: $("objective"),
  character: $("character-name"), ability: $("ability-state"), interaction: $("interaction"),
  toast: $("toast"), damage: $("damage-flash")
};

const CHARACTERS = {
  hami:   {name:"حامی", health:100, speed:3.7, ability:"شتاب کوتاه", abilityTime:2.2, cooldown:11, color:0x4b9bd0},
  runner: {name:"دونده", health:85, speed:4.35, ability:"سرعت انفجاری", abilityTime:3.0, cooldown:13, color:0xd98a4d},
  tank:   {name:"جان‌سخت", health:135, speed:3.25, ability:"مقاومت", abilityTime:3.8, cooldown:16, color:0x62a77c},
  scout:  {name:"جست‌وجوگر", health:95, speed:3.65, ability:"حس خطر", abilityTime:4.0, cooldown:15, color:0x9876cb}
};

let selectedCharacter = "hami";
let scene, camera, renderer, clock;
let player, monster, keyObject, exitDoor, exitLight, ambientLight;
let walls = [], colliders = [], flickerLights = [], particles = [];
let gameState = "menu", health = 100, hasKey = false;
let abilityLeft = 0, abilityCooldown = 0, monsterSpeed = 1.55, scoutReveal = 0, scoutGlow;
let moveVector = new THREE.Vector2(), keys = {};
let yaw = 0, pitch = 0, lastToast = 0, interactionVisible = false;
let audioCtx = null, audioStarted = false, isMobile = matchMedia("(pointer: coarse)").matches;
let joystickPointer = null, lookPointer = null, joystickOrigin = {x:0,y:0}, joystickValue = {x:0,y:0};
let lastDamage = 0, elapsed = 0, monsterAlert = false;

const ROOM = {w:18, h:5, d:34};
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const rand = (a,b)=>a+Math.random()*(b-a);

function makeConcreteTexture(base="#45494a", seed=1) {
  const c=document.createElement("canvas"); c.width=256;c.height=256;
  const ctx=c.getContext("2d");ctx.fillStyle=base;ctx.fillRect(0,0,256,256);
  let s=seed;const random=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
  for(let i=0;i<2400;i++){const v=random();ctx.fillStyle=v>.5?`rgba(210,215,210,${random()*.09})`:`rgba(0,0,0,${random()*.16})`;ctx.fillRect(random()*256,random()*256,random()*3+1,random()*3+1)}
  for(let i=0;i<18;i++){ctx.strokeStyle=`rgba(0,0,0,${random()*.14})`;ctx.lineWidth=random()*2+1;ctx.beginPath();let x=random()*256,y=random()*256;ctx.moveTo(x,y);ctx.lineTo(x+rand(-30,30),y+rand(10,50));ctx.stroke()}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;return t;
}
function mat(color,rough=.9,extra={}){return new THREE.MeshStandardMaterial({color,roughness:rough,...extra})}
function box(w,h,d,material,x,y,z,group=scene){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;group.add(m);return m}
function addCollider(x,z,w,d){colliders.push({x,z,w,d})}

function initThree(){
  scene=new THREE.Scene();scene.background=new THREE.Color(0x080d12);scene.fog=new THREE.FogExp2(0x080d12,.038);
  camera=new THREE.PerspectiveCamera(75,innerWidth/innerHeight,.08,90);camera.rotation.order="YXZ";
  renderer=new THREE.WebGLRenderer({canvas,antialias:!isMobile,powerPreference:"high-performance"});
  renderer.setPixelRatio(Math.min(devicePixelRatio,isMobile?1.35:1.8));renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled=!isMobile;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
  clock=new THREE.Clock();
  buildBasement();buildPlayer();buildMonster();buildKey();buildExit();
  scoutGlow = new THREE.PointLight(0xff3b25, 0, 8, 2); monster.add(scoutGlow); scoutGlow.position.set(0, 2, 0);
  addEventListener("resize",onResize);
}
function buildBasement(){
  const floorTex=makeConcreteTexture("#34393a",2), wallTex=makeConcreteTexture("#45494b",7);
  floorTex.repeat.set(5,10);wallTex.repeat.set(4,2);
  const floorMat=new THREE.MeshStandardMaterial({map:floorTex,roughness:1});
  const wallMat=new THREE.MeshStandardMaterial({map:wallTex,roughness:1});
  box(ROOM.w,.35,ROOM.d,floorMat,0,-.18,0);box(ROOM.w,.35,ROOM.d,mat(0x202629),0,ROOM.h,0);
  // Four enclosing walls and a narrower exit alcove.
  box(ROOM.w,ROOM.h, .45,wallMat,0,ROOM.h/2,-ROOM.d/2);
  box(ROOM.w,ROOM.h, .45,wallMat,0,ROOM.h/2,ROOM.d/2);
  box(.45,ROOM.h,ROOM.d,wallMat,-ROOM.w/2,ROOM.h/2,0);
  box(.45,ROOM.h,ROOM.d,wallMat,ROOM.w/2,ROOM.h/2,0);
  addCollider(0,-ROOM.d/2,ROOM.w,.5);addCollider(0,ROOM.d/2,ROOM.w,.5);
  addCollider(-ROOM.w/2,0,.5,ROOM.d);addCollider(ROOM.w/2,0,.5,ROOM.d);
  // Side storage alcoves and a few solid obstructions.
  const crateMat=mat(0x39332b), metal=mat(0x29343a,.55,{metalness:.45});
  [[-5,-7,1.5,2],[5,-12,2,1.7],[-5,4,1.6,2],[4,9,2,1.8]].forEach(([x,z,w,d])=>{
    box(w,1.25,d,crateMat,x,.62,z);box(w*.85,.08,d*.85,mat(0x51483b),x,1.29,z);addCollider(x,z,w,d);
  });
  // Pipes running along ceiling and walls.
  for(let i=0;i<3;i++){
    const pipe=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,ROOM.d-2,10),metal);
    pipe.rotation.x=Math.PI/2;pipe.position.set(-5+i*5,4.35,0);scene.add(pipe);
  }
  for(let z=-13;z<=13;z+=6){
    const lamp= new THREE.PointLight(0xb6d9ef,17,10,2);lamp.position.set(0,4.45,z);scene.add(lamp);flickerLights.push({light:lamp,base:17,phase:Math.random()*8});
    const housing=box(1.15,.12,.34,mat(0x202a31,.45,{metalness:.6}),0,4.65,z);
    const glow= new THREE.Mesh(new THREE.BoxGeometry(.9,.025,.2),new THREE.MeshBasicMaterial({color:0xb8dcf4}));glow.position.set(0,4.57,z);scene.add(glow);
  }
  ambientLight=new THREE.HemisphereLight(0x8496a4,0x171719,.42);scene.add(ambientLight);
  const emergency=new THREE.PointLight(0xc34a32,8,9,2);emergency.position.set(-7,2.6,12);scene.add(emergency);
  const red=box(.12,.12,.12,new THREE.MeshBasicMaterial({color:0xff4936}),-7,2.8,12);
  // Wall stains, panels, and warning signs.
  for(let i=0;i<12;i++){
    const side=i%2? -8.72:8.72,z=-14+i*2.5;
    const panel=box(.035,1.1,.65,mat(i%3?0x343c40:0x493c36),side,2.1,z);
    const label=box(.04,.035,.32,mat(0x8a4d3c),side+(side<0?.03:-.03),2.35,z);
  }
  // Drain grates.
  for(let z=-12;z<16;z+=8){
    const grate=box(1.4,.025,.8,mat(0x171d20,.55,{metalness:.7}),2.6,.015,z);
    for(let j=0;j<5;j++)box(.025,.03,.7,mat(0x56616a,.5,{metalness:.7}),2.05+j*.27,.04,z);
  }
  // Loose debris.
  for(let i=0;i<65;i++){
    const x=rand(-8,8),z=rand(-15,15),r=rand(.025,.09);
    const peb=new THREE.Mesh(new THREE.DodecahedronGeometry(r,0),mat(Math.random()>.5?0x5a5a54:0x272d30));peb.position.set(x,r,z);scene.add(peb);
  }
}
function buildPlayer(){player=new THREE.Group();player.position.set(0,0,13);scene.add(player);camera.position.set(0,1.62,0);player.add(camera)}
function buildMonster(){
  monster=new THREE.Group();scene.add(monster);monster.position.set(0,0,-12);
  const dark=mat(0x111619,.92), skin=mat(0x394447,.8), eye=new THREE.MeshBasicMaterial({color:0xff3d26});
  const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.48,.95,5,8),dark);torso.position.y=1.2;monster.add(torso);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.38,12,10),skin);head.position.set(0,2.05,0);monster.add(head);
  const hood=new THREE.Mesh(new THREE.ConeGeometry(.48,.65,8),dark);hood.position.set(0,2.45,0);monster.add(hood);
  for(const x of [-.15,.15]){const e=new THREE.Mesh(new THREE.SphereGeometry(.055,8,8),eye);e.position.set(x,2.08,-.32);monster.add(e)}
  for(const x of [-.27,.27]){const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.13,.8,4,6),dark);arm.position.set(x,1.15,-.02);arm.rotation.z=x<0?-.22:.22;monster.add(arm)}
  const legMat=dark;for(const x of [-.18,.18]){const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.15,.65,4,6),legMat);leg.position.set(x,.35,0);monster.add(leg)}
  monster.userData={attackRange:1.35};
}
function buildKey(){
  keyObject=new THREE.Group();scene.add(keyObject);keyObject.position.set(-5,.72,-4);
  const gold=mat(0xe3b84e,.28,{metalness:.82});
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.22,.055,8,18),gold);keyObject.add(ring);
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.55,8),gold);shaft.rotation.z=Math.PI/2;shaft.position.x=.32;keyObject.add(shaft);
  const tooth=box(.1,.13,.07,gold,.52,-.08,0,keyObject);
  const glow=new THREE.PointLight(0xffc85a,3,4);glow.position.set(0,.35,0);keyObject.add(glow);
}
function buildExit(){
  exitDoor=new THREE.Group();scene.add(exitDoor);exitDoor.position.set(0,0,-16.55);
  const frame=mat(0x252f34,.6,{metalness:.5}),doorMat=mat(0x3b4c52,.65,{metalness:.3});
  box(3.1,3.6,.35,frame,0,1.8,0,exitDoor);box(2.55,3.15,.16,doorMat,0,1.58,.23,exitDoor);
  for(let x=-.85;x<=.86;x+=.42)box(.035,2.8,.025,mat(0x53636a,.55,{metalness:.6}),x,1.58,.33,exitDoor);
  const sign=box(1.1,.28,.05,mat(0x8c3328),0,3.1,.34,exitDoor);
  exitLight=new THREE.PointLight(0xc34e38,4,7);exitLight.position.set(0,3.5,-15.8);scene.add(exitLight);
}
function resetWorld(){
  health=CHARACTERS[selectedCharacter].health;hasKey=false;abilityLeft=0;abilityCooldown=0;monsterAlert=false;monsterSpeed=1.55;scoutReveal=0;
  player.position.set(0,0,13);yaw=0;pitch=0;camera.rotation.set(0,0,0);
  monster.position.set(rand(-3,3),0,-12);keyObject.visible=true;
  updateHUD();ui.objective.textContent="کلید زیرزمین را پیدا کن";
}
function startGame(){
  initAudio();resetWorld();gameState="playing";
  ui.start.classList.add("hidden");ui.pause.classList.add("hidden");ui.end.classList.add("hidden");
  ui.hud.classList.remove("hidden");ui.crosshair.classList.remove("hidden");
  if(isMobile){ui.mobile.classList.remove("hidden");}else{requestPointerLock()}
  showToast("صدای قدم‌ها را جدی بگیر.");
  clock.start();
}
function requestPointerLock(){if(!isMobile&&canvas.requestPointerLock)canvas.requestPointerLock()}
function pauseGame(){if(gameState!=="playing")return;gameState="paused";ui.pause.classList.remove("hidden");document.exitPointerLock?.()}
function resumeGame(){if(gameState!=="paused")return;gameState="playing";ui.pause.classList.add("hidden");if(!isMobile)requestPointerLock();clock.start()}
function endGame(won){
  gameState="ended";document.exitPointerLock?.();ui.mobile.classList.add("hidden");ui.hud.classList.add("hidden");ui.crosshair.classList.add("hidden");ui.interaction.classList.add("hidden");
  $("end-eyebrow").textContent=won?"فرار موفق":"پایان بازی";
  $("end-title").textContent=won?"از زیرزمین خارج شدی":"پیدایت کرد";
  $("end-message").textContent=won?"کلید را پیدا کردی و از آن موجود جان سالم به در بردی. فعلاً!":"این بار موجود سریع‌تر بود. زیرزمین هنوز همان‌جاست.";
  ui.end.classList.remove("hidden");
}
function updateHUD(){
  $("health-value").textContent=Math.max(0,Math.ceil(health));
  ui.healthFill.style.width=`${clamp(health/CHARACTERS[selectedCharacter].health*100,0,100)}%`;
  $("character-name").textContent=CHARACTERS[selectedCharacter].name;
  $("ability-state").textContent=abilityCooldown>0?`${abilityCooldown.toFixed(1)} ثانیه`:"آماده";
  ui.objective.textContent=hasKey?"به در خروج برس":"کلید زیرزمین را پیدا کن";
}
function showToast(text){ui.toast.textContent=text;ui.toast.classList.remove("hidden");lastToast=performance.now();setTimeout(()=>ui.toast.classList.add("hidden"),2300)}
function initAudio(){
  if(audioStarted)return;audioStarted=true;
  try{audioCtx=new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==="suspended")audioCtx.resume();startAmbient()}catch(e){console.warn("Audio unavailable",e)}
}
function tone(freq,duration,type="sine",volume=.035){
  if(!audioCtx)return;const osc=audioCtx.createOscillator(),gain=audioCtx.createGain();osc.type=type;osc.frequency.setValueAtTime(freq,audioCtx.currentTime);gain.gain.setValueAtTime(volume,audioCtx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration);osc.connect(gain);gain.connect(audioCtx.destination);osc.start();osc.stop(audioCtx.currentTime+duration);
}
function startAmbient(){
  if(!audioCtx)return;
  const osc=audioCtx.createOscillator(),gain=audioCtx.createGain();osc.type="triangle";osc.frequency.value=48;gain.gain.value=.012;osc.connect(gain);gain.connect(audioCtx.destination);osc.start();
  const lfo=audioCtx.createOscillator(),lg=audioCtx.createGain();lfo.frequency.value=.13;lg.gain.value=8;lfo.connect(lg);lg.connect(osc.frequency);lfo.start();
}
function useAbility(){
  if(gameState!=="playing"||abilityCooldown>0)return;
  const c=CHARACTERS[selectedCharacter];abilityLeft=c.abilityTime;abilityCooldown=c.cooldown;
  if(selectedCharacter==="scout"){scoutReveal=4;showToast("حس خطر: رد موجود برای چند لحظه نمایان شد.");tone(680,.2,"sine")}
  else if(selectedCharacter==="tank"){showToast("مقاومت فعال شد.");tone(130,.3,"triangle")}
  else{showToast(`${c.ability} فعال شد.`);tone(420,.18,"sawtooth")}
  updateHUD();
}
function damagePlayer(amount){
  const now=performance.now();if(now-lastDamage<850)return;lastDamage=now;
  const reduced=selectedCharacter==="tank"&&abilityLeft>0?amount*.25:amount;
  health-=reduced;ui.damage.style.background="rgba(190,20,20,.32)";setTimeout(()=>ui.damage.style.background="rgba(190,20,20,0)",130);
  tone(75,.25,"sawtooth",.08);updateHUD();if(health<=0)endGame(false);
}
function movePlayer(dt){
  let x=0,z=0;if(keys.KeyW||keys.ArrowUp)z-=1;if(keys.KeyS||keys.ArrowDown)z+=1;if(keys.KeyA||keys.ArrowLeft)x-=1;if(keys.KeyD||keys.ArrowRight)x+=1;
  x+=joystickValue.x;z+=joystickValue.y;
  const len=Math.hypot(x,z);if(len>1){x/=len;z/=len}
  const forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
  const right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
  const direction=forward.multiplyScalar(-z).add(right.multiplyScalar(x));
  const c=CHARACTERS[selectedCharacter];let speed=c.speed;
  if(keys.ShiftLeft||keys.ShiftRight)speed*=1.35;
  if(abilityLeft>0&&selectedCharacter!=="tank")speed*=selectedCharacter==="runner"?1.85:1.55;
  const old=player.position.clone();player.position.addScaledVector(direction,speed*dt);
  player.position.x=clamp(player.position.x,-8.35,8.35);player.position.z=clamp(player.position.z,-16.0,16.0);
  for(const b of colliders){if(Math.abs(player.position.x-b.x)<b.w/2+.35&&Math.abs(player.position.z-b.z)<b.d/2+.35)player.position.copy(old)}
  camera.rotation.set(pitch,yaw,0,"YXZ");
}
function updateMonster(dt){
  const dx=player.position.x-monster.position.x,dz=player.position.z-monster.position.z,dist=Math.hypot(dx,dz);
  const sees=dist<12&&Math.abs(player.position.z-monster.position.z)<16;
  if(sees)monsterAlert=true;
  if(monsterAlert||dist<8){
    const speed=monsterSpeed+(dist<5?.3:0);
    monster.position.x+=dx/(dist||1)*speed*dt;monster.position.z+=dz/(dist||1)*speed*dt;
    monster.rotation.y=Math.atan2(dx,dz);
    monster.position.y=Math.abs(Math.sin(elapsed*7))*.055;
    if(dist<monster.userData.attackRange)damagePlayer(12);
  }else{
    monster.position.x=Math.sin(elapsed*.42)*2.8;
    monster.position.z=-12+Math.cos(elapsed*.3)*1.5;
    monster.rotation.y=Math.sin(elapsed*.42)*.7;
  }
  if(selectedCharacter==="scout"&&abilityLeft>0){monster.children.forEach(o=>{if(o.material&&o.material.emissive)o.material.emissive.setHex(0x4b1111)})}
}
function checkInteractions(){
  const keyDist=player.position.distanceTo(keyObject.position);
  const exitDist=Math.hypot(player.position.x,player.position.z+16);
  const nearKey=keyObject.visible&&keyDist<1.7;
  const nearExit=exitDist<2.5;
  interactionVisible=nearKey||nearExit;
  if(interactionVisible){ui.interaction.textContent=nearKey?"E · برداشتن کلید":hasKey?"E · باز کردن در":"در قفل است";ui.interaction.classList.remove("hidden")}
  else ui.interaction.classList.add("hidden");
}
function interact(){
  if(gameState!=="playing")return;
  if(keyObject.visible&&player.position.distanceTo(keyObject.position)<1.7){
    keyObject.visible=false;hasKey=true;monsterAlert=true;monsterSpeed=1.85;
    showToast("کلید را برداشتی. حالا در خروج را پیدا کن.");tone(740,.12);setTimeout(()=>tone(980,.2),110);updateHUD();return;
  }
  if(Math.hypot(player.position.x,player.position.z+16)<2.5){
    if(hasKey){tone(520,.15);setTimeout(()=>tone(780,.3),120);endGame(true)}
    else showToast("در قفل است. هنوز کلید را نداری.");
  }
}
function updateWorld(dt){
  elapsed+=dt;abilityLeft=Math.max(0,abilityLeft-dt);abilityCooldown=Math.max(0,abilityCooldown-dt);scoutReveal=Math.max(0,scoutReveal-dt);
  movePlayer(dt);updateMonster(dt);checkInteractions();
  keyObject.rotation.y+=dt*1.2;keyObject.position.y=.72+Math.sin(elapsed*2.5)*.12;
  flickerLights.forEach(({light,base,phase},i)=>{const flicker=(Math.sin(elapsed*2.3+phase)>.985?rand(.12,.4):rand(.91,1.04));light.intensity=base*flicker});
  exitLight.intensity=hasKey?7:2.5;
  if(scoutGlow)scoutGlow.intensity=scoutReveal>0?22:0;
  updateHUD();
}
function animate(){
  requestAnimationFrame(animate);if(!renderer)return;
  const dt=Math.min(clock.getDelta(),.04);
  if(gameState==="playing")updateWorld(dt);
  if(gameState==="playing"||gameState==="paused"||gameState==="menu"){
    renderer.render(scene,camera);
  }
}
function onResize(){if(!camera||!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,isMobile?1.35:1.8))}
function setupInput(){
  addEventListener("keydown",e=>{keys[e.code]=true;if(e.code==="Escape"){if(gameState==="playing")pauseGame();else if(gameState==="paused")resumeGame()}if(e.code==="KeyE")interact();if(e.code==="Space"){e.preventDefault();useAbility()}});
  addEventListener("keyup",e=>keys[e.code]=false);
  document.addEventListener("mousemove",e=>{if(gameState==="playing"&&document.pointerLockElement===canvas){yaw-=e.movementX*.0022;pitch=clamp(pitch-e.movementY*.0022,-1.35,1.35)}});
  canvas.addEventListener("click",()=>{if(gameState==="playing"&&!isMobile&&document.pointerLockElement!==canvas)requestPointerLock()});
  $("start-button").addEventListener("click",startGame);
  $("resume-button").addEventListener("click",resumeGame);
  $("restart-button").addEventListener("click",()=>{ui.pause.classList.add("hidden");startGame()});
  $("play-again-button").addEventListener("click",()=>{ui.end.classList.add("hidden");ui.start.classList.remove("hidden");gameState="menu"});
  $("mobile-ability").addEventListener("pointerdown",e=>{e.preventDefault();useAbility()});
  $("mobile-interact").addEventListener("pointerdown",e=>{e.preventDefault();interact()});
  $("mobile-pause").addEventListener("pointerdown",e=>{e.preventDefault();pauseGame()});
  $("character-list").querySelectorAll("[data-character]").forEach(btn=>btn.addEventListener("click",()=>{
    selectedCharacter=btn.dataset.character;
    $("character-list").querySelectorAll(".character-option").forEach(b=>b.classList.toggle("selected",b===btn));
  }));
  setupTouch();
}
function setupTouch(){
  const zone=$("move-zone"),base=$("joystick-base"),knob=$("joystick-knob"),look=$("look-zone");
  zone.addEventListener("pointerdown",e=>{if(gameState!=="playing")return;joystickPointer=e.pointerId;zone.setPointerCapture(e.pointerId);const r=base.getBoundingClientRect();joystickOrigin={x:r.left+r.width/2,y:r.top+r.height/2};updateStick(e)});
  zone.addEventListener("pointermove",e=>{if(e.pointerId===joystickPointer)updateStick(e)});
  const release=e=>{if(e.pointerId===joystickPointer){joystickPointer=null;joystickValue={x:0,y:0};knob.style.transform="translate(0,0)"}};
  zone.addEventListener("pointerup",release);zone.addEventListener("pointercancel",release);
  function updateStick(e){const dx=e.clientX-joystickOrigin.x,dy=e.clientY-joystickOrigin.y,len=Math.hypot(dx,dy),max=42,k=len>max?max/len:1;joystickValue={x:dx*k/max,y:dy*k/max};knob.style.transform=`translate(${dx*k}px,${dy*k}px)`}
  look.addEventListener("pointerdown",e=>{if(gameState!=="playing"||e.target.closest("button"))return;lookPointer=e.pointerId;look.setPointerCapture(e.pointerId);look.dataset.x=e.clientX;look.dataset.y=e.clientY});
  look.addEventListener("pointermove",e=>{if(e.pointerId!==lookPointer)return;const dx=e.clientX-Number(look.dataset.x),dy=e.clientY-Number(look.dataset.y);look.dataset.x=e.clientX;look.dataset.y=e.clientY;yaw-=dx*.006;pitch=clamp(pitch-dy*.005,-1.25,1.25)});
  const stop=e=>{if(e.pointerId===lookPointer)lookPointer=null};look.addEventListener("pointerup",stop);look.addEventListener("pointercancel",stop);
}
function boot(){
  initThree();setupInput();animate();
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&gameState==="playing")pauseGame()});
}
boot();
