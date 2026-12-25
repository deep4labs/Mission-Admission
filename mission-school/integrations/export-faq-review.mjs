// Export the current review catalogue without any CRM or personal data.
// node integrations/export-faq-review.mjs > faq-review.csv
import {faqEntries} from '../packages/school-knowledge/knowledge.mjs'
const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"'
const header=['ID','School','Topic','Approval','Source','Question Hindi','Question Hinglish','Question English','Answer Hindi','Answer Hinglish','Answer English']
console.log(header.map(quote).join(','))
for(const f of faqEntries)console.log([f.id,f.school,f.topic,f.approval,f.source,f.questions.hi,f.questions.hinglish,f.questions.en,f.answers.hi,f.answers.hinglish,f.answers.en].map(quote).join(','))
