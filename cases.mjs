// Numeric observations only, from CNP13F in Masquelin et al. (2021),
// Table I, doi:10.1016/j.dib.2021.107179. Correlations are scenarios.
const spot=(id,x,sx,y,sy)=>({en:"CNP13F · "+id,zh:"CNP13F · "+id,real:true,
  input:{x,sx,y,sy,low:0,high:.95,rho:.5,level:95}})
// Fixed decimals for reproducibility across math libraries. The synthetic
// ellipse follows the chord from 800 to 3100 Ma, scaled to 3.6 sigma.
const x=10.689128507111567,sx=5.272443518502239,y=.3748191915576304,sy=.13482784072838186
export const cases=[
  spot("30.1",23.788,.357,.647,.007),
  {en:"Two arcs · synthetic",zh:"双段交集 · 合成",real:false,
    input:{x,sx,y,sy,low:.98,high:.999,rho:.997,level:95}},
  {en:"Between grid points · synthetic",zh:"网格之间 · 合成",real:false,
    input:{x:5.576326998060374,sx:.00012,y:.3453696476348872,sy:.000005,
      low:-.9,high:.9,rho:0,level:95}},
  spot("12.1",24.380,.471,.652,.006),
  spot("34.1",22.683,.601,.649,.008)
]
