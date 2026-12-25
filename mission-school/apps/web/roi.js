export function calculateROI(input){
 const limits={enquiries:1000000,duration:240,salary:100000000,missed:100,conversion:100,fee:100000000,cost:100000000,coverage:100,recovery:100}
 for(const [key,max] of Object.entries(limits))if(typeof input[key]!=='number'||!Number.isFinite(input[key])||input[key]<0||input[key]>max)throw Error('Invalid '+key)
 const {enquiries,duration,salary,missed,conversion,fee,cost,coverage,recovery}=input
 const hours=Math.min(176,enquiries*(1-missed/100)*coverage/100*duration/60)
 const recovered=enquiries*missed/100*recovery/100
 const additional=recovered*conversion/100
 const annualRevenue=additional*fee
 const monthlyRevenue=annualRevenue/12
 const net=monthlyRevenue-cost
 return {hours,recovered,additional,annualRevenue,monthlyRevenue,net,roi:cost>0?net/cost*100:null,timeValue:salary*hours/176}
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id),form=$('roiForm')
 const format=(v,money=false)=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:1,...(money?{style:'currency',currency:'INR'}:{})}).format(v)
 function render(){
  const target=$('roiResults');target.replaceChildren()
  try{
   const keys=['enquiries','duration','salary','missed','conversion','fee','cost','coverage','recovery']
   const inputs=Object.fromEntries(keys.map(k=>[k,$('roi'+k[0].toUpperCase()+k.slice(1)).valueAsNumber]))
   const r=calculateROI(inputs)
   for(const [label,v] of [['Staff hours saved / month',format(r.hours)],['Estimated recovered enquiries / month',format(r.recovered)],['Potential additional admissions / month',format(r.additional)],['Annual fees from one month’s additional admissions',format(r.annualRevenue,true)],['Monthly-equivalent incremental revenue',format(r.monthlyRevenue,true)],['Monthly-equivalent net benefit',format(r.net,true)],['ROI (monthly equivalent)',r.roi===null?'N/A · zero cost':format(r.roi)+'%'],['Staff time value (not cash saving)',format(r.timeValue,true)]]){
    const card=document.createElement('div'),n=document.createElement('strong'),s=document.createElement('span')
    card.className='performance-stat';n.textContent=v;s.textContent=label;card.append(n,s);target.append(card)
   }
  }catch{target.textContent='Enter valid non-negative numbers within the displayed limits.'}
 }
 form.addEventListener('input',render);form.addEventListener('submit',e=>e.preventDefault());render()
}
