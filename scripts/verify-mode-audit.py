"""Validate the full-history audit without mutating source ledgers."""
from collections import Counter
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]
d = json.loads((ROOT/'mode-audit/data.json').read_text(encoding='utf-8'))
rounds = d['rounds']
by_key = {r['code']+'|'+r['start']:r for r in rounds}
stocks = [r for r in rounds if r['instrument']=='stock']
tracked = [t for r in rounds for t in r['fills'] if t['date']>=d['start']]
assert d['counts']==dict(fills=577,rounds=160,stockRounds=136,carryIn=2,etfRounds=24,fillStocks=113)
assert len(tracked)==577==len({t['id'] for t in tracked})
assert not d['audit']['unpairedFills']
assert sum(r['carryIn'] for r in stocks)==2
assert sum(p['rounds'] for p in d['phases'])==134
assert Counter(r['verdict'] for r in stocks)==dict(deviation=67,pending=51,supported=18)
assert [p['documentedMain'] for p in d['phases']]==[17,6,13,12,0]
assert [p['unresolved'] for p in d['phases']]==[20,10,4,0,9]
for p in d['phases']:
    assert sum(p['modes'].values())==p['rounds']==sum(p['decisions'].values())
    assert abs(p['documentedMainPct']-100*p['documentedMain']/p['rounds'])<1e-8
for r in rounds:
    assert r['mode'] in {'main-rise','main-wave2','main-cluster','aux-catchup','aux-etf','outside','pending'}
    assert all(r.get(k) for k in ['analysis','entry','exit','size','evidenceLevel'])
    assert r['fillCount']==sum(t['date']>=d['start'] for t in r['fills'])
    for t in r['fills']:
        assert not set(t)&{'contract','account','balance','brokerId','合同编号','成交编号'}
        assert t['qty']>0 and t['side'] in {'buy','sell'}
        if t['price'] is not None:
            assert abs(t['price']*t['qty']-t['gross'])<0.01
    for source in r['sources']:
        assert (ROOT/source.split('#')[0]).is_file(),source
assert sum('corporateAction' in r for r in rounds)==1
assert any(r['code']=='159516' and r.get('corporateAction') for r in rounds)
assert by_key['000678|2026-10-27']['id']!=by_key['000678|2026-10-29']['id']
for k,pnl in [('601991|2026-05-18',45.73),('601991|2026-06-24',1.84),('603758|2026-08-11',64.31)]:
    assert by_key[k]['verdict']=='deviation' and by_key[k]['pnl']==pnl
for code in ['002771','605018']:
    r=by_key[code+'|2026-11-26']
    assert r['status']=='closed' and r['remaining']==0
    assert any(t['side']=='sell' for t in r['fills'])
assert by_key['603960|2026-11-26']['remaining']==0
assert sum(t['qty'] for t in by_key['603960|2026-11-26']['fills'] if t['side']=='buy')==400
assert len(by_key['588170|2026-11-27']['fills'])==2
assert max(t['date'] for t in tracked)=='2026-12-17'
assert by_key['600376|2026-12-16']['status']=='closed-missing-fills'
assert by_key['600797|2026-12-18']['status']=='snapshot-only'
for key,pnl in [('600736|2026-04-22',-1768.25),('002361|2026-04-24',-972.72),('002580|2026-04-27',-126.44),('000925|2026-04-28',-711.05),('600488|2026-04-29',-432.13),('002082|2026-04-29',-3190.69),('603256|2026-04-30',760.40)]:
    assert by_key[key]['pnl']==pnl,(key,by_key[key]['pnl'])
    assert by_key[key]['aggregateCash']
    assert any(t['price'] is None for t in by_key[key]['fills'])
assert len(d['conclusions']['items'])==6
for item in d['conclusions']['items']:
    assert all(item.get(k) for k in ['title','core','detail','action'])
    for k in item['roundKeys']: assert k in by_key,k
assert 'mode-audit/' in (ROOT/'index.html').read_text(encoding='utf-8')
assert '../mode-audit/' in (ROOT/'weekly-trading-review/index.html').read_text(encoding='utf-8')
print('PASS: full-universe coverage, phase denominators, evidence contracts, split, sub-2% rounds, snapshot gaps and hub entries')
