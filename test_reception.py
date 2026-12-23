import unittest
from reception import ReceptionSession,pilot_kpis
class TestReception(unittest.TestCase):
    def test_matrix(self):
        cases=[
            ('I want a new admission','en','NEW_PARENT','ADMISSIONS'),
            ('नर्सरी में दाखिला चाहिए','hi','NEW_PARENT','ADMISSIONS'),
            ('admission lena hai','hinglish','NEW_PARENT','ADMISSIONS'),
            ('campus visit','en','NEW_PARENT','ADMISSIONS'),
            ('नर्सरी की फीस कितनी है','hi','NEW_PARENT','ADMISSIONS'),
            ('robotics lab hai','hinglish','UNCLASSIFIED','RECEPTION'),
            ('What is the one-time admission fee?','en','NEW_PARENT','ADMISSIONS'),
            ('I am an existing parent','en','EXISTING_PARENT','SCHOOL_ADMIN'),
            ('मेरा बेटा यहाँ पढ़ता है','hi','EXISTING_PARENT','SCHOOL_ADMIN'),
            ('meri beti yahan padhti hai','hinglish','EXISTING_PARENT','SCHOOL_ADMIN'),
            ('my child attendance','en','EXISTING_PARENT','SCHOOL_ADMIN'),
            ('मेरे बच्चे की शिकायत है','hi','EXISTING_PARENT','SCHOOL_ADMIN'),
            ('shikayat hai','hinglish','UNCLASSIFIED','SCHOOL_ADMIN'),
            ('report card','en','EXISTING_PARENT','SCHOOL_ADMIN'),
            ('बस कहाँ है','hi','EXISTING_PARENT','SCHOOL_ADMIN'),
            ('fees pending','hinglish','EXISTING_PARENT','SCHOOL_ADMIN'),
            ('teacher vacancy','en','OTHER','HR'),
            ('नौकरी चाहिए','hi','OTHER','HR'),
            ('naukri chahiye','hinglish','OTHER','HR'),
            ('vendor quotation','en','OTHER','PROCUREMENT'),
            ('सप्लायर हूँ','hi','OTHER','PROCUREMENT'),
            ('I am a journalist','en','OTHER','SCHOOL_ADMIN'),
            ('principal se baat','hinglish','OTHER','SCHOOL_ADMIN'),
            ('fees','en','UNCLASSIFIED','RECEPTION'),
            ('school timings','en','UNCLASSIFIED','RECEPTION'),
            ('स्कूल का समय','hi','UNCLASSIFIED','RECEPTION'),
            ('कल छुट्टी है','hi','UNCLASSIFIED','SCHOOL_ADMIN'),
            ('bus route','en','UNCLASSIFIED','TRANSPORT'),
            ('hello','en','UNCLASSIFIED','RECEPTION'),
            ('accident hua','hinglish','UNCLASSIFIED','SCHOOL_ADMIN'),
            ('आग लगी है','hi','UNCLASSIFIED','SCHOOL_ADMIN'),
            ('admission complaint','en','NEW_PARENT','SCHOOL_ADMIN'),
        ]
        for t,l,c,d in cases:
            with self.subTest(t=t):
                a=ReceptionSession().decide(t,l,.95);self.assertEqual((a.category,a.department),(c,d))
    def test_multiturn(self):
        s=ReceptionSession();s.decide('my son studies here','en',.95)
        a=s.decide('school timings','en',.95);self.assertEqual((a.category,a.clip_id),('EXISTING_PARENT','FAQ-081_en'))
        self.assertTrue(s.decide('report card','en',.95).requires_human)
        self.assertEqual(s.decide('admission for sibling','en',.95).category,'NEW_PARENT')
    def test_privacy(self):
        for t in ['my daughter marks','password','my child bus location','bullying','आपातकाल']:
            a=ReceptionSession().decide(t,'en',.95);self.assertTrue(a.requires_human)
            self.assertNotIn(t,a.clip_id)
    def test_low_confidence(self):
        a=ReceptionSession().decide('admission','en',.4);self.assertEqual(a.action,'CLARIFY');self.assertEqual(a.category,'UNCLASSIFIED')
    def test_kpis(self):
        r=[dict(call_id='a',category='NEW_PARENT',tour_booked=True,status='TOUR_BOOKED',original_missed=True,recovery_connected=True),dict(call_id='b',category='NEW_PARENT',tour_booked=True,status='REQUESTED'),dict(call_id='c',category='EXISTING_PARENT',original_missed=True),dict(call_id='test',is_test=True),dict(call_id='b',category='NEW_PARENT',tour_booked=True,status='REQUESTED')]
        self.assertEqual(pilot_kpis(r),dict(total_calls=3,admission_enquiries=2,confirmed_tours=1,recovered_missed_calls=1))
if __name__=='__main__':unittest.main()
