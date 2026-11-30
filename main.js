import * as THREE from 'three';
import './style.css';

// CATCH THAT BOY! — browser-first 3D prototype.
// All gameplay and records run locally; no account or backend is required.

const $ = (id) => document.getElementById(id);
const canvas = $('game-canvas');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc9bda8);
scene.fog = new THREE.Fog(0xc9bda8, 27, 78);

const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, .1, 140);
camera.position.set(0, 7.8, 13.8);
const renderer = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

scene.add(new THREE.HemisphereLight(0xfff1d7, 0x68735e, 2.05));
const sun = new THREE.DirectionalLight(0xffe2b4, 2.2);
sun.position.set(-5, 12, 7); sun.castShadow = true;
sun.shadow.mapSize.set(1024,1024); sun.shadow.camera.left=-18; sun.shadow.camera.right=18;
sun.shadow.camera.top=24; sun.shadow.camera.bottom=-24; scene.add(sun);

const mat = (color, roughness=.82, metalness=0) => new THREE.MeshStandardMaterial({color,roughness,metalness});
const M = {
  cream:mat(0xe8ddc9), wall:mat(0xd9cbb4), trim:mat(0x9e8262), floor:mat(0x9b7653),
  wood:mat(0x76533a), darkWood:mat(0x493729), green:mat(0x55735b), teal:mat(0x467c79),
  blue:mat(0x527a9b), mustard:mat(0xc59a45), red:mat(0x9f5140), white:mat(0xf0e9dc),
  black:mat(0x292a27), skin:mat(0x9b603e), skin2:mat(0x75452f), hair:mat(0x211c19),
  pants:mat(0x344a55), shoe:mat(0x302b28), metal:mat(0x888b83,.4,.45),
  cushion:mat(0x9b6551), leaf:mat(0x476a45)
};
const boxGeo = new THREE.BoxGeometry(1,1,1);
const sphereGeo = new THREE.SphereGeometry(1,16,12);
const cylGeo = new THREE.CylinderGeometry(1,1,1,16);
function mesh(geo, material, parent, x=0,y=0,z=0,sx=1,sy=1,sz=1) {
  const o = new THREE.Mesh(geo,material); o.position.set(x,y,z); o.scale.set(sx,sy,sz);
  o.castShadow=true; o.receiveShadow=true; parent.add(o); return o;
}
function box(parent,material,x,y,z,sx,sy,sz){return mesh(boxGeo,material,parent,x,y,z,sx,sy,sz)}
function cyl(parent,material,x,y,z,r1,r2,h){return mesh(new THREE.CylinderGeometry(r1,r2,h,14),material,parent,x,y,z)}
function group(parent,x=0,y=0,z=0){const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);return g}

const world = new THREE.Group(); scene.add(world);
const roomSegments=[];
const obstacleMeshes=[];
const projectiles=[];
const particles=[];
let mode='escape', running=false, paused=false, ended=false;
let score=0, distance=0, elapsed=0, combo=1, comboTimer=0, proximity=22;
let lane=0, playerY=0, verticalVelocity=0, sliding=0, invulnerable=0;
let attackCooldown=0, spawnClock=0, roomIndex=0, toastTimer=0;
let lastTime=0, audioCtx=null, masterGain=null, musicTimer=0, musicStep=0, stepTimer=0;
const laneX=[-2.25,0,2.25];
const rooms=['LIVING ROOM','KITCHEN','BEDROOM','HALLWAY'];
const keys={};
let player, chaser, playerRig, chaserRig, playerLimbs=[], chaserLimbs=[];
let selectedMode='escape';

function makeCharacter(parent, isOlder=false){
  const root=group(parent);
  const rig=group(root,0,0,0);
  const skin=isOlder?M.skin2:M.skin;
  const shirt=mat(isOlder?0x315d70:0xd4a24c);
  const shorts=mat(isOlder?0x293a48:0x405d49);
  // legs and shoes
  const limbs=[];
  for(let side of [-1,1]){
    const leg=group(rig,side*.19,.67,0);
    mesh(cylGeo,shorts,leg,0,-.18,0,.105,.12,.38);
    mesh(sphereGeo,M.shoe,leg,0,-.43,-.07,.14,.09,.22);
    const arm=group(rig,side*(isOlder?.39:.34),1.36,0);
    mesh(cylGeo,shirt,arm,0,-.19,0,.105,.09,.38);
    mesh(sphereGeo,skin,arm,0,-.39,-.01,.105,.105,.105);
    limbs.push({leg,arm,side});
  }
  mesh(cylGeo,shorts,rig,0,.88,0,.25,.20,.36);
  mesh(new THREE.CapsuleGeometry(.28,.48,4,8),shirt,rig,0,1.28,0);
  mesh(cylGeo,skin,rig,0,1.68,0,.105,.11,.18);
  const head=group(rig,0,1.99,-.01);
  mesh(sphereGeo,skin,head,0,0,0,.245,.29,.235);
  mesh(sphereGeo,M.hair,head,0,.19,.015,.25,.14,.24);
  // ears
  for(const s of [-1,1]) mesh(sphereGeo,skin,head,s*.245,-.005,0,.055,.075,.06);
  // face points forward (-z)
  for(const s of [-1,1]){
    mesh(sphereGeo,M.white,head,s*.085,.035,-.207,.047,.052,.025);
    mesh(sphereGeo,M.black,head,s*.085,.035,-.229,.021,.027,.012);
  }
  mesh(sphereGeo,skin2,head,0,-.035,-.235,.045,.035,.035);
  // shirt detail
  mesh(boxGeo,mat(0xf2dfb4),rig,0,1.34,-.19,.08,.18,.018);
  root.userData={rig,limbs,isOlder};
  return root;
}

function buildSofa(parent,x,z){
  const g=group(parent,x,0,z);
  box(g,M.green,0,.62,0,2.5,.65,.85);
  box(g,M.green,0,1.13,.32,2.5,.65,.23);
  for(const s of [-1,1]) box(g,M.wood,s*1.12,.35,0,.18,.55,.75);
  box(g,M.cushion,-.55,.98,-.02,.75,.12,.56);
  box(g,M.mustard,.45,.98,-.02,.75,.12,.56);
  return g;
}
function buildChair(parent,x,z,colour=M.wood){
  const g=group(parent,x,0,z);
  box(g,colour,0,.62,0,.85,.16,.8);
  box(g,colour,0,1.12,.31,.85, .9,.14);
  for(const [a,b] of [[-.32,-.29],[.32,-.29],[-.32,.29],[.32,.29]]) cyl(g,colour,a,.3,b,.065,.075,.6);
  return g;
}
function buildTable(parent,x,z){
  const g=group(parent,x,0,z);
  box(g,M.darkWood,0,.85,0,1.8,.16,1.15);
  for(const [a,b] of [[-.72,-.42],[.72,-.42],[-.72,.42],[.72,.42]]) box(g,M.wood,a,.42,b,.13,.85,.13);
  return g;
}
function buildPlant(parent,x,z){
  const g=group(parent,x,0,z);
  cyl(g,M.red,0,.3,0,.25,.32,.55);
  for(let i=0;i<5;i++){const leaf=mesh(sphereGeo,M.leaf,g,Math.sin(i*1.25)*.2,.8+Math.cos(i)*.12,Math.cos(i*1.25)*.16,.09,.42,.09);leaf.rotation.z=(i-2)*.25;}
}
function buildFridge(parent,x,z){
  const g=group(parent,x,0,z);
  box(g,M.white,0,1.15,0,.95,2.3,.82);
  box(g,M.metal,.34,1.3,-.42,.045,.75,.035);
  box(g,M.metal,.34,.55,-.42,.045,.25,.035);
  box(g,M.trim,0,2.31,0,1,.05,.86);
}
function buildMortar(parent,x,z){
  const g=group(parent,x,0,z);
  mesh(new THREE.CylinderGeometry(.35,.25,.55,18,1,true),M.wood,g,0,.28,0);
  cyl(g,M.darkWood,0,.58,0,.29,.29,.08);
  const pestle=cyl(g,M.wood,.18,.8,.05,.075,.09,.55);pestle.rotation.z=.3;
}
function buildBed(parent,x,z){
  const g=group(parent,x,0,z);
  box(g,M.wood,0,.42,0,2.5,.45,3.2);
  box(g,M.white,0,.73,-.05,2.4,.25,3.05);
  box(g,M.blue,-.65,.91,-1.15,.8,.2,.65);box(g,M.mustard,.55,.91,-1.15,.8,.2,.65);
  box(g,M.wood,0,1.02,-1.65,2.6,.9,.15);
  for(const s of [-1,1])box(g,M.wood,s*1.1,.18,0,.12,.36,.12);
}
function wallArt(parent,x,y,z){
  box(parent,M.wood,x,y,z,.95,.72,.09);
  box(parent,M.mustard,x,y,z-.055,.79,.56,.025);
  // simple abstract picture
  mesh(sphereGeo,M.green,parent,x-.13,y+.02,z-.08,.18,.2,.025);
  mesh(sphereGeo,M.red,parent,x+.16,y-.08,z-.08,.13,.12,.025);
}
function ceilingFan(parent,z){
  const g=group(parent,0,3.75,z);
  cyl(g,M.metal,0,-.28,0,.045,.045,.55);
  mesh(sphereGeo,M.metal,g,0,-.58,0,.14,.1,.14);
  for(let i=0;i<3;i++){const b=box(g,M.darkWood,0,-.57,0,.12,.035,1.05);b.position.set(Math.sin(i*2.094)*.48,-.57,Math.cos(i*2.094)*.48);b.rotation.y=i*2.094;}
  // warm ceiling light
  const light=new THREE.PointLight(0xffdca2,1.5,9);light.position.set(0,3.5,z);parent.add(light);
  mesh(sphereGeo,mat(0xffe5ae,.25),parent,0,3.53,z,.16,.07,.16);
}
function makeRoomSegment(z, type, index){
  const g=group(world,0,0,z);
  const floorMat=type==='bedroom'?mat(0x967a62):type==='kitchen'?mat(0xb4a58d):M.floor;
  box(g,floorMat,0,-.13,0,9,.25,22);
  // room walls with open centre for forward movement; side walls have windows / art.
  box(g,M.wall,-4.55,1.85,0,.3,3.7,22);
  box(g,M.wall,4.55,1.85,0,.3,3.7,22);
  box(g,M.cream,0,3.85,0,9,.18,22);
  box(g,M.trim,-4.36,.12,0,.08,.18,22);box(g,M.trim,4.36,.12,0,.08,.18,22);
  // rear wall panels create room boundaries; broad doorway opening
  if(index>0){
    box(g,M.wall,-3.25,1.8,-10.8,2.5,3.6,.28);
    box(g,M.wall,3.25,1.8,-10.8,2.5,3.6,.28);
    box(g,M.wall,0,3.25,-10.8,4,.7,.28);
    box(g,M.trim,-1.25,1.55,-10.62,.12,3.1,.08);
    box(g,M.trim,1.25,1.55,-10.62,.12,3.1,.08);
  }
  if(type==='living'){
    buildSofa(g,-2.7,-3.3); buildTable(g,2.65,-4.3);
    buildChair(g,2.65,-1.9,M.mustard);buildPlant(g,-3.45,-7.8);
    // TV on side wall, never on the running path
    box(g,M.darkWood,-4.32,1.55,-5.4,.12,1.3,2.0);
    box(g,M.black,-4.23,1.65,-5.4,.08,.95,1.7);
    wallArt(g,4.35,2.2,-7.5);
    ceilingFan(g,-3.2);
  } else if(type==='kitchen'){
    buildFridge(g,-3.35,-4.2); buildMortar(g,2.9,-5.2);
    buildTable(g,2.6,-1.7);buildChair(g,1.25,-1.7,M.teal);
    const bucket=mesh(new THREE.CylinderGeometry(.32,.25,.48,16),M.blue,g,-2.3,.25,-7.4);
    box(g,M.cream,0,3.75,0,9,.05,22);ceilingFan(g,-3);
    wallArt(g,4.35,2.1,-7);
  } else if(type==='bedroom'){
    buildBed(g,-2.4,-5.1);buildChair(g,2.8,-3.2,M.teal);
    box(g,M.wood,3.4,1.2,-7.5,.8,2.4,.9);
    box(g,M.red,3.4,1.2,-7.0,.82,.08,.04);
    ceilingFan(g,-3.1);wallArt(g,4.35,2.1,-4.4);
  } else {
    buildChair(g,-3,-3,M.mustard);buildPlant(g,3.2,-7);
    wallArt(g,-4.35,2.2,-6);
  }
  // light fixtures and warm wall sconces
  for(const x of [-3.1,3.1]){
    const lamp=mesh(sphereGeo,mat(0xffe0a0,.3),g,x,3.53,-1,.13,.06,.13);
    const l=new THREE.PointLight(0xffd49b,.45,6);l.position.set(x,3.2,-1);g.add(l);
  }
  roomSegments.push(g);
  return g;
}
function initWorld(){
  ['living','kitchen','bedroom','hall'].forEach((t,i)=>makeRoomSegment(-i*22,t,i));
  // distant warm light and simple outside glimpse through side windows
}
initWorld();

function makeObstacle(type,x,z){
  const g=group(world,x,0,z);
  if(type==='chair') buildChair(g,0,0,M.mustard);
  else if(type==='table') buildTable(g,0,0);
  else if(type==='bucket') mesh(new THREE.CylinderGeometry(.34,.27,.58,16),M.blue,g,0,.29,0);
  else if(type==='shoe'){
    mesh(boxGeo,M.red,g,0,.13,0,.65,.22,.35).rotation.y=-.25;
    mesh(sphereGeo,M.black,g,.15,.13,-.03,.18,.09,.19);
  } else if(type==='mortar') buildMortar(g,0,0);
  else if(type==='box') box(g,M.wood,0,.42,0,.9,.85,.9);
  else if(type==='stool') buildChair(g,0,0,M.teal);
  else buildPlant(g,0,0);
  g.userData={kind:type,hit:false,passed:false};
  obstacleMeshes.push(g); return g;
}
const obstacleTypes=['chair','table','bucket','shoe','mortar','box','stool'];
function addObstacleRow(z){
  const count=Math.random()<.34?1:2;
  const lanes=[-1,0,1].sort(()=>Math.random()-.5);
  for(let i=0;i<count;i++){
    const laneChoice=lanes[i];
    makeObstacle(obstacleTypes[Math.floor(Math.random()*obstacleTypes.length)],laneX[laneChoice],z);
  }
}
function makeProjectile(x,z,fromPlayer){
  const g=group(world,x,1.15,z);
  const ball=mesh(sphereGeo,fromPlayer?M.mustard:M.red,g,0,0,0,.24,.24,.24);
  const trail=mesh(sphereGeo,mat(0xffd28a,.4),g,0,0,.2,.13,.13,.13);
  projectiles.push({g,fromPlayer,life:2.4});
}
function createDust(x,z,color=0xd7c3a1){
  for(let i=0;i<5;i++){
    const p=mesh(sphereGeo,mat(color),world,x+(Math.random()-.5)*.5,.1+Math.random()*.2,z+(Math.random()-.5)*.5,.06,.06,.06);
    particles.push({mesh:p,life:.4+Math.random()*.3});
  }
}
const younger=makeCharacter(world,false), older=makeCharacter(world,true);
player=younger; chaser=older;
player.position.set(0,0,-6.2);chaser.position.set(0,0,-.4);
playerRig=player.userData.rig;chaserRig=chaser.userData.rig;
playerLimbs=player.userData.limbs;chaserLimbs=chaser.userData.limbs;


function resetGame(){
  score=0;distance=0;elapsed=0;combo=1;comboTimer=0;proximity=22;lane=0;playerY=0;verticalVelocity=0;sliding=0;invulnerable=0;
  attackCooldown=0;spawnClock=0;roomIndex=0;ended=false;paused=false;running=true;
  obstacleMeshes.forEach(o=>world.remove(o));obstacleMeshes.length=0;
  projectiles.forEach(p=>world.remove(p.g));projectiles.length=0;
  particles.forEach(p=>world.remove(p.mesh));particles.length=0;
  player = mode==='escape' ? younger : older;
  chaser = mode==='escape' ? older : younger;
  playerRig=player.userData.rig; chaserRig=chaser.userData.rig;
  playerLimbs=player.userData.limbs; chaserLimbs=chaser.userData.limbs;
  player.position.set(0,0,mode==='escape'?-6.2:-.4);
  chaser.position.set(0,0,mode==='escape'?-.4:-6.2);
  player.rotation.set(0,0,0);chaser.rotation.set(0,0,0);
  $('score').textContent='0';$('best').textContent=localStorage.getItem('ctb-best')||'0';
  $('room-name').textContent=rooms[0];$('combo').textContent='COMBO ×1';$('item-status').textContent='SHOE READY';
  $('distance-label').textContent=mode==='escape'?'BROTHER APPROACHING':'LITTLE BROTHER DISTANCE';
  $('distance-value').textContent='SAFE';$('meter-fill').style.width='18%';
  $('menu').classList.add('hidden');$('pause-screen').classList.add('hidden');$('gameover-screen').classList.add('hidden');
  $('hud').classList.remove('hidden');$('mobile-controls').classList.remove('hidden');
  showToast(mode==='escape'?'DON’T LET HIM CATCH YOU!':'GO GET HIM!');
  ensureAudio();
}
function showToast(text){
  $('toast').textContent=text;$('toast').classList.remove('hidden');toastTimer=1.7;
}
function gameOver(caught=true){
  if(ended)return;ended=true;running=false;
  const best=Math.max(score,Number(localStorage.getItem('ctb-best')||0));
  localStorage.setItem('ctb-best',String(best));
  $('best').textContent=String(best);
  $('final-score').textContent=score.toLocaleString();
  $('end-title').textContent=mode==='escape'?'HE CAUGHT YOU!':'CHASE COMPLETE!';
  $('end-message').textContent=mode==='escape'?'You gave him a good run. Ready for another round?':'You caught up! Fancy another chase?';
  $('gameover-screen').classList.remove('hidden');$('mobile-controls').classList.add('hidden');
  playTone(130,.3,'sawtooth',.07);
}
function setLane(dir){if(!running||paused)return;lane=Math.max(-1,Math.min(1,lane+dir));playTone(300,.055,'triangle',.025)}
function jump(){if(!running||paused||playerY>0.02||sliding>0)return;verticalVelocity=8.5;playTone(420,.09,'triangle',.045)}
function slide(){if(!running||paused||playerY>.08)return;sliding=.72;playTone(180,.08,'sawtooth',.025)}
function attack(){
  if(!running||paused||attackCooldown>0)return;
  attackCooldown=mode==='escape'?18:13;
  $('item-status').textContent='RECHARGING…';
  if(mode==='escape'){
    // A dropped object is placed behind the younger player to inconvenience the pursuer.
    makeObstacle('shoe',player.position.x,player.position.z+3.5);
    showToast('SHOE DROPPED!');score+=15;
  }else{
    makeProjectile(player.position.x,player.position.z-1.1,true);
    showToast('NICE THROW!');score+=15;
  }
  updateScore();playTone(580,.12,'square',.04);
}
function updateScore(){ $('score').textContent=Math.floor(score).toLocaleString(); }
function ensureAudio(){
  if(audioCtx){ if(audioCtx.state==='suspended')audioCtx.resume(); startMusic(); return; }
  try{
    audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    masterGain=audioCtx.createGain();masterGain.gain.value=.20;masterGain.connect(audioCtx.destination);
    startMusic();
  }catch(e){}
}
function startMusic(){
  if(!audioCtx||musicTimer)return;
  // Original synthesized chase pulse: no external music file or licensed recording.
  const pattern=[55,55,82.4,55,73.4,55,98,82.4];
  musicTimer=window.setInterval(()=>{
    if(!running||paused||!audioCtx)return;
    const now=audioCtx.currentTime;
    const bass=audioCtx.createOscillator(),bg=audioCtx.createGain();
    bass.type='triangle';bass.frequency.setValueAtTime(pattern[musicStep%pattern.length],now);
    bg.gain.setValueAtTime(.0001,now);bg.gain.exponentialRampToValueAtTime(.075,now+.018);
    bg.gain.exponentialRampToValueAtTime(.0001,now+.19);
    bass.connect(bg);bg.connect(masterGain);bass.start(now);bass.stop(now+.21);
    if(musicStep%2===0){
      const click=audioCtx.createOscillator(),cg=audioCtx.createGain();
      click.type='square';click.frequency.setValueAtTime(850,now);
      cg.gain.setValueAtTime(.018,now);cg.gain.exponentialRampToValueAtTime(.0001,now+.035);
      click.connect(cg);cg.connect(masterGain);click.start(now);click.stop(now+.04);
    }
    musicStep++;
  },220);
}
function playTone(freq,duration=.1,type='sine',gain=.035){
  if(!audioCtx||!masterGain)return;
  const o=audioCtx.createOscillator(),g=audioCtx.createGain();
  o.type=type;o.frequency.setValueAtTime(freq,audioCtx.currentTime);
  g.gain.setValueAtTime(gain,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration);
  o.connect(g);g.connect(masterGain);o.start();o.stop(audioCtx.currentTime+duration);
}
function footstep(){playTone(90+Math.random()*25,.045,'sine',.018)}
function pauseGame(){if(!running||ended)return;paused=true;running=false;$('pause-screen').classList.remove('hidden');$('mobile-controls').classList.add('hidden')}
function resumeGame(){paused=false;running=true;$('pause-screen').classList.add('hidden');$('mobile-controls').classList.remove('hidden');lastTime=performance.now()}

function updateCharacters(dt,t){
  const targetX=laneX[lane];
  player.position.x=THREE.MathUtils.damp(player.position.x,targetX,11,dt);
  player.position.y=playerY;
  player.rotation.z=THREE.MathUtils.damp(player.rotation.z,(targetX-player.position.x)*-.11,8,dt);
  // The sibling ahead remains visible; chaser follows the player's lane with a small delay.
  const chaseLane=mode==='escape'?laneX[Math.round((player.position.x+2.25)/2.25)-1]||0:laneX[0];
  chaser.position.x=THREE.MathUtils.damp(chaser.position.x,mode==='escape'?chaseLane*.82:player.position.x,2.4,dt);
  chaser.position.z=mode==='escape'?-.4+Math.min(2.3,(22-proximity)*.13):-6.2;
  playerRig.position.y=sliding>0?-.35:0;
  playerRig.scale.y=sliding>0?.72:1;
  const run=Math.sin(t*12);
  for(const [i,l] of playerLimbs.entries()){
    l.leg.rotation.x=run*(i%2===0?1:-1)*.65;
    l.arm.rotation.x=-run*(i%2===0?1:-1)*.5;
  }
  for(const [i,l] of chaserLimbs.entries()){
    l.leg.rotation.x=Math.sin(t*11+1)*(i%2===0?1:-1)*.58;
    l.arm.rotation.x=-Math.sin(t*11+1)*(i%2===0?1:-1)*.42;
  }
  playerRig.rotation.x=sliding>0?.38:0;
}
function checkCollisions(){
  for(const o of obstacleMeshes){
    if(o.userData.hit||o.userData.passed)continue;
    const dz=o.position.z-player.position.z;
    if(Math.abs(dz)<.82 && Math.abs(o.position.x-player.position.x)<.85){
      if(playerY>.65 || sliding>0){o.userData.passed=true;score+=20*combo;combo=Math.min(5,combo+1);comboTimer=2.2;createDust(player.position.x,player.position.z-.2);playTone(650,.07,'triangle',.035);}
      else{
        o.userData.hit=true;invulnerable=1.1;score=Math.max(0,score-35);proximity=Math.max(0,proximity-3.2);combo=1;
        createDust(player.position.x,player.position.z,0xc58d68);showToast('OOPS! WATCH THE FURNITURE');playTone(100,.2,'sawtooth',.07);
        o.position.z+=2.5;
      }
      updateScore();
    }
    if(dz>2.2)o.userData.passed=true;
  }
  for(const p of projectiles){
    if(!p.fromPlayer)continue;
    if(Math.abs(p.g.position.z-chaser.position.z)<1.2&&Math.abs(p.g.position.x-chaser.position.x)<.9){
      p.life=0;proximity=Math.max(0,proximity-3);score+=50;showToast('DIRECT HIT! +50');updateScore();playTone(760,.13,'triangle',.06);
    }
  }
}
function updateWorld(dt){
  const speed=mode==='escape'?10.5:11.2;
  distance+=speed*dt;elapsed+=dt;
  // Move room scenery toward camera to create continuous forward motion.
  for(const seg of roomSegments){
    seg.position.z+=speed*dt;
    if(seg.position.z>22){seg.position.z-=88;roomIndex=(roomIndex+1)%4;$('room-name').textContent=rooms[roomIndex];}
  }
  spawnClock-=dt;
  if(spawnClock<=0){addObstacleRow(-34);spawnClock=1.55+Math.random()*.7;}
  for(const o of obstacleMeshes)o.position.z+=speed*dt;
  for(let i=obstacleMeshes.length-1;i>=0;i--){if(obstacleMeshes[i].position.z>18){world.remove(obstacleMeshes[i]);obstacleMeshes.splice(i,1);}}
  for(const p of projectiles){
    p.g.position.z-=dt*18;p.g.position.y=1.15+Math.sin((2.4-p.life)*10)*.08;p.life-=dt;
  }
  for(let i=projectiles.length-1;i>=0;i--){if(projectiles[i].life<=0){world.remove(projectiles[i].g);projectiles.splice(i,1);}}
  for(const p of particles){p.life-=dt;p.mesh.scale.multiplyScalar(.94);p.mesh.position.y+=dt*.8;}
  for(let i=particles.length-1;i>=0;i--){if(particles[i].life<=0){world.remove(particles[i].mesh);particles.splice(i,1);}}
  // Escape mode: chaser slowly closes in; clean play creates breathing room.
  if(mode==='escape')proximity-=dt*(.12+elapsed*.001);
  else proximity-=dt*.075;
  if(invulnerable>0)invulnerable-=dt;
  if(attackCooldown>0)attackCooldown-=dt;
  if(attackCooldown<=0)$('item-status').textContent=mode==='escape'?'SHOE READY':'THROW READY';
  if(sliding>0)sliding-=dt;
  if(comboTimer>0)comboTimer-=dt;else combo=1;
  if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$('toast').classList.add('hidden');}
  const danger=Math.max(0,Math.min(100,(22-proximity)/22*100));
  $('meter-fill').style.width=danger+'%';
  $('meter-fill').style.background=danger>75?'#d65d48':'#e8a94b';
  $('distance-value').textContent=danger>75?'TOO CLOSE':danger>40?'CLOSING IN':'SAFE';
  $('combo').textContent='COMBO ×'+combo;
  if(mode==='escape'&&proximity<=0){gameOver(true);}
  if(mode==='chase'&&proximity<=0){gameOver(false);}
  if(elapsed>=300){gameOver(mode==='escape');}
  score+=dt*(mode==='escape'?5:6);
  updateScore();
}
function updateCamera(dt){
  const desired=new THREE.Vector3(player.position.x*.35,7.2,13.5);
  camera.position.lerp(desired,1-Math.pow(.001,dt));
  camera.lookAt(player.position.x*.22,1.0,-4.3);
}
function animate(now){
  requestAnimationFrame(animate);
  const dt=Math.min(.035,(now-lastTime)/1000||0);lastTime=now;
  const t=now/1000;
  if(running&&!paused&&!ended){
    verticalVelocity-=22*dt;playerY=Math.max(0,playerY+verticalVelocity*dt);
    if(playerY===0)verticalVelocity=0;
    updateCharacters(dt,t);updateWorld(dt);checkCollisions();updateCamera(dt);
    stepTimer-=dt;if(stepTimer<=0&&playerY===0){footstep();stepTimer=.27;}
  }else{
    player.rotation.y=Math.sin(t*.7)*.025;
    updateCamera(dt||.016);
  }
  renderer.render(scene,camera);
}
requestAnimationFrame((t)=>{lastTime=t;animate(t)});

function selectMode(m){
  selectedMode=m;document.querySelectorAll('.mode').forEach(b=>b.classList.toggle('active',b.dataset.mode===m));
}
document.querySelectorAll('.mode').forEach(b=>b.addEventListener('click',()=>selectMode(b.dataset.mode)));
$('start-button').addEventListener('click',()=>{mode=selectedMode;resetGame();});
$('pause-button').addEventListener('click',pauseGame);
$('resume-button').addEventListener('click',resumeGame);
$('restart-button').addEventListener('click',()=>{mode=selectedMode;resetGame();});
$('quit-button').addEventListener('click',()=>{paused=false;running=false;$('pause-screen').classList.add('hidden');$('hud').classList.add('hidden');$('menu').classList.remove('hidden');$('mobile-controls').classList.add('hidden');});
$('play-again-button').addEventListener('click',()=>{mode=selectedMode;resetGame();});
$('end-menu-button').addEventListener('click',()=>{$('gameover-screen').classList.add('hidden');$('hud').classList.add('hidden');$('menu').classList.remove('hidden');$('mobile-controls').classList.add('hidden');});
window.addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key))e.preventDefault();
  if(e.repeat)return;
  if(e.key==='ArrowLeft'||e.key.toLowerCase()==='a')setLane(-1);
  if(e.key==='ArrowRight'||e.key.toLowerCase()==='d')setLane(1);
  if(e.key==='ArrowUp'||e.key===' ')jump();
  if(e.key==='ArrowDown'||e.key.toLowerCase()==='s')slide();
  if(e.key.toLowerCase()==='x'||e.key.toLowerCase()==='e')attack();
  if(e.key==='Escape'){if(running)pauseGame();else if(paused)resumeGame();}
});
document.querySelectorAll('#mobile-controls button').forEach(b=>{
  const action=b.dataset.action;
  const fn=()=>({left:()=>setLane(-1),right:()=>setLane(1),jump,slide,attack}[action]?.());
  b.addEventListener('pointerdown',e=>{e.preventDefault();fn();});
});
let touchStart=null;
canvas.addEventListener('touchstart',e=>{if(e.touches.length===1)touchStart={x:e.touches[0].clientX,y:e.touches[0].clientY};},{passive:true});
canvas.addEventListener('touchend',e=>{
  if(!touchStart||!running)return;const dx=e.changedTouches[0].clientX-touchStart.x,dy=e.changedTouches[0].clientY-touchStart.y;
  if(Math.abs(dx)>30||Math.abs(dy)>30){if(Math.abs(dx)>Math.abs(dy))setLane(dx>0?1:-1);else if(dy<0)jump();else slide();}
  touchStart=null;
},{passive:true});
window.addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
});
$('best').textContent=localStorage.getItem('ctb-best')||'0';
$('loading').classList.add('hidden');
