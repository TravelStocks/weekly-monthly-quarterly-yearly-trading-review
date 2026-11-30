"""All-fill, source-linked retrospective audit. Never rewrites historical ledgers."""
from pathlib import Path
from collections import defaultdict, Counter
import importlib.util
import json
import re
import sys

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'mode-audit'
START = '2026-04-20'
spec = importlib.util.spec_from_file_location('archive', ROOT/'scripts/build-large-loss-review.py')
archive = importlib.util.module_from_spec(spec)
spec.loader.exec_module(archive)


def read(path):
    return json.loads((ROOT/path).read_text(encoding='utf-8-sig'))


def key(t):
    return tuple(t[k] for k in ('date', 'time', 'code', 'side', 'qty'))


def build():
    OUT.mkdir(exist_ok=True)
    pages, candidates = {}, defaultdict(list)
    april = None
    for file in sorted(ROOT.glob('20*/index.html')) + sorted((ROOT/'monthly-quarterly-trading-review').glob('2026-*/index.html')):
        source = file.relative_to(ROOT).as_posix()
        raw = file.read_text(encoding='utf-8')
        soup = archive.BeautifulSoup(raw, 'html.parser')
        pages[source] = soup
        rows = archive.table_trades(soup, source)
        embedded = archive.embedded(raw, 'REPORT_DATA') if '2026-04-20_' in source else None
        if embedded:
            april = embedded
            rows += [dict(date=t['date'], time=t['dt'][11:], code=t['code'], name=t['name'],
                          side=t['side'].lower(), qty=t['qty'], gross=t['gross'], cash=abs(t['net']), source=source)
                     for t in embedded['trades']]
        raw_trades = archive.embedded(raw, 'trades') if not rows else None
        if raw_trades:
            rows += [dict(date=archive.iso(t['date']), time=t['time'], code=t['code'], name=t['name'],
                          side='buy' if '买入' in t['side'] else 'sell', qty=t['qty'], gross=t['gross'],
                          cash=abs(t['net']), source=source) for t in raw_trades]
        for row in rows:
            candidates[key(row)].append(row)
    # The broker import is the authoritative fill universe through November 4.
    for row in read('large-loss-review/supplemental-trades.json')['rows']:
        candidates[key(row)].append(row | {'source':'large-loss-review/supplemental-trades.json'})
    imported = read('large-loss-review/calendar-trades.json')
    fills = [{k:t[k] for k in ('date','time','code','name','side','qty')} |
             {'sources':['large-loss-review/calendar-trades.json'], 'sourceRow':t['sourceRow']}
             for t in imported['rows']]
    later = []
    for week in ['2026-11-02_2026-11-06','2026-11-09_2026-11-13','2026-11-16_2026-11-20','2026-11-23_2026-11-27']:
        for name in ['trades-partial.json','friday-trades.json','input.json']:
            source = f'{week}/data/{name}'
            if not (ROOT/source).exists():
                continue
            for t in read(source)['trades']:
                row = dict(date=t['date'],time=t['time'],code=t['code'],name=t['name'],
                           side='buy' if t['side']=='买入' else 'sell',qty=t['qty'],
                           gross=t['amount'],cash=abs(t['net']) if t.get('net') is not None else None,source=source)
                candidates[key(row)].append(row)
                if row['date'] > imported['end']:
                    later.append(row)
    seen = set()
    for t in later:
        if key(t) in seen:
            continue
        seen.add(key(t))
        fills.append({k:t[k] for k in ('date','time','code','name','side','qty')} | {'sources':[t['source']]})
    conflicts = []
    for i,t in enumerate(sorted(fills,key=lambda t:(t['date'],t['time'],t['code']))):
        t['id'] = f'fill-{i+1:04d}'
        matches = candidates.get(key(t), [])
        gross = sorted({round(x['gross'],2) for x in matches})
        cash = sorted({round(x['cash'],2) for x in matches if x['cash'] is not None})
        t['gross'] = gross[0] if len(gross)==1 else None
        t['netAbs'] = cash[0] if len(cash)==1 else None
        t['price'] = round(t['gross']/t['qty'],6) if t['gross'] is not None else None
        t['sources'] = sorted(set(t['sources']+[x['source'] for x in matches]))
        if len(gross)>1 or len(cash)>1:
            conflicts.append(dict(fill=t['id'],gross=gross,cash=cash))
    fills.sort(key=lambda t:(t['date'],t['time'],t['id']))
    active, rounds, unknown = {}, [], []
    split_applied = False
    for t in fills:
        if t['date'] >= '2026-07-10' and not split_applied:
            if '159516' in active:
                active['159516']['remaining'] *= 2
                active['159516']['corporateAction'] = '2026-07-10一拆二，股数翻倍、总成本不变；沿用交割核对记录'
            split_applied = True
        code = t['code']
        if t['side']=='buy' and code not in active:
            active[code] = dict(id=f'{code}-{t["date"]}-{t["time"].replace(":","")}',code=code,name=t['name'],
                                start=t['date'],end=None,remaining=0,fills=[],status='open')
        r = active.get(code)
        if r is None or (t['side']=='sell' and t['qty']>r['remaining']):
            unknown.append(t)
            continue
        r['fills'].append(t)
        r['remaining'] += t['qty'] * (1 if t['side']=='buy' else -1)
        if r['remaining']==0:
            r.update(end=t['date'],status='closed')
            rounds.append(r)
            del active[code]
    rounds += list(active.values())
    rounds = [r for r in rounds if any(t['date']>=START for t in r['fills'])]
    spring_days = {day['date']:day for day in read('large-loss-review/spring-holding-estimates.json')['days']}
    spring = {(day['date'],p['code']):p for day in spring_days.values() for p in day['positions']}
    day_owners = defaultdict(set)
    for r in rounds:
        for t in r['fills']:
            day_owners[(t['date'],t['code'])].add(r['id'])
    records = read('large-loss-review/data.json')['records'] + read('large-profit-review/data.json')['records']
    quote_cache = {}
    manual_file = OUT/'annotations.json'
    manual = json.loads(manual_file.read_text(encoding='utf-8')) if manual_file.exists() else {}
    for r in rounds:
        r['name'] = r['name'].replace(' ', '').replace('Ａ', 'A')
        r['instrument'] = 'etf' if r['code'].startswith(('15','51','56','58')) else 'stock'
        r['carryIn'] = r['start']<START
        r['sources'] = sorted({s for t in r['fills'] for s in t['sources']})
        r['fillCount'] = len([t for t in r['fills'] if t['date']>=START])
        r['buyCount'] = sum(t['side']=='buy' and t['date']>=START for t in r['fills'])
        r['sellCount'] = r['fillCount']-r['buyCount']
        r['pnl'] = None
        r['cost'] = None
        r['pnlBasis'] = '缺完整金额/费用，不推算'
        if r['status']=='closed' and all(t['netAbs'] is not None for t in r['fills']):
            r['cost'] = round(sum(t['netAbs'] for t in r['fills'] if t['side']=='buy'),2)
            r['pnl'] = round(sum(t['netAbs']*(1 if t['side']=='sell' else -1) for t in r['fills']),2)
            r['pnlBasis'] = '已公开逐笔含费发生金额相加'
        known = [x for x in records if x['code']==r['code'] and x['start']==r['start'] and x['status']=='closed' and x['end']==r['end']]
        r['priorAssessment'] = []
        r['quotes'] = []
        if known:
            x = known[0]
            r.update(pnl=x['pnl'],cost=x['cost'],pnlBasis=x['basis'])
            r['priorAssessment'] = [dict(summary=x['summary'],assessment=x['assessment'],tags=x.get('errors',x.get('factors',[])))]
            r['quotes'] = x.get('quotes', [])
            r['sources'] = sorted(set(r['sources']+x['sources']))
        # Daily broker net cash can close gaps, but never allocate it into invented fills.
        groups=defaultdict(list)
        for t in r['fills']:
            groups[(t['date'],t['side'])].append(t)
        aggregates=[]
        values=[]
        for (date,side),rows in groups.items():
            sign=-1 if side=='buy' else 1
            if all(t['netAbs'] is not None for t in rows):
                values.append((side,sign*sum(t['netAbs'] for t in rows)))
                continue
            day_key=(date,r['code'])
            p=spring.get(day_key)
            sides={t['side'] for t in r['fills'] if t['date']==date}
            if p and date>=START and len(day_owners[day_key])==1 and len(sides)==1 and p['netTradeCash']*sign>0:
                change=sum(t['qty'] for t in rows)*(1 if side=='buy' else -1)
                if p['closingQty']-p['openingQty']!=change:
                    continue
                value=p['netTradeCash']
                values.append((side,value))
                aggregates.append(dict(date=date,side=side,qty=sum(t['qty'] for t in rows),netSigned=value,
                                       source='large-loss-review/spring-holding-estimates.json'))
        if r['status']=='closed' and aggregates and len(values)==len(groups):
            r.update(cost=round(-sum(v for side,v in values if side=='buy'),2),pnl=round(sum(v for _,v in values),2),
                     pnlBasis='已核逐笔与原归档逐股日净发生额补齐含费闭环；缺逐笔价格/费用不反推分配',aggregateCash=aggregates)
            r['sources']=sorted(set(r['sources']+['large-loss-review/spring-holding-estimates.json']))
        # Keep context excerpts as evidence, not automated mode classifications.
        context_sources = set(r['sources'])
        for source in pages:
            span = re.match(r'^(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})/', source)
            if span and span[1] <= (r['end'] or '2026-11-27') and span[2] >= r['start']:
                context_sources.add(source)
        for source in sorted(context_sources):
            if source in pages:
                cache_key = (source,r['code'])
                if cache_key not in quote_cache:
                    quote_cache[cache_key] = archive.extract_quotes(pages[source],source,r['name'],r['code'])
                quotes = quote_cache[cache_key]
                r['quotes'].extend(q for q in quotes if len(q['text'])<3000)
        if april and r['start'] <= '2026-04-24':
            stock = next((s for s in april['stocks'] if s['code']==r['code']), None)
            if stock:
                r['quotes'] += [dict(text=text,source=f'2026-04-20_2026-04-24/index.html#stock-{r["code"]}') for text in stock.get('analysis',[])]
        unique = {}
        for q in r['quotes']:
            unique.setdefault((q['source'],q['text']),q)
        r['quotes'] = list(unique.values())
        r['mode'] = 'aux-etf' if r['instrument']=='etf' else 'pending'
        r['verdict'] = 'auxiliary' if r['instrument']=='etf' else 'pending'
        r['evidenceLevel'] = '尚缺模式证据'
        r['analysis'] = '已核交易记录；缺少本轮买前题材、个股地位及入场触发证据，不能仅凭股票名称或盈亏判定符合三主模式。'
        r['entry'] = '成交时间与价格见逐笔；买前确认条件待核。'
        r['exit'] = '已清仓；退出触发与预案待核。' if r['status']=='closed' else '后续成交待补，不把缺少卖单等同仍在持仓。'
        r['size'] = '缺该时点权益与持仓快照，不从成交金额反推仓位。'
        a = manual.get(f'{r["code"]}|{r["start"]}')
        if a:
            r.update(a)
        buys = [t for t in r['fills'] if t['side']=='buy']
        sells = [t for t in r['fills'] if t['side']=='sell']
        r['tradeFacts'] = dict(buyFills=len(buys),sellFills=len(sells),
                              bought=sum(t['qty'] for t in buys),sold=sum(t['qty'] for t in sells),
                              firstBuy=buys[0] if buys else None,lastSell=sells[-1] if sells else None)
        if not a or 'entry' not in a:
            first=buys[0] if buys else None
            if first:
                price=f"{first['price']:.3f}元" if first['price'] is not None else '成交价待补'
                r['entry']=f"{first['date']} {first['time']}首买{first['qty']}股/份，{price}；本轮共{len(buys)}笔买入。买前题材、地位与触发顺序待核。"
        if (not a or 'size' not in a) and not r['carryIn']:
            p=spring.get((r['start'],r['code']))
            day=spring_days.get(r['start'])
            if p and day and len(day_owners[(r['start'],r['code'])])==1 and day['equity']>0:
                value=p['closingQty']*p['close']
                r['size']=f"开仓日日末持有{p['closingQty']}股，按原归档收盘估值{value:.2f}元/账户权益{day['equity']:.2f}元，约{value/day['equity']*100:.2f}%。这是收盘估算，不是买入瞬间或盘中最大仓位；是否适配天时与预算待核。"
                r['sources']=sorted(set(r['sources']+['large-loss-review/spring-holding-estimates.json']))
        if (not a or 'exit' not in a) and sells:
            last=sells[-1]
            price=f"{last['price']:.3f}元" if last['price'] is not None else '成交价待补'
            r['exit']=f"{last['date']} {last['time']}最后一笔卖出{last['qty']}股/份，{price}；本轮共{len(sells)}笔卖出。退出触发与预案待核。"
        r['rate'] = r['pnl']/r['cost']*100 if r['pnl'] is not None and r['cost'] else None
    # Snapshot confirmations are not fabricated execution rows.
    for r in rounds:
        if r['start']=='2026-11-26' and r['code'] in ['002771','605018']:
            r.update(status='closed-missing-fills',end='2026-11-27',remaining=0,
                     pnl=144.04 if r['code']=='002771' else -62.63,cost=1775 if r['code']=='002771' else 1274.01,
                     pnlBasis='11/27账户截图分项盈亏；卖出时间、价格、费用待核')
            r['rate']=r['pnl']/r['cost']*100
        if r['code']=='603960' and r['start']=='2026-11-26':
            r.update(status='open-missing-fills',remaining=400,pnl=457.92,rate=None,pnlBasis='11/27持仓截图浮盈，新增300股逐笔待补',cost=None)
    etf = dict(id='588170-2026-11-27-snapshot',code='588170',name='科创半导',start='2026-11-27',end=None,
               status='snapshot-only',remaining=800,instrument='etf',carryIn=False,fills=[],fillCount=0,buyCount=0,sellCount=0,
               pnl=11.8,rate=None,cost=None,pnlBasis='11/27持仓截图浮盈，成交明细待补',mode='aux-etf',verdict='auxiliary',
               evidenceLevel='本人补充理由＋持仓截图',analysis='本人按指数向上时顺指数科技分支参与；ETF不属于三主模式个股，不计入个股纯度分母。',
               entry='买入800份由持仓确认，时间与价格待核。',exit='期末持有；退出预案待补。',size='市值591.20元，占期末权益约6.15%。',
               sources=['2026-11-23_2026-11-27/index.html#style-plan'],quotes=[],priorAssessment=[])
    rounds.append(etf)
    rounds.sort(key=lambda r:(r['start'],r['id']))
    for r in rounds:
        if r.get('evidence'):
            for e in r['evidence']:
                path,_,anchor=e['source'].partition('#')
                content=(ROOT/path).read_text(encoding='utf-8')
                soup=pages.get(path) or archive.BeautifulSoup(content,'html.parser')
                assert e['quote'] in soup.get_text(' ',strip=True) or e['quote'] in content, (r['id'],e)
                assert not anchor or soup.find(id=anchor) or anchor.startswith('stock-'), (r['id'],anchor)
    tracked=[t for t in fills if t['date']>=START]
    stocks=[r for r in rounds if r['instrument']=='stock']
    phases=[]
    for start,end,label in [('2026-04-20','2026-06-30','04.20–06.30'),('2026-07-01','2026-08-31','07–08月'),('2026-09-01','2026-10-31','09–10月'),('2026-11-01','2026-11-27','11月')]:
        rows=[r for r in stocks if start<=r['start']<=end]
        ft=[t for t in tracked if start<=t['date']<=end and not t['code'].startswith(('15','51','56','58'))]
        by_day=defaultdict(set)
        for t in ft:
            if t['side']=='buy':by_day[t['date']].add(t['code'])
        modes=Counter(r['mode'] for r in rows)
        decisions=Counter(r['verdict'] for r in rows)
        main=sum(modes[m] for m in ['main-rise','main-wave2','main-cluster'])
        phases.append(dict(label=label,start=start,end=end,rounds=len(rows),fills=len(ft),uniqueStocks=len({r['code'] for r in rows}),
                           buyDays=len(by_day),avgBuyStocks=sum(map(len,by_day.values()))/len(by_day) if by_day else 0,
                           maxBuyStocks=max(map(len,by_day.values()),default=0),modes=dict(modes),decisions=dict(decisions),
                           documentedMain=main,documentedMainPct=main/len(rows)*100 if rows else 0,
                           unresolved=sum(r['mode']=='pending' for r in rows)))
    payload=dict(updated='2026-11-30',start=START,verifiedFillsThrough='2026-11-26',snapshotThrough='2026-11-27',
                 scope='全部已归档成交，不只筛选盈利或亏损；11/30尚无交割，不等于当天没有交易',
                 roundRule='同票持仓归零后重开另算一轮；一轮的加减仓不重复计模式次数。4/20前开仓跨入单列；ETF单列。',
                 counts=dict(fills=len(tracked),rounds=len(rounds),stockRounds=len(stocks),carryIn=sum(r['carryIn'] for r in stocks),
                             etfRounds=len(rounds)-len(stocks),fillStocks=len({t['code'] for t in tracked})),
                 phases=phases,rounds=rounds,audit=dict(conflictingPriceRows=conflicts,unpairedFills=unknown,
                   sourceFillCount=len(imported['rows']),supplementalFillCount=len(fills)-len(imported['rows']),
                   missing=['11/27真视通及长华卖出、克来新增300股、588170买入逐笔待补','11/30未提供交割，不外推至当日','旧周多数缺盘前计划、盘口确认与盘中权益，不能完整核验执行','11/27分项盈亏与账户结果12元差异仍待核'],
                   splitSource=read('large-profit-review/statement-rounds.json')['splitSource']))
    payload['conclusions']=read('mode-audit/conclusions.json')
    (OUT/'data.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(payload['counts'],ensure_ascii=False))
    print('Unpaired',len(unknown),'Price conflicts',len(conflicts))


if __name__=='__main__':
    build()
