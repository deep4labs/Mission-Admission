import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {receptionTurn} from '../packages/school-knowledge/reception.mjs'
import '../apps/web/visit-dialogue.js'
test('transfer sequence retains class, acknowledges current session, TC and process; no invented appointment',()=>{
 let history=[],state={}
 const turns=[
 ['My son needs admission in Class 8 mid-session transfer',/Class 8.*transfer.*confirmation/],
 ['Current academic session',/not verified.*2027–28/],
 ['What about transfer certificate or TC?',/transfer certificate.*Confirm/],
 ['What is the admission process?',/sample process/],
 ['Can I meet the principal on Monday at 11?',/different from a campus visit.*No principal appointment/],
 ['Would you like to join me for dinner?',/Thank you.*can’t join/]]
 for(const [text,match] of turns){history.push({role:'user',text});const r=receptionTurn(history,'en',state);state=r.state;history.push({role:'model',text:r.reply,topic:state.topic});assert.match(r.reply,match);assert.equal(state.grade,'Class 8');assert.equal(r.action,null)}
})
test('Hindi/Hinglish current session and principal appointment remain informational',()=>{
 for(const [lang,text,match] of [['hi','कक्षा 8 सत्र के बीच स्कूल बदलना है',/ट्रांसफर एडमिशन/],['hinglish','Abhi ka session',/verified nahi/],['hi','सोमवार 11 बजे प्रिंसिपल से मिलना है',/अपॉइंटमेंट बुक नहीं/],['hinglish','Mere saath dinner',/personal dinner mein nahi/]]){const r=receptionTurn([{role:'user',text}],lang);assert.match(r.reply,match);assert.equal(r.action,null)}
})
test('principal scheduling never starts or advances visit booking and never calls API',async()=>{
 let calls=0;const storage={};const sid=randomUUID()
 const flow=globalThis.aarohiCreateVisitDialogue(async()=>{calls++;return {booking:null}},storage,()=>sid,()=> 'en',randomUUID)
 assert.equal(await flow.handle('Book a school appointment with the principal next Monday'),null);assert.equal(calls,0)
 await flow.handle('Book a school visit');assert.equal(calls,1)
 assert.equal(await flow.handle('Book a school visit with the principal Monday'),null);assert.equal(calls,1);assert.equal(storage.aarohiVisitDraft,undefined)
})
