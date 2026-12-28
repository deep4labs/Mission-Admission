import {receptionTurn} from './knowledge/reception.js?v=30'
const $=id=>document.getElementById(id)
const strings={
  brand:['अGyan360 का काल्पनिक डेमो','A fictional demo by अGyan360','अGyan360 ka fictional demo'],
  kicker:['एडमिशन और रिसेप्शन','Admissions & reception','Admission aur reception'],
  welcome:['Sunrise Demo School में आपका स्वागत है','Welcome to Sunrise Demo School','Sunrise Demo School mein aapka swagat hai'],
  name:['आरोही','Aarohi','Aarohi'],
  subtitle:['यहाँ लिखित जवाब स्कूल के FAQ से मिलते हैं।','Text answers here use school FAQs.','Yahan text replies school FAQs se aate hain.'],
  clear:['चैट साफ करें','Clear chat','Chat saaf karein'],
  greeting:['नमस्ते! मैं आरोही हूँ। एडमिशन, फीस या स्कूल की बस के बारे में क्या जानना चाहेंगे?','Hello! I’m Aarohi. What would you like to know about admissions, fees or transport?','Namaste! Main Aarohi hoon. Admission, fees ya school bus ke baare mein kya jaanna chahenge?'],
  admission:['एडमिशन','Admissions','Admission'],fees:['फीस','Fees','Fees'],documents:['दस्तावेज़','Documents','Documents'],bus:['बस','Bus','Bus'],
  admissionQ:['एडमिशन कैसे होगा?','How do I apply for admission?','Admission kaise hoga?'],
  feesQ:['फीस कितनी है?','What are the school fees?','Fees kitni hai?'],
  documentsQ:['एडमिशन के लिए कौन से दस्तावेज़ चाहिए?','Which documents are needed for admission?','Admission ke liye kaun se documents chahiye?'],
  busQ:['क्या स्कूल बस की सुविधा है?','Is school transport available?','School bus ki suvidha hai?'],
  question:['अपना सवाल लिखें','Type your question','Apna sawaal likhein'],
  send:['भेजें','Send','Bhejein'],language:['भाषा चुनें','Choose language','Bhasha chunein'],log:['बातचीत','Conversation','Baatcheet'],
  gemini:['आरोही से बात करें · Gemini Live ↗','Talk to Aarohi · Gemini Live ↗','Aarohi se baat karein · Gemini Live ↗'],
  access:['नई विंडो में पायलट कोड और सहमति चाहिए। चैट वहाँ नहीं जाएगी।','Opens separately. Pilot code and consent required. Chat stays here.','Nayi window mein pilot code aur consent chahiye. Chat yahin rahegi.'],
  talk:['फोन से FAQ पूछें','Ask FAQs by device voice','Device voice se FAQ poochhein'],
  close:['आवाज़ बंद करें','Close voice controls','Voice band karein'],
  consent:['मैं डिवाइस की आवाज़ सेवा के लिए माइक की अनुमति देता/देती हूँ। ब्राउज़र ऑडियो बाहर भेज सकता है। सिर्फ काल्पनिक सवाल पूछें।','I agree to use my microphone for device voice. The browser may send audio to its speech service. Use fictional questions only.','Main device voice ke liye mic ki permission deta/deti hoon. Browser audio apni speech service ko bhej sakta hai. Sirf fictional sawaal poochhein.'],
  start:['बोलें','Speak','Bolein'],repeat:['जवाब सुनें','Hear reply','Jawab sunein'],stop:['रोकें','Stop','Rokein'],
  listening:['सुन रही हूँ…','Listening…','Sun rahi hoon…'],speaking:['बोल रही हूँ…','Speaking…','Bol rahi hoon…'],
  unavailable:['यहाँ माइक की सुविधा नहीं है। सवाल लिखें या नीचे लाइव डेमो खोलें।','Voice input is unavailable here. Type a question or open the live demo below.','Mic yahan available nahi hai. Sawaal likhein ya neeche live demo kholein.'],
  blocked:['माइक की अनुमति नहीं मिली। ब्राउज़र सेटिंग देखें या सवाल लिखें।','Microphone permission denied. Check browser settings or type a question.','Mic ki permission nahi mili. Browser settings dekhein ya sawaal likhein.'],
  retry:['आवाज़ साफ नहीं मिली। फिर बोलें या सवाल लिखें।','I couldn’t hear that clearly. Try again or type your question.','Awaaz saaf nahi mili. Phir bolein ya sawaal likhein.'],
  noSound:['इस डिवाइस पर आवाज़ नहीं चल सकी। जवाब स्क्रीन पर है।','Audio playback is unavailable. The answer is on screen.','Audio nahi chal saka. Jawab screen par hai.'],
  privacy:['डेमो में असली नाम, फोन नंबर या बच्चे की जानकारी न दें।','Keep real names, phone numbers and student details out of the demo.','Demo mein asli naam, phone number ya bachche ki jaankari na dein.'],
  full:['Gemini Live, एडमिशन फॉर्म और स्कूल विज़िट','Gemini Live, admission enquiries & campus visits','Gemini Live, admission form aur school visit'],
  detail:['अलग डेमो खुलेगा। सर्वर शुरू होने में थोड़ा समय लग सकता है। Gemini Live के लिए पायलट कोड ज़रूरी है।','The full demo opens in a new tab. The server may take a moment to start. Gemini Live requires a pilot code.','Alag demo khulega. Server shuru hone mein thoda waqt lag sakta hai. Gemini Live ke liye pilot code chahiye.'],
  live:['लाइव डेमो खोलें','Open live demo','Live demo kholein'],
  next:['फॉर्म और बुकिंग के लिए नीचे लाइव डेमो खोलें।','Open the live demo below for forms and bookings.','Form aur booking ke liye neeche live demo kholein.'],
  footer:['अGyan360 · यहाँ बातचीत इसी पेज तक रहती है। कोई रिकॉर्ड या बुकिंग सेव नहीं होती।','अGyan360 · Chat stays on this page. No records or bookings are saved here.','अGyan360 · Chat isi page par rehti hai. Yahan koi record ya booking save nahi hoti.']
}
const tr=k=>strings[k][{hi:0,en:1,hinglish:2}[$('language').value]]
const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition
const speaker=window.speechSynthesis
let history=[],state={},recognition=null,utterance=null,version=0,timeout
function notice(key){$('notice').textContent=key?tr(key):''}
function render(){
  const rows=history.length?history:[{role:'model',text:tr('greeting')}]
  $('messages').replaceChildren(...rows.map(row=>{
    const p=document.createElement('p')
    p.className=row.role;p.textContent=row.text
    return p
  }))
  $('messages').scrollTop=$('messages').scrollHeight
}
function stop(){
  version++
  clearTimeout(timeout)
  const r=recognition
  recognition=null
  if(r)try{r.abort()}catch{}
  if(utterance)speaker?.cancel()
  utterance=null
  notice()
}
function speak(){
  stop()
  if(!speaker||!window.SpeechSynthesisUtterance)return notice('noSound')
  const generation=version
  const msg=history.at(-1)?.text||tr('greeting')
  const u=utterance=new SpeechSynthesisUtterance(msg)
  u.lang=$('language').value==='hi'?'hi-IN':'en-IN'
  const choices=speaker.getVoices().filter(v=>v.lang?.replace('_','-')===u.lang)
  u.voice=choices.find(v=>/swara|lekha|heera|aditi|veena|female/i.test(v.name))||choices[0]||null
  u.rate=.95
  u.onend=()=>{if(version===generation){utterance=null;notice()}}
  u.onerror=()=>{if(version===generation){utterance=null;notice('noSound')}}
  notice('speaking')
  try{speaker.speak(u)}catch{notice('noSound')}
}
function answer(value,readAloud=false){
  stop()
  const text=String(value||'').trim()
  if(!text||text.length>800||/@|(?:\p{Nd}[ .()-]*){7}/u.test(text)){notice('privacy');return}
  const turns=[...history,{role:'user',text}].slice(-19)
  try{
    const turn=receptionTurn(turns,$('language').value,state)
    history=[...turns,{role:'model',text:turn.reply,topic:turn.state.topic}]
    state=turn.state
    $('question').value=''
    render()
    if(readAloud)speak()
    else if(turn.action||/फॉर्म|booking|\bform\b/i.test(turn.reply))notice('next')
  }catch{notice('retry')}
}
function listen(){
  stop()
  if(!Recognition)return notice('unavailable')
  if(document.hidden||$('voice').hidden||!$('consent').checked)return
  const generation=version
  try{
    const r=recognition=new Recognition()
    r.lang=$('language').value==='en'?'en-IN':'hi-IN'
    r.continuous=false;r.interimResults=false;r.maxAlternatives=1
    r.onresult=e=>{
      if(version!==generation||!$('consent').checked||document.hidden)return
      const last=e.results[e.results.length-1]
      if(!last?.isFinal)return
      const {transcript,confidence}=last[0]
      stop()
      if(!transcript?.trim()||(confidence>0&&confidence<.42))return notice('retry')
      answer(transcript,true)
    }
    r.onerror=e=>{if(version===generation){stop();notice(['not-allowed','service-not-allowed'].includes(e.error)?'blocked':'retry')}}
    r.onend=()=>{if(version===generation){recognition=null;stop();notice('retry')}}
    notice('listening')
    timeout=setTimeout(()=>{if(version===generation){stop();notice('retry')}},20000)
    r.start()
  }catch{stop();notice('unavailable')}
}
function voice(open){
  stop()
  $('voice').hidden=!open
  $('talk').setAttribute('aria-expanded',String(open))
  $('talk').querySelector('span').textContent=tr(open?'close':'talk')
  $('consent').checked=false
  $('consent').disabled=!Recognition
  $('start').disabled=true
  if(open&&!Recognition)notice('unavailable')
}
function translate(){
  voice(false)
  document.documentElement.lang=$('language').value==='hinglish'?'hi-Latn':$('language').value
  for(const element of document.querySelectorAll('[data-t]'))element.textContent=tr(element.dataset.t)
  $('question').placeholder=tr('question')+'…'
  $('question').setAttribute('aria-label',tr('question'))
  $('language').setAttribute('aria-label',tr('language'))
  $('messages').setAttribute('aria-label',tr('log'))
  render()
}
$('gemini').onclick=()=>voice(false)
$('form').onsubmit=e=>{e.preventDefault();answer($('question').value)}
for(const button of document.querySelectorAll('[data-topic]'))button.onclick=()=>answer(tr(button.dataset.topic+'Q'))
$('language').onchange=translate
$('clear').onclick=()=>{voice(false);history=[];state={};$('question').value='';render()}
$('talk').onclick=()=>{voice($('voice').hidden);if(!$('voice').hidden)$('voice').scrollIntoView({block:'nearest'})}
$('consent').onchange=()=>{stop();$('start').disabled=!Recognition||!$('consent').checked}
$('start').onclick=listen
$('stop').onclick=stop
$('repeat').onclick=speak
document.addEventListener('visibilitychange',()=>{if(document.hidden)voice(false)})
window.addEventListener('pagehide',()=>{$('clear').click()})
translate()
