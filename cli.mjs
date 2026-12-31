import {openSync,readSync,closeSync} from "node:fs"
import {solve,probe,record} from "./engine.mjs"
import {cases} from "./cases.mjs"

function read(path,fallback){
  const fd=path?openSync(path,"r"):0
  try{
    const bytes=Buffer.alloc(2**21+1)
    let n=0
    while(n<bytes.length){
      const m=readSync(fd,bytes,n,bytes.length-n,null)
      if(!m)break
      n+=m
    }
    if(!n&&fallback)return fallback
    if(n>=bytes.length)throw Error("Input exceeds 2 MiB")
    const text=new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(0,n))
    const obj=JSON.parse(text)
    const stack=[]
    for(const [tok] of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}]/g)){
      if(tok==="{")stack.push(new Set())
      else if(tok==="}")stack.pop()
      else if(stack.length){
        const name=JSON.parse(tok),seen=stack.at(-1)
        if(seen.has(name))throw Error("Duplicate key or string")
        seen.add(name)
      }
    }
    return obj
  }finally{if(path)closeSync(fd)}
}
function same(a,b,eps){
  if(a===b)return true
  if(Number.isFinite(a)&&Number.isFinite(b))return Math.abs(a-b)<=eps
  return a&&b&&typeof a==="object"&&typeof b==="object"&&Array.isArray(a)===Array.isArray(b)&&
    Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k],k==="threshold"?1e-12:eps))
}
function validArcs(report){
  for(const key of ["possible","fixed","guaranteed"]){
    if(!Array.isArray(report[key]))return false
    let last=-1
    for(const pair of report[key]){
      if(!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isFinite))return false
      const [a,b]=pair
      if(a<0||a<=last||a>b||b>4600)return false
      last=b
    }
  }
  return true
}
function main(){
  const [op,file,...rest]=process.argv.slice(2)
  if(rest.length||file&&!["--verify","--probe","--record"].includes(op))throw Error("Use --example, input.json, --verify report.json or --probe/--record age < input.json")
  if(op==="--verify"){
    const report=read(file)
    const {at,...plain}=report
    let valid=validArcs(plain)&&same(plain,solve(plain.input),1e-7)
    if(at!==undefined){
      const p=probe(plain.input,at.age)
      const r=at.allowed
      if(r!==null)valid=valid&&Array.isArray(r)&&r.length===2&&r.every(Number.isFinite)&&
        r[0]>=plain.input.low&&r[0]<=r[1]&&r[1]<=plain.input.high
      for(const key of ["q","minQ","maxQ"]){
        valid=valid&&Number.isFinite(at[key])&&at[key]>=0&&Math.abs(at[key]-p[key])<=1e-8*Math.max(1,p[key])
        delete p[key];delete at[key]
      }
      valid=valid&&same(at,{age:at.age,...p},1e-7)
    }
    if(!valid)throw Error("Report differs from replay")
    console.log("Verified")
    return
  }
  if(op==="--batch"){
    const rows=read()
    if(!Array.isArray(rows)||rows.length>5000)throw Error("Expected up to 5000 cases")
    console.log(JSON.stringify(rows.map(({input,times})=>{
      if(!Array.isArray(times)||times.length>512)throw Error("Expected up to 512 probe ages")
      return {result:solve(input),probes:times.map(t=>probe(input,t))}
    })))
    return
  }
  if((op==="--probe"||op==="--record")&&!file?.trim())throw Error("Give an age in Ma")
  let result
  if(op==="--record")result=record(read(),Number(file))
  else if(op==="--probe")result=probe(read(),Number(file))
  else if(op==="--example"||(!op&&process.stdin.isTTY))result=solve(cases[0].input)
  else result=solve(read(op,op?null:cases[0].input))
  console.log(JSON.stringify(result,null,2))
}
try{main()}catch(e){console.error(e.message);process.exitCode=1}
