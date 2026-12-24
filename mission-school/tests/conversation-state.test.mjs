import test from 'node:test'
import assert from 'node:assert/strict'
import {deriveConversationState} from '../packages/school-knowledge/conversation-state.mjs'

const turns=(...items)=>items.flatMap((text,i)=>i?[{role:'model',text:'ठीक है।'},{role:'user',text}]:[{role:'user',text}])

test('Hindi class admission, then fees follow-up preserves class and topic',()=>{
 const d=deriveConversationState(turns('कक्षा 5 में दाखिला चाहिए','कक्षा 5 समझ गई।','fees?'),'hi')
 assert.equal(d.state.grade,'Class 5')
 assert.equal(d.state.intent,'admission')
 assert.equal(d.state.topic,'fees')
})

test('Hinglish and punctuation-free incomplete visit phrase preserve admission context',()=>{
 const d=deriveConversationState(turns('class 5 me admission chahiye','school visit'),'hinglish')
 assert.equal(d.state.grade,'Class 5')
 assert.equal(d.state.intent,'visit')
 assert.equal(d.action,'visit')
})

test('Devanagari digits and Roman grade labels are understood',()=>{
 assert.equal(deriveConversationState(turns('क्लास ५ में एडमिशन'),'hi').state.grade,'Class 5')
 assert.equal(deriveConversationState(turns('admission for class V'),'en').state.grade,'Class 5')
})

test('misspelled fees and contextual “और कितनी?” remain on fee topic',()=>{
 const first=deriveConversationState(turns('class 5 admission','feez?'),'hi')
 assert.equal(first.state.topic,'fees')
 const next=deriveConversationState(turns('class 5 admission','fees include what?','model reply','और कितनी?'),'hi',first.state)
 assert.equal(next.state.topic,'fees')
 assert.equal(next.state.grade,'Class 5')
})

test('year correction replaces the earlier year and validates configured sessions',()=>{
 const d=deriveConversationState(turns('कक्षा 5 admission','2025','2027–28'),'hi')
 assert.equal(d.state.academicYear,'2027–28')
 assert.equal(d.sessionValid,true)
 assert.equal(d.clarification,null)
})

test('past academic year asks a natural clarification, without treating it as current',()=>{
 const d=deriveConversationState(turns('कक्षा 5 में दाखिला','2025'),'hi')
 assert.equal(d.state.academicYear,'2025–26')
 assert.equal(d.sessionPast,true)
 assert.equal(d.clarification,'past-session')
})

test('correction from class 5 to class 6 updates the structured state',()=>{
 const d=deriveConversationState(turns('कक्षा 5 में दाखिला','माफ़ कीजिए, कक्षा 6'),'hi')
 assert.equal(d.state.grade,'Class 6')
})

test('visit intent and known grade survive fees follow-up without resetting intent',()=>{
 const d=deriveConversationState(turns('Class 5 admission','school visit','fees?'),'en')
 assert.equal(d.state.grade,'Class 5')
 assert.equal(d.state.intent,'visit')
 assert.equal(d.state.topic,'fees')
 assert.equal(d.action,null)
})

test('language preference is explicit and never inferred from script alone',()=>{
 assert.equal(deriveConversationState(turns('fees?'),'hi').state.language,'hi')
 assert.equal(deriveConversationState(turns('फीस?'),'en').state.language,'en')
})
