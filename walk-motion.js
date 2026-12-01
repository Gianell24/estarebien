// A fixed floor path and a separate gaze track: looking at an object must never
// change walking speed or send the camera back towards a previous waypoint.
const clamp=n=>Math.max(0,Math.min(1,n));
const ease=n=>{const t=clamp(n);return t*t*(3-2*t);};
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const mix=(a,b,t)=>a+(b-a)*t;

export function createWalkMotion({start,path,target,yaw,pitch,speed=1.05}){
  const points=[{x:start.x,z:start.z,s:0}];
  for(const p of path){const last=points.at(-1),d=distance(last,p);if(d>1e-7)points.push({x:p.x,z:p.z,s:last.s+d});}
  const length=points.at(-1).s,end=points.at(-1);
  function at(s){
    s=Math.max(0,Math.min(length,s));
    const i=points.findIndex(p=>p.s>=s);
    if(i<=0)return points[0];
    const a=points[i-1],b=points[i],t=(s-a.s)/(b.s-a.s);
    return {x:mix(a.x,b.x,t),z:mix(a.z,b.z,t)};
  }
  function heading(s){
    const a=at(s-.45),b=at(s+.8);
    return distance(a,b)>1e-7?Math.atan2(a.x-b.x,a.z-b.z):yaw;
  }
  const finalPitch=target?Math.atan2(target.y-start.y,distance(end,target)):-.06;
  const finalHeading=target?Math.atan2(end.x-target.x,end.z-target.z):heading(length);
  const short=length<1.6,arrival=Math.max(.3,length-1.6),gaze=[];
  let previous=yaw;
  // Unwrap once, not on every frame. Crossing +/- pi cannot reverse a turn.
  for(let s=0;s<arrival;s+=.12){const h=previous+angle(heading(s)-previous);gaze.push({s,yaw:h});previous=h;}
  let arrivalYaw=previous+angle(heading(arrival)-previous);
  gaze.push({s:arrival,yaw:arrivalYaw});
  const finalYaw=short?yaw+angle(finalHeading-yaw):arrivalYaw+angle(finalHeading-arrivalYaw);
  // When the whole approach is inside the start-to-object viewing sector, small
  // bends around furniture must not pull the gaze away and back again. Preserve
  // genuine turns on routes that leave that sector (for example, a U-turn).
  const turn=Math.sign(finalYaw-yaw),sector=Math.abs(finalYaw-yaw);
  const directApproach=target&&!short&&sector>.08&&sector<=Math.PI&&gaze.every(p=>{
    const offset=(p.yaw-yaw)*turn;return offset>=-.05&&offset<=sector+.05;
  });
  if(directApproach){
    let reached=0;
    for(const p of gaze){reached=Math.max(reached,Math.min(sector,(p.yaw-yaw)*turn));p.yaw=yaw+turn*reached;}
    arrivalYaw=gaze.at(-1).yaw;
  }
  const duration=Math.max(1.2,length*1.5/speed,short?Math.abs(finalYaw-yaw)*1.8:0);
  let elapsed=0,travelled=0,segment=1,currentYaw=yaw,currentPitch=pitch;
  function gazeAt(s){
    if(short)return mix(yaw,finalYaw,ease(elapsed/duration));
    if(s>=arrival)return mix(arrivalYaw,finalYaw,ease((s-arrival)/(length-arrival)));
    const i=Math.max(1,gaze.findIndex(p=>p.s>=s)),a=gaze[i-1],b=gaze[i];
    const h=mix(a.yaw,b.yaw,ease((s-a.s)/(b.s-a.s)));
    return mix(yaw,h,ease(s/Math.min(1,arrival)));
  }
  return {
    path:points.slice(1),length,
    advance(dt,position,move){
      elapsed+=dt;
      const wanted=length*ease(elapsed/duration);
      // Consume the entire frame's distance, including across small curve pieces.
      // Move along each checked segment, never a chord through a wall or furniture.
      while(segment<points.length&&travelled<wanted-1e-8){
        const next=points[segment],s=Math.min(wanted,next.s),p=at(s);
        move(position,p.x-position.x,p.z-position.z);
        if(distance(position,p)>1e-5)return {yaw:currentYaw,pitch:currentPitch,done:true,blocked:true};
        travelled=s;if(s>=next.s-1e-8)segment++;
      }
      const desiredYaw=gazeAt(travelled),desiredPitch=mix(pitch,finalPitch,ease(elapsed/duration));
      const k=1-Math.exp(-5*dt);
      currentYaw+=Math.max(-.85*dt,Math.min(.85*dt,(desiredYaw-currentYaw)*k));
      currentPitch+=Math.max(-.55*dt,Math.min(.55*dt,(desiredPitch-currentPitch)*k));
      const done=elapsed>=duration&&Math.abs(finalYaw-currentYaw)<.001&&Math.abs(finalPitch-currentPitch)<.001;
      if(done){currentYaw=finalYaw;currentPitch=finalPitch;}
      return {yaw:currentYaw,pitch:currentPitch,done,blocked:false};
    }
  };
}
