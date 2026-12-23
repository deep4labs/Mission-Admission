"""Aarohi provider policy. No API calls, payments, number changes or Phase 1 writes.
All funds are integer INR paise and must come from a verified provider observation.
"""
import dataclasses, datetime as dt, json, pathlib, sqlite3, sys
ORDER=('exotel','plivo','dotvoice','edesy')
UTC=dt.timezone.utc
def now():return dt.datetime.now(UTC)
def stamp(x):return x.isoformat()
def date(value):
    t=dt.datetime.fromisoformat(value)
    if t.tzinfo is None:raise ValueError('Timezone required')
    return t
@dataclasses.dataclass(frozen=True)
class Provider:
    enabled:bool=False
    inbound_verified:bool=False
    protocol_verified:bool=False
    billing_safe:bool=False
    balance_paise:int|None=None
    expires_at:str|None=None
    observed_at:str|None=None
    reserve_paise:int=500 # configurable buffer only, not a provider quotation
    number:str|None=None
    no_expiry_verified:bool=False
    def reason(self,t,max_age=dt.timedelta(hours=4)):
        if not self.enabled:return 'not enabled'
        if not self.inbound_verified or not self.number:return 'inbound destination unverified'
        if not self.protocol_verified:return 'media protocol unverified'
        if not self.billing_safe:return 'spending guard unverified'
        if not self.observed_at:return 'balance observation missing'
        try:
            observed=date(self.observed_at)
            expiry=date(self.expires_at) if self.expires_at else None
        except (ValueError,TypeError):return 'invalid provider timestamp'
        if expiry is None and not self.no_expiry_verified:return 'expiry unknown'
        if not dt.timedelta(0)<=t-observed<=max_age:return 'stale or future observation'
        if expiry and t>=expiry:return 'trial expired'
        if type(self.balance_paise) is not int:return 'balance unknown'
        if type(self.reserve_paise) is not int or self.reserve_paise<0:return 'invalid reserve'
        if self.balance_paise<=self.reserve_paise:return 'balance at/below reserve'
        return 'ready'
@dataclasses.dataclass
class Decision:
    recommended:str|None
    acknowledged:str|None
    status:str
    reasons:dict
class Router:
    def __init__(self, providers=None, active=None):
        self.providers={k:(providers or {}).get(k,Provider()) for k in ORDER}
        self.active=active if active in ORDER else None
    def decision(self,t=None):
        t=t or now()
        reasons={k:v.reason(t) for k,v in self.providers.items()}
        # Never jump back to an earlier carrier while current is healthy.
        target=self.active if self.active and reasons[self.active]=='ready' else next((k for k in ORDER if reasons[k]=='ready'),None)
        if target is None:status='NO_READY_PROVIDER'
        elif target!=self.active:status='ROUTE_CHANGE_REQUIRED'
        else:status='READY'
        return Decision(target,self.active,status,reasons)
    def acknowledge(self,provider,confirmed_destination,t=None):
        d=self.decision(t)
        if provider!=d.recommended or not confirmed_destination or self.providers[provider].number!=confirmed_destination:raise ValueError('Provider/destination mismatch or not ready')
        self.active=provider
    def admit(self,provider,t=None):
        d=self.decision(t)
        return d.status=='READY' and provider==d.acknowledged
    def dump(self):return {'providers':{k:dataclasses.asdict(v) for k,v in self.providers.items()},'active':self.active}
    @classmethod
    def from_json(cls,d):return cls({k:Provider(**v) for k,v in d['providers'].items()},d['active'])
class Store:
    """Single transactional state in SQLite, secrets are intentionally never stored."""
    def __init__(self,path):
        self.path=path
        with sqlite3.connect(path) as c:
            c.execute('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL)')
            c.execute('INSERT OR IGNORE INTO state VALUES(1,?)',(json.dumps(Router().dump()),))
    def change(self,fn):
        with sqlite3.connect(self.path,timeout=5) as c:
            c.execute('BEGIN IMMEDIATE')
            r=Router.from_json(json.loads(c.execute('SELECT body FROM state WHERE id=1').fetchone()[0]))
            result=fn(r)
            c.execute('UPDATE state SET body=? WHERE id=1',(json.dumps(r.dump()),))
            return result
def demo():
    t=dt.datetime(2026,12,23,tzinfo=UTC)
    def fake(k,bal=100000):
        return Provider(True,True,True,True,bal,stamp(t+dt.timedelta(days=60)),stamp(t),500,'DEMO-'+k)
    r=Router({k:fake(k) for k in ORDER})
    steps=[]
    for k in ORDER:
        d=r.decision(t);assert d.recommended==k and d.status=='ROUTE_CHANGE_REQUIRED'
        assert not r.admit(k,t)
        r.acknowledge(k,'DEMO-'+k,t)
        steps.append({'provider':k,'status':r.decision(t).status,'synthetic':True})
        r.providers[k]=dataclasses.replace(r.providers[k],balance_paise=0)
    steps.append({'status':r.decision(t).status,'synthetic':True})
    return steps
if __name__=='__main__':
    if sys.argv[1:]==['--demo']: print(json.dumps(demo(),indent=2));sys.exit()
    print('This build is a local simulator only. Use --demo; no carrier connections or paid actions.')
