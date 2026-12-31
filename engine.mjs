// Ratios X=207Pb*/235U, Y=206Pb*/238U. Ages and rates use Ma.
const A=.00098485, B=.000155125, END=4600
export const curve=t=>[Math.expm1(A*t),Math.expm1(B*t)]
const inside=(v,l,h)=>Number.isFinite(v)&&v>=l&&v<=h
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v))
const bounds={x:[0,100],sx:[1e-7,10],y:[0,2],sy:[1e-8,1],low:[-.999,.999],high:[-.999,.999],rho:[-.999,.999]}
function check(input){
  if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==8)
    throw Error("Expected eight fields")
  for(const key in bounds){
    const [l,h]=bounds[key]
    if(!Object.hasOwn(input,key)||!inside(input[key],l,h))throw Error("Check "+key)
  }
  if(!Object.hasOwn(input,"level")||![90,95,99].includes(input.level))throw Error("Check level")
  if(!inside(input.rho,input.low,input.high))throw Error("Check correlation limits")
}
const threshold=i=>-2*Math.log1p(-i.level/100)
function residual(i,t){
  const [x,y]=curve(t)
  return [(x-i.x)/i.sx,(y-i.y)/i.sy]
}
const distance=(u,v,r)=>u*u+(v-r*u)**2/((1-r)*(1+r))
// Rounding allowance near the boundary, in squared distance. Includes
// cancellation when a very small sigma is subtracted from a large ratio.
function tolerance(i,r,k,u,v){
  const e=Number.EPSILON
  const du=6*e*(i.x/i.sx+Math.abs(u)),dv=4*e*(i.y/i.sy+Math.abs(v))
  return 16*e*k+(2*Math.abs(u-r*v)*du+2*Math.abs(v-r*u)*dv+(du+dv)**2)/((1-r)*(1+r))
}
function profile(i,t,k){
  const [u,v]=residual(i,t)
  const {low:l,high:h,rho:r}=i
  const bestRho=clamp(Math.abs(u)>Math.abs(v)?v/u:v===0?0:u/v,l,h)
  const minQ=distance(u,v,bestRho)
  const maxQ=Math.max(distance(u,v,l),distance(u,v,h))
  let allowed=null
  if(minQ<=k+tolerance(i,bestRho,k,u,v)){
    // k*r^2 - 2*u*v*r + u^2+v^2-k <= 0
    const center=u*v/k
    const half=Math.sqrt(Math.max(0,k-u*u)*Math.max(0,k-v*v))/k
    allowed=[clamp(Math.min(bestRho,center-half),l,h),clamp(Math.max(bestRho,center+half),l,h)]
  }
  return {allowed,bestRho,q:distance(u,v,r),minQ,maxQ}
}
export function probe(input,t){
  check(input)
  if(!inside(t,0,END))throw Error("Age outside 0–4600 Ma")
  return profile(input,t,threshold(input))
}

function bisect(f,l,h,fl){
  for(let i=0;i<70;i++){
    const m=l+(h-l)/2
    if(m===l||m===h)break
    const fm=f(m)
    if(fm===0)return m
    if((fm<0)===(fl<0))l=m
    else h=m
  }
  return l+(h-l)/2
}
function zeros(f,cuts,eps){
  const roots=[]
  let prev
  for(let j=0;j<cuts.length;j++){
    const t=cuts[j], value=f(t)
    if(j&&prev*value<0)roots.push(bisect(f,cuts[j-1],t,prev))
    if(Math.abs(value)<=eps)roots.push(t)
    prev=value
  }
  return roots
}
// Q' is a sum of five exponentials. Dividing by its lowest exponential
// preserves roots. Differentiating then removes that term. Recurse until
// a single term remains and use Rolle's theorem on the way back up.
function stationary(i,r,l,h){
  const {x,y,sx,sy}=i
  const terms=[
    [B, B*(r*(1+x)/sx-(1+y)/sy)/sy],
    [2*B,B/(sy*sy)],
    [A, A*(r*(1+y)/sy-(1+x)/sx)/sx],
    [A+B,-r*(A+B)/(sx*sy)],
    [2*A,A/(sx*sx)]
  ].filter(p=>p[1]!==0)
  function chain(series,first){
    if(series.length===1)return []
    const base=series[0][0]
    const next=series.slice(1).map(([k,c])=>[k,c*(k-base)*1000])
    const critical=chain(next,false)
    const evalFn=first?t=>{
      const [u,v]=residual(i,t)
      return A*Math.exp(A*t)/sx*(u-r*v)+B*Math.exp(B*t)/sy*(v-r*u)
    }:t=>series.reduce((s,[k,c])=>s+c*Math.exp(k*t),0)
    return zeros(evalFn,[l,...critical,h],0)
  }
  return chain(terms,true)
}
function intervals(points,at,between){
  const out=[]
  function add(a,b){
    const last=out.at(-1)
    if(last&&last[1]+1e-11>=a)last[1]=b
    else out.push([a,b])
  }
  for(let j=0;j<points.length;j++){
    const a=points[j],b=points[j+1]
    if(at(a))add(a,a)
    if(a<b&&between(a+(b-a)/2))add(a,b)
  }
  return out.map(([a,b])=>b-a<=1e-11?[a,a]:[a,b])
}
function box(i,k){
  const z=Math.sqrt(k)
  const start=Math.max(0,Math.log1p(Math.max(0,i.x-z*i.sx))/A,Math.log1p(Math.max(0,i.y-z*i.sy))/B)
  const end=Math.min(END,Math.log1p(i.x+z*i.sx)/A,Math.log1p(i.y+z*i.sy)/B)
  if(start>end&&start-end<=1e-11)return [end,end]
  return [start,end]
}
export function solve(raw){
  check(raw)
  const input={...raw},i=input,k=threshold(i)
  const out={input,threshold:k,ages:[Math.log1p(i.x)/A,Math.log1p(i.y)/B],
    possible:[],guaranteed:[],fixed:[]}
  const [l,h]=box(i,k)
  if(l>h)return out
  // Only endpoint correlations can maximize Q. Its unconstrained minimum
  // is max(u²,v²), so an interior minimum can cross k only at a box edge.
  const points=new Set([l,h])
  for(const r of new Set([i.low,i.rho,i.high])){
    const f=t=>distance(...residual(i,t),r)-k
    const roots=stationary(i,r,l,h)
    // Collapse a numerically unresolved double crossing to one contact.
    const contacts=new Set(roots.filter(t=>Math.abs(f(t))<=tolerance(i,r,k,...residual(i,t))))
    for(const t of zeros(t=>contacts.has(t)?0:f(t),[l,...roots,h],0))points.add(t)
  }
  const cuts=[...points].sort((a,b)=>a-b)
  const metric=t=>profile(i,t,k)
  for(const [key,name] of [["possible","minQ"],["fixed","q"],["guaranteed","maxQ"]]){
    const at=t=>{
      const p=metric(t)
      if(key==="possible")return p.allowed!==null
      if(key==="fixed")return p.q<=k+tolerance(i,i.rho,k,...residual(i,t))
      const [u,v]=residual(i,t)
      return [i.low,i.high].every(r=>distance(u,v,r)<=k+tolerance(i,r,k,u,v))
    }
    out[key]=intervals(cuts,at,t=>metric(t)[name]<=k)
  }
  return out
}

// Include the probe with an export so the receiving reader can check the
// particular age under discussion without reconstructing a slider position.
export function record(input,age){
  return {...solve(input),at:{age,...probe(input,age)}}
}
