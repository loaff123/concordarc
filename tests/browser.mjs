import {chromium} from "playwright"
import {createServer} from "node:http"
import {mkdirSync,readFileSync} from "node:fs"
import {resolve} from "node:path"
import {createRequire} from "node:module"
import {execFileSync} from "node:child_process"
import assert from "node:assert/strict"
import {cases} from "../cases.mjs"

const dir=resolve(process.env.CAPTURE||"dist/shots")
mkdirSync(dir,{recursive:true})
const root=resolve(process.env.STATIC_ROOT||".")
const files=["index.html","style.css","app.mjs","engine.mjs","cases.mjs","LICENSE"]
const disk=f=>readFileSync(resolve(root,f))
const prefix="/concordarc/"
let url=process.argv[2], server
if(!url){
  server=createServer((req,res)=>{
    const f=req.url.slice(prefix.length)||"index.html"
    if(!req.url.startsWith(prefix)||!files.includes(f))return res.writeHead(404).end()
    const mime=f.endsWith(".mjs")?"text/javascript":f==="LICENSE"?"text/plain":f.endsWith(".css")?"text/css":"text/html"
    res.writeHead(200,{"Content-Type":mime+";charset=utf-8"}).end(disk(f))
  })
  await new Promise(done=>server.listen(0,"127.0.0.1",done))
  url="http://127.0.0.1:"+server.address().port+prefix
}
assert.equal(new URL(url).pathname,prefix)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium"})
console.log("Chromium", browser.version(),process.argv[2]||prefix)
try{
 await Promise.all([1280,390,320].map(async width=>{
  const page=await browser.newPage({viewport:{width,height:width>500?950:844},isMobile:width<500,hasTouch:width<500})
  const errors=[],seen=new Set(), checks=[]
  page.setDefaultTimeout(30000)
  page.on("pageerror",e=>errors.push(e.message))
  page.on("console",m=>{if(["error","warning"].includes(m.type()))errors.push(m.text())})
  page.on("requestfailed",r=>errors.push(r.url()))
  page.on("response",r=>{
    const name=r.url().slice(url.length)||"index.html"
    if(!r.ok()||!r.url().startsWith(url)||!files.includes(name))errors.push(r.url())
    else{
      seen.add(name)
      checks.push(r.body().then(b=>b.equals(disk(name))||name).catch(e=>e.message))
    }
  })
  const get=id=>page.locator("#"+id)
  const shot=async label=>page.screenshot({path:resolve(dir,width+"-"+label+".png"),fullPage:true})
  let scans=0,replays=0
  async function audit(){
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const violations=await page.evaluate(async()=>(await axe.run()).violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)]))
    assert.deepEqual(violations,[])
    scans++
  }
  async function download(label,expected){
    const file=resolve(dir,width+"-"+label+".json")
    const [dl]=await Promise.all([page.waitForEvent("download"),get("download").click()])
    await dl.saveAs(file)
    const data=JSON.parse(readFileSync(file))
    assert.deepEqual(data.input,expected)
    assert.equal(data.at.age,Number(await get("age").inputValue()))
    assert.equal(execFileSync(process.execPath,["cli.mjs","--verify",file],{encoding:"utf8"}).trim(),"Verified")
    replays++
  }
  const choose=async i=>get("preset").selectOption(String(i))
  await page.goto(url,{waitUntil:"networkidle"})
  assert.equal(await page.locator("html").getAttribute("lang"),"en")
  await page.addScriptTag({path:createRequire(import.meta.url).resolve("axe-core/axe.min.js")})
  await shot("demo");await audit()
  await get("age").fill("3278")
  assert.match(await get("reading").innerText(),/0.142024.*0.806723/)
  await get("correlation").press("ArrowRight")
  assert(+await get("rho").inputValue()>.5)
  await get("reset").click()
  await download("demo",cases[0].input)
  await choose(1)
  assert.equal(await page.locator(".endpoints button").count(),12)
  await page.locator(".endpoints button").first().press("Enter")
  assert(Math.abs(+await get("age").inputValue()-507.674906)<.00001)
  await get("slider").press("ArrowRight")
  assert(+await get("age").inputValue()>508)
  await get("plot").click()
  await shot("split");await audit()
  await download("split",cases[1].input)
  for(const i of [2,3,4]){
    await choose(i)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await download("case"+i,cases[i].input)
  }
  await choose(0)
  await get("lang").click()
  await page.evaluate(()=>scrollTo(0,0))
  assert.equal(await page.locator("html").getAttribute("lang"),"zh-CN")
  await shot("zh");await audit()
  for(const [name,bad] of [["sx","0"],["low","0.6"],["rho","1"],["y",""]]){
    await get(name).fill(bad)
    assert(await get("download").isDisabled())
    assert((await get("error").innerText()).length>3)
    await get("reset").click()
  }
  await get("level").selectOption("99")
  await get("low").fill("-0.6")
  await get("rho").fill("-0.5")
  await get("x").fill("24")
  await download("custom",{...cases[0].input,x:24,level:99,low:-.6,rho:-.5})
  await get("age").fill("4601")
  assert.match(await get("reading").innerText(),/4600/)
  assert(await get("download").isDisabled())
  await page.locator("summary").press("Space")
  await audit()
  await page.reload({waitUntil:"networkidle"})
  assert.equal(await get("preset").inputValue(),"0")
  const license=await page.locator('a[download="LICENSE.txt"]').evaluate(async a=>{
    const response=await fetch(a.href)
    return response.ok ? Array.from(new Uint8Array(await response.arrayBuffer())) : []
  })
  assert(Buffer.from(license).equals(disk("LICENSE")))
  assert.deepEqual(seen,new Set(files))
  assert.deepEqual((await Promise.all(checks)).filter(x=>x!==true),[])
  assert.deepEqual(errors,[])
  console.log({width,scans,replays,files:files.length,errors})
  await page.close()
 }))
} finally {await browser.close();server?.close()}
