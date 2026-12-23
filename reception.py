"""Pilot-only school receptionist routing; no side effects or personal data storage."""
from dataclasses import dataclass, asdict
import re, unicodedata
from bridge import route, PACK, language

def normalize(s):
    return ' '.join(''.join(c if unicodedata.category(c)[0] in 'LMN' else ' ' for c in unicodedata.normalize('NFKC',s).lower()).split())

def hit(q, patterns):
    return any(re.search(r'(?<!\w)'+p+r'(?!\w)',q) for p in patterns.split('|'))

def child_context(q):
    return hit(q,"my child|my son|my daughter|existing parent|मेरे बच्चे|मेरा बेटा|मेरी बेटी|mera beta|meri beti|padhta hai|padhti hai")

@dataclass(frozen=True)
class Decision:
    category: str
    department: str
    action: str
    topic: str
    clip_id: str
    language: str
    requires_human: bool=False
    def json(self): return asdict(self)

class ReceptionSession:
    def __init__(self): self.category='UNCLASSIFIED'
    def decide(self,text,lang='en',confidence=None):
        if lang not in ('hi','en','hinglish'):lang='en'
        q=normalize(text or '')
        if re.search('[\u0900-\u097f]',q): lang='hi'
        else: lang=language(q,lang)
        suffix='en' if lang=='en' else 'hi'
        def result(category,department,action,topic,clip='refer',human=False):
            full=clip+'_'+suffix
            if full not in PACK:full='refer_'+suffix
            return Decision(category,department,action,topic,full,lang,human)
        def classify(c):self.category=c
        if not q or (confidence is not None and (not isinstance(confidence,(float,int)) or not .8<=confidence<=1)):
            return result(self.category,'RECEPTION','CLARIFY','LOW_CONFIDENCE','clarify')
        if hit(q,'emergency|accident|fire|unconscious|missing child|injured|आपातकाल|दुर्घटना|आग लगी|बेहोश|बच्चा गायब|accident hua|bachcha gayab'):
            return result(self.category,'SCHOOL_ADMIN','URGENT_HUMAN_REQUIRED','SAFETY',human=True)
        if hit(q,'complaints?|bullying|harassment|abuse|शिकायत|बदमाशी|बुली|मारपीट|shikayat|complain|maar peet|misbehaved'):
            if hit(q,'admissions?|एडमिशन|दाखिला') and self.category!='EXISTING_PARENT':classify('NEW_PARENT')
            elif child_context(q):classify('EXISTING_PARENT')
            return result(self.category,'SCHOOL_ADMIN','HUMAN_REQUIRED','COMPLAINT',human=True)
        if hit(q,'my child|my son|my daughter|mera beta|meri beti|mere bacche|mera bachcha|मेरे बच्चे|मेरा बेटा|मेरी बेटी|student'):
            child=True
        else:child=False
        if hit(q,'report card|marks|attendance|fee balance|outstanding fee|password|student record|personal details|bus location|live location|absent|medical record|हाजिरी|उपस्थिति|रिपोर्ट कार्ड|बकाया फीस|अंक|पासवर्ड|bus kahan|बस कहाँ|बस कहां|आज बस कहाँ|fees pending') and (child or self.category=='EXISTING_PARENT' or not hit(q,'new admission|admission process')):
            classify('EXISTING_PARENT')
            return result(self.category,'SCHOOL_ADMIN','HUMAN_REQUIRED','PRIVATE_STUDENT_MATTER',human=True)
        if hit(q,'job|vacancy|vacancies|career|recruitment|resume|cv|नौकरी|भर्ती|teacher job|teacher vacancy|naukri'):
            classify('OTHER')
            return result(self.category,'HR','HUMAN_REQUIRED','RECRUITMENT',human=True)
        if hit(q,'vendor|supplier|quotation|sales pitch|invoice|purchase|सप्लायर|विक्रेता|बिल भेजना|quotation dena'):
            classify('OTHER')
            return result(self.category,'PROCUREMENT','HUMAN_REQUIRED','VENDOR',human=True)
        if hit(q,'media|journalist|press enquiry|press inquiry|पत्रकार|मीडिया'):
            classify('OTHER')
            return result(self.category,'SCHOOL_ADMIN','HUMAN_REQUIRED','MEDIA',human=True)
        if hit(q,'admissions?|enrolment|enrollment|new parent|campus tour|campus visit|school visit|nursery age|दाखिला|दाख़िला|एडमिशन|प्रवेश|नर्सरी की फीस|admission lena|naya admission|school dekhna|स्कूल विजिट'):
            classify('NEW_PARENT')
        elif hit(q,'existing parent|already enrolled|already studying|currently studying|parent of a student|studies here|padhta hai|padhti hai|पढ़ता है|पढ़ती है|पढ़ता है|पढ़ती है|पहले से|already a student'):
            classify('EXISTING_PARENT')
        if hit(q,'principal|प्रिंसिपल|प्रधानाचार्य|school office|accounts department|office se baat|office से बात'):
            if self.category=='UNCLASSIFIED':classify('OTHER')
            return result(self.category,'SCHOOL_ADMIN','HUMAN_REQUIRED','DEPARTMENT_CONTACT',human=True)
        # These general clips contain fictional-school facts only, never private records.
        if hit(q,'holiday|holidays|closed tomorrow|school closed|chhutti|chutti|छुट्टी|अवकाश|कल स्कूल बंद'):
            return result(self.category,'SCHOOL_ADMIN','HUMAN_REQUIRED','HOLIDAY_UNVERIFIED',human=True)
        if hit(q,'school timing|school timings|school hours|school opens|school starts|what time does the school open|स्कूल का समय|स्कूल कितने बजे|school kitne baje|school ka time'):
            return result(self.category,'RECEPTION','ANSWER_GENERAL','SCHOOL_TIMING','FAQ-081')
        if hit(q,'bus route|transport route|bus timing|bus timings|बस रूट|बस का समय|bus ka route|bus kab'):
            return result(self.category,'TRANSPORT','HUMAN_REQUIRED','ROUTE_UNVERIFIED',human=True)
        clip,lang2=route(text,lang,confidence if confidence is not None else 1.0)
        if clip.startswith('bye_'):return result(self.category,'RECEPTION','END','GOODBYE','bye')
        base=clip.rsplit('_',1)[0]
        if self.category=='EXISTING_PARENT':
            if base in ('FAQ-081','FAQ-085','FAQ-141','FAQ-144','FAQ-147','bus'):
                return result(self.category,'TRANSPORT' if base!='FAQ-081' and base!='FAQ-085' else 'RECEPTION','ANSWER_GENERAL','GENERAL_INFORMATION',base)
            return result(self.category,'SCHOOL_ADMIN','HUMAN_REQUIRED','EXISTING_PARENT_SUPPORT',human=True)
        if self.category=='OTHER':
            return result(self.category,'SCHOOL_ADMIN','HUMAN_REQUIRED','OTHER_CALL',human=True)
        # Ambiguous operational questions remain unclassified until caller states intent.
        if base in ('FAQ-061','FAQ-062','FAQ-064','FAQ-066','FAQ-074','fees','bus','FAQ-141','FAQ-144','FAQ-147') and self.category=='UNCLASSIFIED':
            if base in ('FAQ-061','FAQ-062','FAQ-064') and hit(q,'nursery|नर्सरी|class 1|class one|कक्षा 1|admission'):classify('NEW_PARENT')
            else:return result(self.category,'RECEPTION','CLARIFY','CALLER_TYPE','clarify')
        if base.startswith('FAQ-') and (21<=int(base[4:])<=80 or 191<=int(base[4:])<=200) or base=='tour':
            if self.category=='UNCLASSIFIED':classify('NEW_PARENT')
        if self.category=='UNCLASSIFIED' and base.startswith('FAQ-'):
            return result(self.category,'RECEPTION','ANSWER_GENERAL','GENERAL_INFORMATION',base)
        if self.category=='NEW_PARENT':
            action='ADMISSION_FAQ' if base.startswith('FAQ-') else 'ADMISSION_FLOW'
            if base=='refer':action='HUMAN_REQUIRED'
            if base=='clarify':action='CLARIFY'
            return result(self.category,'ADMISSIONS',action,'ADMISSION',base,base=='refer')
        return result(self.category,'RECEPTION','CLARIFY','CALLER_TYPE','clarify')

def pilot_kpis(records):
    """Synthetic/approved aggregate input only; deduplicate and count confirmed outcomes."""
    calls={}
    for r in records:
        key=r.get('call_id')
        if not key or r.get('is_test',False):continue
        calls[key]=r
    values=list(calls.values())
    return {'total_calls':len(values),'admission_enquiries':sum(r.get('category')=='NEW_PARENT' for r in values),
            'confirmed_tours':sum(r.get('category')=='NEW_PARENT' and r.get('status')=='TOUR_BOOKED' and r.get('tour_booked') is True for r in values),
            'recovered_missed_calls':sum(r.get('original_missed') is True and r.get('recovery_connected') is True for r in values)}
