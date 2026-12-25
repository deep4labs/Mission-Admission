export function calculateROI(input){
 const limits={enquiries:1e6,missed:100,recovery:100,duration:240,salary:1e8,workHours:744,conversion:100,fee:1e8,margin:100,cost:1e8,setup:1e8,capacity:1e6};
 for(const [k,max] of Object.entries(limits))if(typeof input[k]!=='number'||!Number.isFinite(input[k])||input[k]<0||input[k]>max)throw Error('Invalid '+k);
 const recovered=input.enquiries*input.missed/100*input.recovery/100;
 const additional=Math.min(input.capacity,recovered*input.conversion/100);
 const annualRevenue=additional*input.fee;
 const annualContribution=annualRevenue*input.margin/100;
 const staffHoursSaved=Math.min(input.workHours,input.enquiries*(1-input.missed/100)*input.duration/60);
 const staffCapacityValue=input.workHours>0?input.salary*staffHoursSaved/input.workHours:0;
 // Time-value is informational only, never booked as cash savings or added to benefit.
 const avoidableOperatingExpenses=0;
 const totalOperatingCost=input.cost+input.setup/12;
 const monthlyContribution=annualContribution/12;
 const netMonthly=monthlyContribution-totalOperatingCost+avoidableOperatingExpenses;
 const breakEvenMonths=monthlyContribution>input.cost?input.setup/(monthlyContribution-input.cost):null;
 return {recovered,additional,annualRevenue,annualContribution,staffHoursSaved,staffCapacityValue,avoidableOperatingExpenses,totalOperatingCost,netMonthly,roi:totalOperatingCost>0?netMonthly/totalOperatingCost*100:null,breakEvenMonths,monthlyContribution};
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id),form=$('roiForm');
 const keys=['enquiries','missed','recovery','duration','salary','workHours','conversion','fee','margin','cost','setup','capacity'];
 const presets={conservative:{missed:10,recovery:25,conversion:5,margin:25,cost:7000,setup:20000},expected:{missed:15,recovery:50,conversion:10,margin:35,cost:5000,setup:15000},optimistic:{missed:25,recovery:75,conversion:15,margin:45,cost:4000,setup:10000}};
 const defaults=()=>({enquiries:200,missed:15,recovery:50,duration:8,salary:20000,workHours:176,conversion:10,fee:40000,margin:35,cost:5000,setup:15000,capacity:20});
 const read=()=>Object.fromEntries(keys.map(k=>[k,$('roi'+k[0].toUpperCase()+k.slice(1)).valueAsNumber]));
 const set=v=>keys.forEach(k=>$('roi'+k[0].toUpperCase()+k.slice(1)).value=v[k]);
 const fmt=(v,money=false)=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:1,...(money?{style:'currency',currency:'INR',maximumFractionDigits:0}:{})}).format(v);
 function calc(s){const a=read(),b={...a,...presets[s]};return calculateROI(b)}
 function render(){
  const target=$('roiResults');target.replaceChildren();
  try{const a=read(),r=calculateROI(a),items=[['Estimated recovered enquiries',fmt(r.recovered),'per month'],['Estimated additional admissions',fmt(r.additional),'per month; capacity capped'],['Incremental annual fee revenue',fmt(r.annualRevenue,true),'projection—not actual earnings'],['Incremental annual contribution',fmt(r.annualContribution,true),'after contribution margin'],['Staff hours saved',fmt(r.staffHoursSaved),'monthly capacity estimate'],['Staff capacity value',fmt(r.staffCapacityValue,true),'informational; not cash savings'],['Avoidable operating expenses',fmt(r.avoidableOperatingExpenses,true),'only verified avoidable costs; default ₹0'],['Total operating cost',fmt(r.totalOperatingCost,true),'monthly AI cost + setup amortized 12 months'],['Net financial benefit',fmt(r.netMonthly,true),'monthly contribution less cost'],['ROI',r.roi===null?'N/A · zero operating cost':fmt(r.roi)+'%','monthly equivalent'],['Break-even period',r.breakEvenMonths===null?'Not reached':fmt(r.breakEvenMonths)+' months','setup / (monthly contribution − monthly AI cost)']];
   for(const [label,value,note] of items){const card=document.createElement('div');card.className='performance-stat';const strong=document.createElement('strong'),span=document.createElement('span');strong.textContent=value;span.textContent=label+' · '+note;card.append(strong,span);target.append(card)}
   const chart=$('roiChart');chart.replaceChildren();for(const [name,value] of [['Monthly contribution',r.monthlyContribution],['Monthly AI cost',a.cost],['Setup amortized / month',a.setup/12],['Net benefit',Math.max(0,r.netMonthly)]]){const row=document.createElement('div');row.className='analytics-bar-row';const label=document.createElement('span');label.textContent=name;const track=document.createElement('div');track.className='analytics-bar-track';const fill=document.createElement('div');fill.className='analytics-bar-fill';fill.style.width=Math.min(100,value/Math.max(1,r.monthlyContribution,a.cost,a.setup/12)*100)+'%';track.append(fill);const num=document.createElement('strong');num.textContent=fmt(value,true);row.append(label,track,num);chart.append(row)}
   const sc=$('roiScenarios');sc.replaceChildren();const t=document.createElement('table');t.className='analytics-table';const rows=[['Scenario','Admissions/mo','Annual contribution','Monthly net','ROI']];for(const s of ['conservative','expected','optimistic']){const z=calculateROI({...a,...presets[s]});rows.push([s,fmt(z.additional),fmt(z.annualContribution,true),fmt(z.netMonthly,true),z.roi===null?'N/A':fmt(z.roi)+'%'])}for(const vals of rows){const tr=document.createElement('tr');for(const v of vals){const td=document.createElement('td');td.textContent=v;tr.append(td)}t.append(tr)}sc.append(t);
   $('roiAssumptions').textContent='Projection only. Revenue = estimated additional admissions × annual fee. Contribution applies margin once. Monthly net compares 1/12 annual contribution against monthly AI expense plus setup amortized over 12 months. Break-even uses unamortized setup divided by monthly contribution less monthly AI expense. Staff time value is shown separately and never counted as cash benefit. Zero working hours safely yields zero capacity value. CRM metrics are not used as actual earnings.';
  }catch(e){target.textContent='Please enter valid non-negative assumptions within each input limit.';$('roiAssumptions').textContent=e.message}
 }
 form.addEventListener('input',render);form.addEventListener('submit',e=>e.preventDefault());
 $('roiScenario').addEventListener('change',e=>{if(e.target.value!=='custom'){set({...read(),...presets[e.target.value]});render()}});
 $('roiReset').addEventListener('click',()=>{set(defaults());$('roiScenario').value='expected';render()});
 $('roiPrint').addEventListener('click',()=>window.print());render();
}
