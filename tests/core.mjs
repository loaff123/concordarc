import assert from "node:assert/strict"
import {spawnSync} from "node:child_process"
import {cases} from "../cases.mjs"
import {curve,probe,solve} from "../engine.mjs"
const base=cases[0].input, report=solve(base)
const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<tol,[a,b].join(" vs "))
const printed=[[3260,3216],[3284,3236],[3213,3226]]
const observations=cases.filter(c=>c.real).map(({input,en},j)=>{
  const ages=solve(input).ages
  const errors=ages.map((a,n)=>a-printed[j][n])
  // Three decimal ratio precision plus rounding to whole Ma.
  const limits=[.5+.0005/(.00098485*(1+input.x-.0005)),.5+.0005/(.000155125*(1+input.y-.0005))]
  errors.forEach((e,n)=>assert(Math.abs(e)<limits[n]))
  return {en,ages,printed:printed[j],errors,limits}
})
const inside=(t,arcs)=>arcs.some(([a,b])=>a<=t&&t<=b)
const witness=probe(base,3278)
assert(witness.allowed[0]>.14&&witness.allowed[1]<.81)
assert(inside(3278,report.possible)&&inside(3278,report.fixed))
for(const rho of witness.allowed)near(probe({...base,rho},3278).q,report.threshold)
for(const rho of [base.low,base.high])assert(!inside(3278,solve({...base,rho}).fixed))
assert.equal(report.guaranteed.length,0)
assert.equal(solve(cases[1].input).fixed.length,2)
const narrow=solve(cases[2].input).possible
assert(narrow[0][0]>1912&&narrow[0][1]<1913)
const extremes={x:84.08435727462513,y:1.0135996925581194,sx:1e-7,sy:1e-8,low:.999,high:.999,rho:.999,level:95}
assert.deepEqual(solve(extremes).possible,[])
assert.equal(probe(extremes,4512).allowed,null)
const tangencies=[1,50,1000,1500,2200,3500,4400]
for(const t of tangencies){
  // Construct a normal offset at a point where standardized velocities agree.
  const [x,y]=curve(t),sx=.000098485*(1+x),sy=.0000155125*(1+y),k=Math.sqrt(-Math.log(.05))
  const p={x:x+k*sx,y:y-k*sy,sx,sy,level:95,low:0,rho:0,high:0}
  for(const mode of ["fixed","possible","guaranteed"]){
    const arcs=solve(p)[mode]
    assert.equal(arcs.length,1)
    near(arcs[0][0],t)
    assert.equal(arcs[0][0],arcs[0][1])
  }
}
for(const t of [0,4600]){
  const [x,y]=curve(t)
  assert(inside(t,solve({...base,x,y}).guaranteed))
}
const bad=[{x:-1},{y:2.01},{sx:0},{sy:1e-12},{high:1},{rho:.99},{low:.9},{level:96},{level:"95"},{y:NaN},{extra:true},{x:Infinity}]
for(const e of bad)assert.throws(()=>solve({...base,...e}))
for(const t of [-1,NaN,Infinity,4601,"2"])assert.throws(()=>probe(base,t))
function run(args,input){
  const r=spawnSync(process.execPath,["cli.mjs",...args],{encoding:"utf8",input})
  assert.equal(r.signal,null)
  return r
}
const text=JSON.stringify(report)
assert.equal(run(["--verify"],text).stdout,"Verified\n")
assert.deepEqual(JSON.parse(run([],JSON.stringify(cases[1].input)).stdout),solve(cases[1].input))
assert.equal(run([],"{").status,1)
assert.deepEqual(JSON.parse(run(["--probe","3278"],JSON.stringify(base)).stdout),witness)
const broken=[text.replace('"x":','"\\u0078":1,"x":'),text.replace('"input":','"input":null,"input":'),"{",text.replace('"x":23.788','"x":1e999')]
for(const alter of [r=>r.fixed=[],r=>r.possible[0][0]+=.01,r=>r.guaranteed=[[0,1]],r=>r.ages.reverse(),
  r=>r.threshold-=.01,r=>r.extra=true,r=>r.input.sx=0]){
  const r=structuredClone(report);alter(r);broken.push(JSON.stringify(r))
}
const clipped=solve({...base,x:0,y:0})
clipped.possible[0][0]=-1e-8
broken.push(JSON.stringify(clipped))
const contact=solve({...base,x:84.08435703010954,y:1.0380771363870858,sx:1e-6,sy:.01,low:0,high:0,rho:0})
assert.equal(contact.fixed.length,1)
assert.equal(contact.fixed[0][0],contact.fixed[0][1])
contact.fixed[0][0]+=1e-8
broken.push(JSON.stringify(contact))
const recorded=JSON.parse(run(["--record","3278"],JSON.stringify(base)).stdout)
assert.deepEqual(recorded.at,{age:3278,...witness})
assert.equal(run(["--verify"],JSON.stringify(recorded)).status,0)
for(const change of [{age:0},{q:1},{allowed:[0,1]},{bestRho:null},{allowed:[.4,.1]}]){
  broken.push(JSON.stringify({...recorded,at:{...recorded.at,...change}}))
}
for(const f of broken)assert.equal(run(["--verify"],f).status,1)
console.log(JSON.stringify({observations,witness,extremes,tangencies,invalid:bad.length,corruptions:broken.length},null,2))
