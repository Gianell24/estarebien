import * as THREE from './vendor/three.module.js';
import {createNavigation} from './navigation.js?v=20261125-v6';
import {createWalkMotion} from './walk-motion.js?v=20261201-v13';

// Free exploration, with optional walking assistance to each object. No mouse-hover
// rotation, camera bob, teleporting between rooms or accumulated modal input.
export function createExploration({container,scene,camera,renderer,door,targets,colliders,mobile,onRoom,onProject,onError,onInteract,onSelectStory,onEntrance,onDoorProject,onStop,onMotion}){
  const nav=createNavigation(colliders),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const V=(x,y,z)=>new THREE.Vector3(x,y,z),clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)),ease=t=>t*t*(3-2*t);
  const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
  const stops=[
    {id:'videoclip',room:'sala',p:V(-3.05,1.62,4.85)},
    {id:'libro',room:'sala',p:V(-2.7,1.62,4.55)},
    {id:'instagram',room:'comedor',p:V(1.05,1.62,4.65)},
    {id:'podcast',room:'cocina',p:V(2.45,1.62,-.5)},
    {id:'comic',room:'cuarto',p:V(-.85,1.62,-1.55)},
    {id:'corto',room:'cuarto',p:V(-.95,1.62,-2.75)}
  ];
  let active=false,paused=true,visible=true,frame=0,last=0,dirty=true,lastProject=0;
  let yaw=0,pitch=0,lookYaw=0,lookPitch=0,room='sala',stopIndex=0,phase='closed';
  let entrance=0,entryCurve,entryPromise,entryResolve,pointer=null,route=null,wheelDistance=0,walking=false;
  const keys=new Set();
  // These portals follow the actual apartment plan. Cross-room trips pass around
  // the television and through the middle of both doorways, in either direction.
  const rooms=['sala','comedor','cocina','cuarto'];
  const portals=[
    [{x:-1.45,z:5.15},{x:.6,z:5.15}],
    [{x:.6,z:.7},{x:.6,z:-.55}],
    [{x:.6,z:-1.5},{x:-.65,z:-1.5}]
  ];
  function request(){if(!frame&&active&&visible)frame=requestAnimationFrame(tick);}
  function invalidate(){dirty=true;request();}
  function announceMotion(value){if(walking===value)return;walking=value;onMotion?.(value);}
  function clearInput(){keys.clear();pointer=null;wheelDistance=0;lookYaw=yaw;lookPitch=pitch;}
  function cancelRoute(){route=null;announceMotion(false);}
  function clearKeys(){clearInput();cancelRoute();}
  function setLook(point){camera.lookAt(point);yaw=lookYaw=camera.rotation.y;pitch=lookPitch=camera.rotation.x;}
  function roomAt(p){return p.z<-.24?(p.x<-.12?'cuarto':'cocina'):(p.x>.3?'comedor':'sala');}
  function reportRoom(){const next=roomAt(camera.position);if(next!==room){room=next;onRoom?.(room);}}
  function selectStop(index){stopIndex=index;const s=stops[index];onStop?.({id:s.id,index,total:stops.length,room:s.room});}
  function closedPose(){const compact=mobile||container.clientWidth<=760;camera.clearViewOffset();camera.position.set(compact?-2.5:-3.9,1.62,8.85);setLook(V(compact?-2.5:-3.9,1.45,6));}
  function finishEntry(){phase='inside';door.rotation.y=-Math.PI*.52;room='sala';onRoom?.(room);selectStop(0);onEntrance?.(1);entryResolve?.();entryResolve=null;dirty=true;}
  function enter(){
    if(phase==='inside')return Promise.resolve();if(phase==='opening')return entryPromise;
    clearKeys();phase='opening';entrance=0;closedPose();
    entryCurve=new THREE.CatmullRomCurve3([camera.position.clone(),V(-2.5,1.62,7.85),V(-2.5,1.62,6.3),V(-2.55,1.62,5.25),stops[0].p.clone()],false,'centripetal');
    entryPromise=new Promise(resolve=>entryResolve=resolve);
    last=performance.now();invalidate();return entryPromise;
  }
  function planWalk(start,destination){
    const from=rooms.indexOf(roomAt(start)),to=rooms.indexOf(roomAt(destination)),waypoints=[];
    if(from<to)for(let i=from;i<to;i++)waypoints.push(...portals[i]);
    else for(let i=from-1;i>=to;i--)waypoints.push(...[...portals[i]].reverse());
    waypoints.push(destination);const path=[];let anchor=start;
    for(const goal of waypoints){const part=nav.path(anchor,goal);if(!part)return null;path.push(...part);anchor=part.at(-1);}
    return nav.smooth(start,path);
  }
  function walkTo(destination,finalTarget=null,index=null){
    if(paused||phase!=='inside')return false;
    const path=planWalk(camera.position,destination);if(!path)return false;
    clearInput();route=createWalkMotion({start:camera.position,path,target:finalTarget,yaw,pitch,speed:reduced.matches?.8:1.05});route.index=index;announceMotion(true);invalidate();return true;
  }
  function goToStop(index){
    if(index<0||index>=stops.length)return false;
    if(route?.index===index)return true;
    const s=stops[index],target=targets.find(t=>t.id===s.id).position;
    // Reopening a description at its object must never send the camera on a new trip.
    const facing=Math.atan2(-(target.x-camera.position.x),-(target.z-camera.position.z));
    const tilt=Math.atan2(target.y-camera.position.y,Math.hypot(target.x-camera.position.x,target.z-camera.position.z));
    if(camera.position.distanceTo(s.p)<.035&&Math.abs(angle(facing-yaw))<.015&&Math.abs(tilt-pitch)<.015){cancelRoute();return true;}
    if(walkTo(s.p,target,index)){selectStop(index);return true;}return false;
  }
  function step(direction){return goToStop((stopIndex+direction+stops.length)%stops.length);}
  function resize(){const r=container.getBoundingClientRect();if(!r.width||!r.height)return;renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.max(1,Math.sqrt(2600000/(r.width*r.height)))));renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.fov=r.width<650?68:67;camera.updateProjectionMatrix();if(phase==='closed')closedPose();invalidate();}
  function keyName(key){return ({ArrowUp:'forward',ArrowDown:'back',ArrowLeft:'left',ArrowRight:'right',w:'forward',s:'back',a:'strafeLeft',d:'strafeRight'})[key];}
  function control(name,down){
    if(paused||phase!=='inside')return;
    if(down){cancelRoute();wheelDistance=0;keys.add(name);}else keys.delete(name);
    last=performance.now();invalidate();
  }
  document.addEventListener('keydown',e=>{
    if(!active||paused||phase!=='inside'||e.target.closest('input,textarea,select,[contenteditable=true],dialog'))return;
    const name=keyName(e.key);if(!name)return;e.preventDefault();if(!e.repeat)control(name,true);
  });
  document.addEventListener('keyup',e=>{const name=keyName(e.key);if(name){keys.delete(name);invalidate();}});
  const raycaster=new THREE.Raycaster(),mouse=new THREE.Vector2();
  const hitSizes={videoclip:[.25,1.4,2.3],libro:[.45,.22,.65],instagram:[.22,.25,.35],podcast:[.55,.38,.3],comic:[.46,.24,.46],corto:[.5,.65,.5]};
  const pickMeshes=targets.map(t=>{const m=new THREE.Mesh(new THREE.BoxGeometry(...hitSizes[t.id]),new THREE.MeshBasicMaterial());m.position.copy(t.position);m.userData=t;m.updateMatrixWorld();return m;});
  function ray(x,y){const r=container.getBoundingClientRect();mouse.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);camera.updateMatrixWorld();raycaster.setFromCamera(mouse,camera);}
  function clickScene(x,y){
    ray(x,y);if(phase==='closed'){if(raycaster.intersectObject(door,true).length)onInteract?.();return;}
    const hit=raycaster.intersectObjects(scene.children,true)[0],object=raycaster.intersectObjects(pickMeshes,false)[0];
    if(object&&object.distance<5&&(!hit||object.distance<hit.distance+.2)){cancelRoute();onSelectStory?.(object.object.userData.id);return;}
    if(hit?.object.userData.walkable)walkTo(hit.point);
  }
  container.addEventListener('pointerdown',e=>{
    if(e.button!==0||pointer||!active||phase==='opening')return;
    if(phase==='closed'){clickScene(e.clientX,e.clientY);return;}if(paused)return;
    cancelRoute();pointer={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,dragged:false};container.setPointerCapture(e.pointerId);
  });
  container.addEventListener('pointermove',e=>{
    if(!pointer||pointer.id!==e.pointerId||paused)return;
    if(Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>6)pointer.dragged=true;
    if(pointer.dragged){
      lookYaw-=clamp((e.clientX-pointer.lastX)*.0026,-.15,.15);
      lookPitch=clamp(lookPitch-(e.clientY-pointer.lastY)*.0026,-.8,.65);invalidate();
    }
    pointer.lastX=e.clientX;pointer.lastY=e.clientY;
  });
  container.addEventListener('pointerup',e=>{if(!pointer||pointer.id!==e.pointerId)return;const click=!pointer.dragged;pointer=null;if(!paused&&click)clickScene(e.clientX,e.clientY);});
  for(const event of ['pointercancel','lostpointercapture'])container.addEventListener(event,()=>{pointer=null;});
  container.addEventListener('wheel',e=>{
    if(paused||!active||phase!=='inside')return;e.preventDefault();cancelRoute();
    const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?container.clientHeight:1);
    wheelDistance=clamp(wheelDistance+pixels*.0032,-1.1,1.1);invalidate();
  },{passive:false});
  const projectV=new THREE.Vector3(),direction=new THREE.Vector3(),occlusion=new THREE.Raycaster();
  function project(){
    const w=container.clientWidth,h=container.clientHeight;camera.updateMatrixWorld();projectV.set(-2.02,1.31,6.17).project(camera);
    onDoorProject?.({x:(projectV.x*.5+.5)*w,y:(-projectV.y*.5+.5)*h,visible:phase==='closed'});
    onProject(targets.map(t=>{
      projectV.copy(t.position).project(camera);const x=(projectV.x*.5+.5)*w,y=(-projectV.y*.5+.5)*h,distance=camera.position.distanceTo(t.position);
      let shown=phase==='inside'&&distance<4.7&&projectV.z>-1&&projectV.z<1&&x>22&&x<w-22&&y>(w<=760?150:100)&&y<h-(w<760?180:140);
      if(shown){direction.copy(t.position).sub(camera.position).normalize();occlusion.set(camera.position,direction);occlusion.far=Math.max(0,distance-.23);shown=!occlusion.intersectObjects(scene.children,true).length;}
      return {id:t.id,x,y,visible:shown,distance};
    }));
  }
  function advance(dt){
    let moving=false;
    if(route){
      const motion=route.advance(dt,camera.position,nav.move);
      yaw=lookYaw=motion.yaw;pitch=lookPitch=motion.pitch;
      if(motion.done)cancelRoute();
      moving=true;
    }else{
      const turning=(keys.has('left')?1:0)-(keys.has('right')?1:0);
      lookYaw+=turning*dt*.95;
      const k=1-Math.exp(-dt*14),dy=angle(lookYaw-yaw),dp=lookPitch-pitch;
      if(Math.abs(dy)>.0001||Math.abs(dp)>.0001){yaw+=dy*k;pitch+=dp*k;moving=true;}else{yaw=lookYaw;pitch=lookPitch;}
      let forward=(keys.has('forward')?1:0)-(keys.has('back')?1:0),side=(keys.has('strafeRight')?1:0)-(keys.has('strafeLeft')?1:0);
      const length=Math.hypot(forward,side);if(length){forward/=length;side/=length;}
      const wheel=Math.sign(wheelDistance)*Math.min(Math.abs(wheelDistance),dt*1.25);wheelDistance-=wheel;
      const distance=forward*dt*1.35+wheel,lateral=side*dt*1.35;
      if(distance||lateral){nav.move(camera.position,-Math.sin(yaw)*distance+Math.cos(yaw)*lateral,-Math.cos(yaw)*distance-Math.sin(yaw)*lateral);moving=true;}
    }
    camera.rotation.set(pitch,yaw,0,'YXZ');reportRoom();return moving;
  }
  function tick(time){
    frame=0;if(!active||!visible)return;const dt=Math.min((time-last)/1000||.016,.04);last=time;let moving=false;
    if(!paused&&phase==='opening'){
      entrance+=dt;const duration=reduced.matches?8:7,t=clamp(entrance/duration);
      door.rotation.y=-Math.PI*.52*ease(clamp(entrance/1.45));
      // One uninterrupted camera path: exterior -> open threshold -> living room.
      // The door is already clear before the camera reaches its swing/doorframe.
      const progress=ease(clamp((entrance-.4)/(duration-.4)));
      camera.position.copy(entryCurve.getPointAt(progress));
      const target=targets.find(t=>t.id==='videoclip').position,arrivalYaw=Math.atan2(-(target.x-stops[0].p.x),-(target.z-stops[0].p.z));
      const arrivalPitch=Math.atan2(target.y-stops[0].p.y,Math.hypot(target.x-stops[0].p.x,target.z-stops[0].p.z));
      yaw=lookYaw=arrivalYaw*ease(clamp((progress-.64)/.36));
      pitch=lookPitch=-.06+(arrivalPitch+.06)*ease(progress);camera.rotation.set(pitch,yaw,0,'YXZ');
      onEntrance?.(clamp(entrance/1.1));moving=true;if(t>=1)finishEntry();
    }else if(!paused&&phase==='inside')moving=advance(dt);
    if(dirty||moving){renderer.render(scene,camera);if(time-lastProject>80||!moving){project();lastProject=time;}dirty=false;}
    if(!paused&&(phase==='opening'||route||keys.size||Math.abs(wheelDistance)>.0001||Math.abs(angle(lookYaw-yaw))>.0001||Math.abs(lookPitch-pitch)>.0001))request();
  }
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();active=false;if(frame)cancelAnimationFrame(frame);onError?.();});
  new ResizeObserver(resize).observe(container);window.addEventListener('resize',resize);
  door.traverse(o=>{if(o.isMesh)o.castShadow=false;});
  closedPose();resize();renderer.compile(scene,camera);renderer.render(scene,camera);
  return {
    enter,step,control,invalidate,cancelRoute,
    setActive(value){active=value;last=performance.now();if(value)invalidate();else{clearKeys();if(frame)cancelAnimationFrame(frame);frame=0;}},
    setPaused(value){paused=value;if(value)clearKeys();last=performance.now();invalidate();},
    setDocumentVisible(value){visible=value;clearKeys();last=performance.now();invalidate();},clearKeys,
    goTo(name){return goToStop(stops.findIndex(s=>s.room===name));},findStory(id){return goToStop(stops.findIndex(s=>s.id===id));},
    home(){clearKeys();phase='closed';stopIndex=0;door.rotation.y=0;closedPose();onEntrance?.(0);room='sala';onRoom?.(room);invalidate();},
    getState(){return {room,phase,stopIndex,storyId:stops[stopIndex].id,doorAngle:door.rotation.y,position:camera.position.toArray(),rotation:[pitch,yaw],active,paused,transition:!!route,walkable:nav.canWalk(camera.position.x,camera.position.z),clearance:nav.clearance(camera.position.x,camera.position.z),route:route?.path.map(p=>({...p})),drawCalls:renderer.info.render.calls,pixelRatio:renderer.getPixelRatio(),stops:stops.map(s=>({id:s.id,position:s.p.toArray(),walkable:nav.canWalk(s.p.x,s.p.z)}))};}
  };
}
