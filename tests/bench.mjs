import {mkdirSync,writeFileSync} from "node:fs"
import assert from "node:assert/strict"
import os from "node:os"
import {solve,curve} from "../engine.mjs"
import {cases} from "../cases.mjs"

const seed=734913
let state=seed
const rand=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/2**32}
const inputs=cases.map(c=>c.input)
while(inputs.length<1000){
  const [x,y]=curve(10+4580*rand())
  const sx=(1+x)*10**(-6+4.8*rand()),sy=(1+y)*10**(-7+4.9*rand())
  const low=rand()*.95-.95,high=rand()*.95
  inputs.push({x:Math.abs(x+sx*(rand()-.5)*5),sx,y:Math.abs(y+sy*(rand()-.5)*5),sy,
    low,high,rho:low+(high-low)*rand(),level:[90,95,99][Math.floor(rand()*3)]})
}
// Same pointwise predicate, counting runs of admissible grid points.
// Precompute global grid once, outside the timer, in favor of the grid.
const samples=Array.from({length:4601},(_,i)=>curve(i))
const q=(u,v,r)=>(u*u-2*r*u*v+v*v)/(1-r*r)
function grid(i,local){
  const k=-2*Math.log1p(-i.level/100),z=Math.sqrt(k)
  const l=local?Math.max(0,Math.log1p(Math.max(0,i.x-z*i.sx))/.00098485,
    Math.log1p(Math.max(0,i.y-z*i.sy))/.000155125):0
  const h=local?Math.min(4600,Math.log1p(i.x+z*i.sx)/.00098485,Math.log1p(i.y+z*i.sy)/.000155125):4600
  const n=local?256:4600
  const sets=[[],[],[]],last=[false,false,false]
  if(h<l)return sets
  for(let j=0;j<=n;j++){
    const t=l+(h-l)*j/n
    const [x,y]=local?curve(t):samples[j]
    const u=(x-i.x)/i.sx,v=(y-i.y)/i.sy
    const r=Math.abs(u)>Math.abs(v)?v/u:v===0?0:u/v
    const pass=[q(u,v,Math.max(i.low,Math.min(i.high,r)))<=k,
      q(u,v,i.rho)<=k,Math.max(q(u,v,i.low),q(u,v,i.high))<=k]
    for(let a=0;a<3;a++){
      if(pass[a]){
        if(last[a])sets[a].at(-1)[1]=t
        else sets[a].push([t,t])
      }
      last[a]=pass[a]
    }
  }
  return sets
}
// Stronger comparator. Each detected run is refined by bisection to
// machine resolution. No search inside cells with both endpoints outside.
function refined(i){
  const sets=grid(i,true)
  const k=-2*Math.log1p(-i.level/100),z=Math.sqrt(k)
  const l=Math.max(0,Math.log1p(Math.max(0,i.x-z*i.sx))/.00098485,
    Math.log1p(Math.max(0,i.y-z*i.sy))/.000155125)
  const h=Math.min(4600,Math.log1p(i.x+z*i.sx)/.00098485,Math.log1p(i.y+z*i.sy)/.000155125)
  const step=(h-l)/256
  for(const [mode,arcs] of sets.entries()){
    function valid(t){
      const [x,y]=curve(t),u=(x-i.x)/i.sx,v=(y-i.y)/i.sy
      if(mode===1)return q(u,v,i.rho)<=k
      if(mode===2)return Math.max(q(u,v,i.low),q(u,v,i.high))<=k
      const r=Math.abs(u)>Math.abs(v)?v/u:v===0?0:u/v
      return q(u,v,Math.max(i.low,Math.min(i.high,r)))<=k
    }
    for(const arc of arcs)for(let j=0;j<2;j++){
      let a=arc[j],b=j?Math.min(h,a+step):Math.max(l,a-step)
      for(let iter=0;iter<60;iter++){
        const m=(a+b)/2
        if(m===a||m===b)break
        if(valid(m))a=m
        else b=m
      }
      arc[j]=a
    }
  }
  return sets
}
const methods={refined,continuous:i=>{const o=solve(i);return [o.possible,o.fixed,o.guaranteed]},
  global:i=>grid(i,false),local:i=>grid(i,true)}
const times={},results={}
for(const [key,f] of Object.entries(methods)){
  times[key]=[]
  inputs.slice(0,50).map(f)
}
const order=Object.keys(methods)
for(let j=0;j<12;j++){
  for(const key of order){
    const start=performance.now()
    results[key]=inputs.map(methods[key])
    times[key].push(performance.now()-start)
  }
  order.push(order.shift())
}
mkdirSync("dist",{recursive:true})
writeFileSync("dist/panels.json",JSON.stringify(inputs.map((input,j)=>({input,arcs:results.continuous[j]}))))
const peakMiB=process.resourceUsage().maxRSS/1024
const summary={}
for(const [name,s] of Object.entries(times)){
  const a=[...s].sort((x,y)=>x-y)
  summary[name]={median:(a[5]+a[6])/2,p95:a[11]}
}
for(const method of ["global","local","refined"]){
  const stats=summary[method]
  Object.assign(stats,{missedEntireSet:0,wrongComponents:0,sameComponents:0,maxEndpointError:0,examples:[]})
  for(const [j,sets] of results[method].entries())for(const [m,s] of sets.entries()){
    const ref=results.continuous[j][m]
    if(s.length!==ref.length){
      stats.wrongComponents++
      if(!s.length)stats.missedEntireSet++
      if(stats.examples.length<3)stats.examples.push({input:inputs[j],mode:m,ref,s})
    }else{
      stats.sameComponents++
      const other=ref.flat()
      s.flat().forEach((x,j)=>{stats.maxEndpointError=Math.max(stats.maxEndpointError,Math.abs(x-other[j]))})
    }
  }
}
// Remove the interior optimizer. Measure lost age length, avoiding grid aliasing.
let changed=0,lostMa=0,maxLoss=0
const width=arcs=>arcs.reduce((n,[a,b])=>n+b-a,0)
for(const [j,i] of inputs.entries()){
  const [all,,both]=results.continuous[j]
  const endpoints=[i.low,i.high].map(rho=>width(solve({...i,rho}).fixed))
  const loss=width(all)-endpoints[0]-endpoints[1]+width(both)
  assert(loss>=-1e-7)
  if(loss>1e-7){changed++;lostMa+=loss;maxLoss=Math.max(maxLoss,loss)}
}
console.log(JSON.stringify({seed,node:process.version,cpu:os.cpus()[0].model,platform:os.platform(),
  inputs:inputs.length,times,summary,peakMiB,endpointOnly:{changed,lostMa,maxLoss}},null,2))
assert(summary.continuous.p95<2000&&peakMiB<300)
