import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {receptionTurn} from '../packages/school-knowledge/reception.mjs'
const html=readFileSync('apps/web/index.html','utf8')
const parent=html.slice(html.indexOf('<div id="reception">'),html.indexOf('<div id="booking"'))
test('approved parent hierarchy has one primary mic, early language/input and exactly four primary shortcuts',()=>{
 const ordered=['id="language"','id="mic"','id="micConsentPanel"','id="question"','id="chips"','id="log"','id="parentSettings"']
 let last=-1
 for(const id of ordered){const pos=parent.indexOf(id);assert.ok(pos>last,id);last=pos}
 assert.match(parent,/id="mic"[^>]*aria-pressed="false"[^>]*>/)
 assert.match(parent,/id="micLabel">आरोही से बात करें<\/span>/)
 const chips=parent.match(/<div id="chips">([\s\S]*?)<\/div>/)[1]
 const questions=[...chips.matchAll(/data-question="([^"]+)">([^<]+)<\/button>/g)].map(m=>[m[1],m[2]])
 assert.deepEqual(questions,[['Admission process','एडमिशन'],['Fees?','फीस'],['bus route','बस'],['School visit','स्कूल विजिट']])
 assert.match(parent,/id="language"[^>]*>[\s\S]*?value="hi"[^>]*>हिन्दी<\/option>[\s\S]*?value="hinglish"[^>]*>Hinglish<\/option>[\s\S]*?value="en"[^>]*>English<\/option>/)
 assert.match(parent,/id="micConsentPanel"[^>]*hidden/)
 for(const id of ['voiceConsent','continuousConsent','ai','syntheticAdult','memory']){
  const tag=parent.match(new RegExp('<input[^>]*id="'+id+'"[^>]*>'))?.[0]
  assert.ok(tag,id)
  assert.doesNotMatch(tag,/\bchecked(?:\s|=|>)/,id+' must default off')
 }
 for(const id of ['resumeVoice','stop','repeat','mute','speechRate','continuousConsent','voiceLab','moreTopics','ai','syntheticAdult','bookFromReception']){
  assert.ok(parent.indexOf('id="'+id+'"')>parent.indexOf('id="parentSettings"'),id)
 }
 assert.match(html,/id="erase"/);assert.match(html,/id="optout"/)
})
test('four primary shortcut questions route through existing reception logic in all three languages',()=>{
 const topics=[['Admission process','admission',null],['Fees?','fees',null],['bus route','transport',null],['School visit','visit','visit']]
 for(const lang of ['hi','hinglish','en'])for(const [q,kind,action] of topics){
  const response=receptionTurn([{role:'user',text:q}],lang,{})
  assert.equal(response.kind,kind,lang+' '+q)
  assert.equal(response.action,action,lang+' '+q)
  assert.ok(response.reply.trim(),lang+' '+q)
  if(kind==='fees'||kind==='transport')assert.match(response.reply,/सत्यापित नहीं|verified nahi|unverified/i,lang+' '+q)
 }
})
