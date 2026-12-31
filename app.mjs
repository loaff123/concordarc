import {solve,probe,curve,record} from './engine.mjs'
import {cases} from './cases.mjs'

const $=id=>document.getElementById(id)
const keys=Object.keys(cases[0].input)
const limits={x:[0,100],sx:[1e-7,10],y:[0,2],sy:[1e-8,1],low:[-.999,.999],high:[-.999,.999],rho:[-.999,.999]}
const fields=[...document.querySelectorAll('[data-zh]')]
fields.forEach(el=>el.dataset.en=el.textContent)
let zh=false,result,start,end,view
const tr=(a,b)=>zh?b:a
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
const fmt=(v,n=5)=>Number(v.toFixed(n)).toString()
const sample=()=>cases[Number($('preset').value)]
function language(){
  document.documentElement.lang=tr('en','zh-CN')
  const code=tr('en','zh')
  fields.forEach(el=>el.textContent=el.dataset[code])
  document.title=tr('ConcordArc · Zircon U–Pb lab','ConcordArc · 锆石 U–Pb 定年实验室')
  $('lang').textContent=tr('简体中文','English')
  $('lang').lang=tr('zh-CN','en')
  cases.forEach((c,i)=>$('preset').options[i].text=c[code])
  $('correlation').setAttribute('aria-label',tr('Selected correlation','选定的相关系数'))
  $('slider').setAttribute('aria-label',tr('Probe age in Ma','探查年龄（Ma）'))
  $('guide').innerHTML=tr(
    '<p>Each point on the curve represents both radiogenic ratios for one closed-system age. The ellipse encloses a joint region for Gaussian measurement errors. An age fits when its point lies inside or on the ellipse. The dashed outlines show just the two limiting correlations.</p><p>“At least one ρ” means at least one value in the range works, including interior values. “Every ρ” requires all of them. Select an endpoint or click the plot to inspect an age. Enter any age from 0 to 4600 Ma to extend the view. Values are rounded for display. Export JSON for full precision.</p><p>These sets test measurement compatibility only. They do not establish a geological age or account for systematic error, common lead or lead loss. The model treats decay constants as exact.</p>',
    '<p>协和曲线上的每个点表示封闭体系中同一年龄对应的两种放射成因同位素比值。椭圆表示正态测量误差下的联合置信区域。曲线上的点位于椭圆内或边界上时，该年龄与测量相容。虚线仅表示相关系数上下限对应的椭圆。</p><p>“至少一个 ρ”包括区间内部的值。“所有 ρ”要求区间内每个相关系数都满足条件。点击端点或曲线图探查年龄，输入 0 至 4600 Ma 的任意年龄可扩展视图。显示数值经过舍入，导出 JSON 可获取完整精度。</p><p>相容性检验不能确定地质年龄。模型将衰变常数视为精确值，未考虑系统误差、普通铅或铅丢失。</p>')
}

function preset(){
  for(const key of keys) $(key).value=sample().input[key]
  update(true)
}
function update(reset=false){
  const i=Object.fromEntries(keys.map(key=>[key,Number($(key).value)]))
  const changed=Object.keys(limits).slice(0,4).some(k=>!$(k).value||i[k]!==sample().input[k])
  $('source').innerHTML=changed?tr('Edited measurements','已修改的测量值'):sample().real?
    tr('Ratios and 1σ from ','比值与 1σ 来源为 ')+'<a href="https://doi.org/10.1016/j.dib.2021.107179">Masquelin et al. (2021), Table I</a>.':
    tr('Synthetic measurements for illustration.','仅供演示的合成测量值。')
  try{
    for(const [key,[a,b]] of Object.entries(limits)){
      if(!$(key).value||!(a<=i[key]&&i[key]<=b)) throw Error(tr('Enter a value for ','请输入有效数值 ')+$(key).labels[0].textContent+' ('+a+' … '+b+').')
    }
    if(!(i.low<=i.rho&&i.rho<=i.high)) throw Error(tr('Use lower ρ ≤ selected ρ ≤ upper ρ.','请确保 ρ 下限 ≤ 选定的 ρ ≤ ρ 上限。'))
    result=solve(i)
  }catch(e){
    result=null
    $('error').textContent=e.message
    $('results').hidden=$('download').disabled=$('correlation').disabled=true
    return
  }
  $('error').textContent=''
  $('results').hidden=$('download').disabled=false
  Object.assign($('correlation'),{min:i.low,max:i.high,value:i.rho,disabled:i.low===i.high})
  const arc=result.fixed[0]||result.possible[0]||result.ages
  if(reset||!$('age').value){
    const opening=!changed&&sample()===cases[0]&&keys.every(key=>i[key]===sample().input[key])
    $('age').value=opening?3278:fmt(clamp((arc[0]+arc[1])/2,0,4600),10)
  }
  $('plotLabel').textContent=i.level+'% · ρ = '+fmt(i.rho)
  frame()
  inspect(false)
}

// Crop around the marginal bounds while keeping both ratio ages in view.
function frame(extra){
  const {input:i,ages,threshold}=result
  const domain=ages.map(t=>clamp(t,0,4600))
  if(extra!==undefined) domain.push(extra)
  const axis=(value,sigma,j)=>{
    const d=sigma*Math.sqrt(threshold)
    const points=[value-d,value+d,...domain.map(t=>curve(t)[j])]
    const l=Math.min(...points),h=Math.max(...points),pad=(h-l)*.13
    return [l-pad,h+pad]
  }
  const [a,b]=axis(i.x,i.sx,0),[c,d]=axis(i.y,i.sy,1)
  view={a,b,c,d}
  const inv=(v,k)=>clamp(Math.log1p(Math.max(0,v))/k,0,4600)
  start=Math.max(inv(a,.00098485),inv(c,.000155125))
  end=Math.min(inv(b,.00098485),inv(d,.000155125))
  Object.assign($('slider'),{min:start,max:end})
}
function draw(){
  if(!result)return
  const {a,b,c,d}=view,{input:i,threshold}=result
  const w=$('plot').clientWidth,h=$('plot').clientHeight
  const left=d-c<.001?110:w<440?78:95,right=w-14,top=12,bottom=h-49
  const X=x=>left+(x-a)/(b-a)*(right-left)
  const Y=y=>bottom-(y-c)/(d-c)*(bottom-top)
  const xy=([x,y])=>[X(x),Y(y)]
  function path(f,n=200){
    return 'M'+Array.from({length:n+1},(_,j)=>xy(f(j/n)).map(v=>v.toFixed(3)).join(',')).join('L')
  }
  function ellipse(r){
    const s=Math.sqrt(threshold)
    return path(u=>{
      const t=u*2*Math.PI
      return [i.x+s*i.sx*Math.cos(t),i.y+s*i.sy*(r*Math.cos(t)+Math.sqrt(1-r*r)*Math.sin(t))]
    })
  }
  const text=(x,y,label,anchor='middle',attr='')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" '+attr+'>'+label+'</text>'
  const line=(x,y,p,q)=>'<path d="M'+x+' '+y+'L'+p+' '+q+'" stroke="#dfe6e3"/>'
  const circle=(x,y)=>'<circle cx="'+x+'" cy="'+y+'" r="6" fill="white" stroke="#b13918" stroke-width="3"/>'
  const age=Number($('age').value)
  const active=!!$('age').value&&age>=0&&age<=4600
  let svg='<title id="plotTitle">'+tr('Wetherill concordia','Wetherill 协和图')+'</title><desc id="plotDesc">'+
    tr('Spot at ','测点坐标 ')+i.x+', '+i.y+tr('. Probe age ', '。探查年龄 ')+age+' Ma. '+tr('See intervals below.','下方列出相容年龄。')+'</desc>'
  function ticks(l,r,n,render){
    const step=10**Math.floor(Math.log10((r-l)/n))
    const delta=[1,2,2.5,5,10].find(v=>v*step>=(r-l)/n)*step
    if((Math.ceil(l/delta)+1)*delta>=r){
      const places=Math.max(0,2-Math.floor(Math.log10(r-l)))
      for(const v of [l,r])render(v,fmt(v,places))
      return
    }
    for(let k=Math.ceil(l/delta);k*delta<r;k++)render(k*delta,fmt(k*delta,Math.max(0,1-Math.floor(Math.log10(delta)))))
  }
  const spacing=b-a<.0001?112:b-a<.1?80:47
  ticks(a,b,clamp(Math.floor((right-left)/spacing),2,9),(x,label)=>{
    const center=Math.min(X(x),w-4*label.length-2)
    svg+=line(X(x),top,X(x),bottom)+text(center,bottom+18,label)
  })
  ticks(c,d,6,(y,label)=>{svg+=line(left,Y(y),right,Y(y))+text(left-7,Y(y)+4,label,'end')})
  svg+=text((left+right)/2,h-5,'²⁰⁷Pb / ²³⁵U','middle','class="axis"')+
    text(0,0,'²⁰⁶Pb / ²³⁸U','middle','class="axis" transform="translate(13 '+((bottom+top)/2)+') rotate(-90)"')
  svg+='<path d="M'+left+' '+top+'V'+bottom+'H'+right+'" stroke="#68817f" fill="none"/>'
  svg+='<path d="'+ellipse(i.rho)+'" stroke="#986200" stroke-width="2" fill="#f0be50" fill-opacity=".23"/>'
  for(const r of new Set([i.low,i.high])) if(r!==i.rho)
    svg+='<path d="'+ellipse(r)+'" stroke="#546c80" stroke-width="1.6" stroke-dasharray="5 4" fill="none"/>'
  svg+='<path d="'+path(u=>curve(start+(end-start)*u))+'" stroke="#07716b" stroke-width="3.5" fill="none"/>'
  svg+='<path d="M'+X(i.x)+' '+Y(i.y)+'m-7 0h14m-7 -7v14" stroke="#152c3a" stroke-width="3"/>'
  if(active){
    const [px,py]=xy(curve(age))
    svg+=circle(px,py)
    const rightSide=px<(left+right)/2
    if(w>325) svg+=text(px+(rightSide?12:-12),py+(py<top+18?19:-9),fmt(age,end-start<1?6:2)+' Ma',rightSide?'start':'end','class="probeLabel"')
  }
  $('plot').innerHTML=svg
  $('plot').onclick=e=>{
    const px=clamp(e.clientX-$('plot').getBoundingClientRect().left,left,right)
    const x=a+(px-left)/(right-left)*(b-a)
    setAge(clamp(Math.log1p(Math.max(0,x))/.00098485,start,end))
  }
}
function bands(){
  const pct=t=>100*(t-start)/(end-start)+'%'
  const endpoint=(t,n)=>'<button data-t="'+t+'" title="'+t+' Ma">'+fmt(t,n)+'</button>'
  const rows=[['possible',tr('At least one ρ','至少一个 ρ')],['guaranteed',tr('Every ρ','所有 ρ')],['fixed',tr('Selected ρ','选定的 ρ')]]
  $('bands').innerHTML=rows.map(([key,label])=>{
    const arcs=result[key]
    const spans=arcs.map(([l,r])=>'<b style="left:'+pct(l)+';width:'+pct(start+r-l)+'"></b>').join('')
    const values=arcs.map(([l,r])=>{
      if(l===r)return endpoint(l,12)
      const digits=clamp(2-Math.floor(Math.log10(r-l)),5,14)
      return endpoint(l,digits)+' – '+endpoint(r,digits)
    }).join('<br>')||tr('None','无')
    return '<div class="band"><span>'+label+'</span><div aria-hidden="true" class="track">'+spans+'<i></i></div><div class="endpoints">'+values+'</div></div>'
  }).join('')
}
function setAge(t){
  $('age').value=t
  inspect()
}
function inspect(keep=true){
  const t=Number($('age').value)
  const valid=!!$('age').value&&t>=0&&t<=4600
  $('download').disabled=!valid
  if(valid&&(t<start||t>end)){
    frame(t)
    keep=false
  }
  if(!keep)bands()
  draw()
  document.querySelectorAll('.track i').forEach(el=>{
    el.hidden=!valid
    el.style.left=100*(t-start)/(end-start)+'%'
  })
  const el=$('reading')
  if(!valid){
    el.className='bad'
    el.textContent=tr('Enter an age from 0 to 4600 Ma.','请输入 0 到 4600 Ma 之间的年龄。')
    return
  }
  $('slider').value=t
  const {allowed,q}=probe(result.input,t)
  el.className=allowed?'':'bad'
  el.innerHTML='<strong>'+(allowed?tr('Compatible ρ at this age: ','此年龄相容的 ρ 范围为 ')+allowed.map(r=>fmt(r,clamp(2-Math.floor(Math.log10(allowed[1]-allowed[0])),6,15))).join(' – '):tr('No ρ in this range fits the probe age.','此范围内没有与探查年龄相容的 ρ。'))+'</strong>'+
    tr('Selected ρ gives D² = ','选定 ρ 对应 D² = ')+Number(q.toPrecision(6))+tr(' · cutoff ',' · 临界值 ')+fmt(result.threshold,6)
}
cases.forEach((c,i)=>$('preset').add(new Option(c.en,i)))
$('lang').onclick=()=>{zh=!zh;language();update()}
$('preset').onchange=$('reset').onclick=preset
keys.forEach(key=>$(key).oninput=()=>update(['x','sx','y','sy'].includes(key)))
$('age').oninput=()=>{frame();inspect(false)}
$('slider').oninput=e=>setAge(fmt(Number(e.target.value),10))
$('correlation').oninput=e=>{
  $('rho').value=clamp(Number(fmt(Number(e.target.value),6)),Number(e.target.min),Number(e.target.max))
  update()
}
$('bands').onclick=e=>{if(e.target.dataset.t)setAge(Number(e.target.dataset.t))}
$('download').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(record(result.input,Number($('age').value)),null,2)+'\n'],{type:'application/json'}))
  a.download='concordarc.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
language()
preset()
new ResizeObserver(draw).observe($('plot'))
