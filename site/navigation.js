// Collision-aware floor paths. Coordinates are metres in the apartment's x/z plane.
// The same segment checks protect walking, click destinations and story assistance.
export function createNavigation(colliders) {
  const bounds={x:-4.65,X:4.65,z:-4.65,Z:5.65},cell=.10;
  const width=Math.floor((bounds.X-bounds.x)/cell)+1,height=Math.floor((bounds.Z-bounds.z)/cell)+1;
  function canWalk(x,z){return x>bounds.x&&x<bounds.X&&z>bounds.z&&z<bounds.Z&&!colliders.some(b=>x>=b.x&&x<=b.X&&z>=b.z&&z<=b.Z);}
  function clearance(x,z){
    let value=Math.min(x-bounds.x,bounds.X-x,z-bounds.z,bounds.Z-z);
    for(const b of colliders)value=Math.min(value,Math.hypot(Math.max(b.x-x,0,x-b.X),Math.max(b.z-z,0,z-b.Z)));
    return value;
  }
  function clear(a,b,margin=0){
    if(!canWalk(a.x,a.z)||!canWalk(b.x,b.z))return false;
    if(margin&&Math.min(clearance(a.x,a.z),clearance(b.x,b.z))<margin)return false;
    for(const box of colliders){
      let lo=0,hi=1;
      for(const axis of ['x','z']){
        const d=b[axis]-a[axis],min=box[axis]-.005-margin,max=box[axis.toUpperCase()]+.005+margin;
        if(Math.abs(d)<1e-8){if(a[axis]<min||a[axis]>max){lo=2;break;}}
        else {const p=(min-a[axis])/d,q=(max-a[axis])/d;lo=Math.max(lo,Math.min(p,q));hi=Math.min(hi,Math.max(p,q));}
      }
      if(lo<=hi)return false;
    }
    return true;
  }
  const point=i=>({x:bounds.x+(i%width)*cell,z:bounds.z+Math.floor(i/width)*cell});
  const open=new Uint8Array(width*height);
  for(let i=0;i<open.length;i++){const p=point(i);open[i]=canWalk(p.x,p.z)?1:0;}
  function nearest(p,connect=false,maxDistance=.65){
    const gx=Math.round((p.x-bounds.x)/cell),gz=Math.round((p.z-bounds.z)/cell),radius=Math.ceil(maxDistance/cell);
    let best=-1,distance=Infinity;
    for(let z=Math.max(0,gz-radius);z<=Math.min(height-1,gz+radius);z++)for(let x=Math.max(0,gx-radius);x<=Math.min(width-1,gx+radius);x++){
      const i=z*width+x;if(!open[i])continue;const q=point(i),d=Math.hypot(q.x-p.x,q.z-p.z);
      if(d<distance&&d<=maxDistance&&(!connect||clear(p,q))){best=i;distance=d;}
    }
    return best;
  }
  function path(start,destination){
    let goal={x:destination.x,z:destination.z};
    if(!canWalk(goal.x,goal.z)){const n=nearest(goal);if(n<0)return null;goal=point(n);}
    const margin=Math.max(0,Math.min(.12,clearance(start.x,start.z)-.01,clearance(goal.x,goal.z)-.01));
    if(clear(start,goal,margin))return [goal];
    const first=nearest(start,true),last=nearest(goal,true);if(first<0||last<0)return null;
    const cost=new Float32Array(open.length).fill(Infinity),parent=new Int32Array(open.length).fill(-1),closed=new Uint8Array(open.length),heap=[];
    function push(node,score){let i=heap.length;heap.push({node,score});while(i){const p=(i-1)>>1;if(heap[p].score<=score)break;heap[i]=heap[p];i=p;}heap[i]={node,score};}
    function pop(){const top=heap[0],tail=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let c=i*2+1;if(c+1<heap.length&&heap[c+1].score<heap[c].score)c++;if(heap[c].score>=tail.score)break;heap[i]=heap[c];i=c;}heap[i]=tail;}return top.node;}
    cost[first]=0;push(first,0);
    while(heap.length){
      const i=pop();if(closed[i])continue;if(i===last)break;closed[i]=1;
      const p=point(i),x=i%width,z=Math.floor(i/width);
      for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
        if(!dx&&!dz||x+dx<0||x+dx>=width||z+dz<0||z+dz>=height)continue;
        const n=(z+dz)*width+x+dx;if(!open[n]||closed[n])continue;const q=point(n);if(!clear(p,q))continue;
        // Prefer the middle of passages rather than the shortest line past a corner.
        const comfort=1+3*Math.max(0,(.35-clearance(q.x,q.z))/.35);
        const next=cost[i]+Math.hypot(dx,dz)*cell*comfort;if(next>=cost[n])continue;
        cost[n]=next;parent[n]=i;push(n,next+Math.hypot(q.x-goal.x,q.z-goal.z));
      }
    }
    if(!Number.isFinite(cost[last]))return null;
    const raw=[goal];for(let n=last;n!==-1;n=parent[n])raw.unshift(point(n));
    const result=[];let anchor=start,index=0;
    while(index<raw.length){let far=index;for(let j=index+1;j<raw.length;j++)if(clear(anchor,raw[j],margin))far=j;result.push(raw[far]);anchor=raw[far];index=far+1;}
    return result;
  }
  function smooth(start,points){
    const raw=[{x:start.x,z:start.z},...points],result=[];
    for(let i=1;i<raw.length-1;i++){
      const a=raw[i-1],b=raw[i],c=raw[i+1],ab=Math.hypot(b.x-a.x,b.z-a.z),bc=Math.hypot(c.x-b.x,c.z-b.z),r=Math.min(.38,ab*.3,bc*.3);
      if(r<.02){result.push(b);continue;}
      const p={x:b.x+(a.x-b.x)*r/ab,z:b.z+(a.z-b.z)*r/ab},q={x:b.x+(c.x-b.x)*r/bc,z:b.z+(c.z-b.z)*r/bc},arc=[p];
      for(let k=1;k<=8;k++){const t=k/8,u=1-t;arc.push({x:u*u*p.x+2*u*t*b.x+t*t*q.x,z:u*u*p.z+2*u*t*b.z+t*t*q.z});}
      let last=result.at(-1)||raw[0];const safe=arc.every(n=>{const ok=clear(last,n,.035);last=n;return ok;});
      result.push(...(safe?arc:[b]));
    }
    result.push(raw.at(-1));return result;
  }
  function move(position,dx,dz){
    const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.045));
    for(let i=0;i<count;i++){
      const p={x:position.x+dx/count,z:position.z+dz/count};
      if(clear(position,p)){position.x=p.x;position.z=p.z;continue;}
      const a={x:p.x,z:position.z};if(clear(position,a))position.x=a.x;
      const b={x:position.x,z:p.z};if(clear(position,b))position.z=b.z;
    }
  }
  return {canWalk,clear,clearance,path,smooth,move};
}
