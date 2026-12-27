// Browser-only safety fallback; no microphone, network requests, CRM, or persistence.
import {receptionTurn} from './knowledge/reception.js'
const $=id=>document.getElementById(id)
let history=[],state={}
const initial={hi:'नमस्ते! मैं आरोही हूँ। एडमिशन से जुड़ा सवाल पूछिए।',en:'Hello! I’m Aarohi. Ask me about school admissions.',hinglish:'Namaste! Main Aarohi hoon. Admission se juda sawaal poochiye.'}
function render(){
 const nodes=(history.length?history:[{role:'model',text:initial[$('language').value]}]).map(t=>{const p=document.createElement('p');p.className=t.role;p.textContent=t.text;return p})
 $('messages').replaceChildren(...nodes);$('messages').scrollTop=$('messages').scrollHeight
}
function reset(){history=[];state={};$('notice').textContent='';render()}
function answer(value){
 const text=String(value||'').trim()
 if(!text||text.length>800||/@|(?:\d[ .-]*){7}/.test(text)){$('notice').textContent='Use fictional questions only. Do not enter email, phone numbers or personal information.';return}
 const language=$('language').value
 history=[...history,{role:'user',text}].slice(-19)
 const turn=receptionTurn(history,language,state)
 history.push({role:'model',text:turn.reply,topic:turn.state.topic})
 state=turn.state
 $('notice').textContent=turn.action?'This backup cannot book visits or create CRM records. Open the live demo to continue.':''
 $('question').value='';render()
}
$('offline').onclick=()=>{$('welcome').hidden=true;$('backup').hidden=false;reset();window.scrollTo({top:0})}
$('back').onclick=()=>{$('backup').hidden=true;$('welcome').hidden=false;reset();window.scrollTo({top:0})}
$('clear').onclick=reset;$('language').onchange=reset
$('form').onsubmit=e=>{e.preventDefault();answer($('question').value)}
for(const el of document.querySelectorAll('[data-question]'))el.onclick=()=>answer(el.dataset.question)
