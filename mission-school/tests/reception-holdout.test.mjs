import test from 'node:test'
import assert from 'node:assert/strict'
import {receptionTurn} from '../packages/school-knowledge/reception.mjs'
import {apply,initial} from '../apps/api/flow.mjs'
const run=(lang,...qs)=>{let h=[],s={},r;for(const q of qs){h.push({role:'user',text:q});r=receptionTurn(h,lang,s);s=r.state;h.push({role:'model',text:r.reply,topic:s.topic})}return r}
test('older and younger Hindi children are understood separately',()=>{
 const r=run('hi','मेरा एक बेटा और एक बेटी है','बड़े वाले की कक्षा पाँचवीं','छोटी बेटी की दूसरी','बड़े वाले की फीस')
 assert.deepEqual(r.state.children.map(x=>x.grade),['Class 5','Class 2']);assert.equal(r.state.grade,'Class 5');assert.match(r.reply,/कक्षा 5/)
})
test('unsupported correction never repeats or silently uses the old class',()=>{
 const r=run('en','Class 5 admission','Class 9 instead');assert.equal(r.state.grade,null);assert.match(r.reply,/Class 9 is not included/);assert.doesNotMatch(r.reply,/Got it, Class 5/)
})
test('guardian cancels booking without invoking a new action',()=>{
 const r=run('en','Class 5 admission','book a visit','do not book anything');assert.equal(r.action,null);assert.match(r.reply,/won’t make a new request/)
})
test('return to previous topic rather than confuse a reference',()=>{
 const r=run('hi','स्कूल का फोन नंबर','फीस कितनी है','पहले वाली जानकारी');assert.equal(r.kind,'contact');assert.match(r.reply,/फोन/)
})
test('referral to human without claims of real transfer',()=>{
 const r=run('hi','अभी सिर्फ जानकारी चाहिए','मुझे किसी इंसान से बात करनी है');assert.equal(r.action,'counsellor');assert.match(r.reply,/नहीं हुआ/)
})
test('three Hindi questions without punctuation',()=>{
 const r=run('hi','नमस्ते','फीस और बस और ड्रेस बताओ');assert.match(r.reply,/फीस.*बस सेवा.*यूनिफॉर्म/);assert.equal(r.knowledge.length,3)
})
test('a name offered in conversation is not repeated or stored in structured state',()=>{
 const r=run('en','Class 5 admission','my name is Private Person');assert.equal(r.kind,'privacy');assert.doesNotMatch(JSON.stringify(r),/Private Person/)
})
test('consented synthetic complaint + correction preserve opt-out, original creation time and no arbitrary personal payload',()=>{
 const db=initial(),b={session_id:crypto.randomUUID(),parent:'Mira Demo',grade:'Class 5',session:'2027–28',language:'hi',intent:'complaint',complaintCategory:'transport',channel:'email',consent:true,complaintText:'SHOULD NOT STORE'}
 assert.throws(()=>apply(db,'intake',{...b,complaintCategory:'unbounded text'}))
 const {id}=apply(db,'intake',b);assert.equal(db.leads[0].complaint_category,'transport');const created=db.leads[0].created_at;assert.doesNotMatch(JSON.stringify(db),/SHOULD NOT STORE/)
 apply(db,'optout',{id,session_id:b.session_id})
 assert.throws(()=>apply(db,'update',{...b,id,grade:'Class 4',consent:false}),{code:403})
 assert.throws(()=>apply(db,'update',{...b,id,grade:'Class 4',session_id:crypto.randomUUID()}),{code:404})
 apply(db,'update',{...b,id,grade:'Class 4',intent:'followup',session:'2028–29'})
 assert.equal(db.leads[0].grade_interest,'Class 4');assert.equal(db.leads[0].intent,'followup');assert.equal(db.leads[0].preferred_contact_channel,'none');assert.equal(db.leads[0].next_followup_at,null);assert.equal(db.leads[0].created_at,created);assert.equal(db.leads[0].complaint_category,null)
})
