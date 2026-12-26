"""Time-ordered Super Lig features, expanding-window evaluation and browser export."""
import csv
import json
import math
from collections import defaultdict
from datetime import datetime
from pathlib import Path
import numpy as np
from lightgbm import LGBMRegressor

season = json.loads(Path("season.json").read_text(encoding="utf8"))
names = season["team"]
aliases = dict(zip("Galatasaray Besiktas Trabzonspor Amedspor Kocaelispor Fenerbahce Kasimpasa Buyuksehyr Rizespor Goztep Genclerbirligi Konyaspor Corum Erzurumspor Alanyaspor Samsunspor Gaziantep Eyupspor".split(),names))
aliases.update({"Erzurum BB":"Erzurumspor","Ankaragucu":"Ankaragücü","Istanbulspor":"İstanbulspor","Karabukspor":"Karabükspor","Umraniyespor":"Ümraniyespor","Balikesirspor":"Balıkesirspor","Eskisehirspor":"Eskişehirspor","Karagumruk":"Karagümrük","Elazigspor":"Elazığspor"})
def name(s):
    return aliases.get(s,s)

state = defaultdict(lambda:[1500.,1.38,1.38,1.35])
def features(a,b):
    x,y=state[a],state[b]
    return [x[0]-y[0],*x[1:],*y[1:]]
def update(a,b,h,v):
    x,y=state[a],state[b]
    diff=22*((1 if h>v else .5 if h==v else 0)-1/(1+10**((y[0]-x[0]-55)/400)))
    x[0]+=diff
    y[0]-=diff
    for team,f,c in [(x,h,v),(y,v,h)]:
        team[1]=.88*team[1]+.12*f
        team[2]=.88*team[2]+.12*c
        team[3]=.8*team[3]+.2*(3 if f>c else int(f==c))

def fit(x,y):
    return [LGBMRegressor(objective="poisson",n_estimators=85,learning_rate=.05,num_leaves=7,min_child_samples=80,verbosity=-1,n_jobs=2,random_state=42).fit(np.array(x),np.array(y)[:,i]).booster_ for i in (0,1)]

def odds(a,b):
    def pmf(rate):
        return [math.exp(-rate)*rate**i/math.factorial(i) for i in range(17)]
    p=np.outer(pmf(a),pmf(b))
    return np.array([np.tril(p,-1).sum(),p.trace(),np.triu(p,1).sum()])

X,Y,archive,tests=[],[],{},[]
current={}
for year in range(2010,2027):
    with open(f"raw/{year}.csv",encoding="latin1") as f:
        rows=[r for r in csv.DictReader(f) if r.get("FTHG","").strip()]
    def date(r):
        s=r["Date"]
        return datetime.strptime(s,"%d/%m/%Y" if len(s)>8 else "%d/%m/%y").date().isoformat()
    rows.sort(key=date)
    assert len(rows)>= (144 if year==2026 else 306)
    for s in state.values():
        s[0]=1500+.77*(s[0]-1500)
        s[1:]=[1.38,1.38,1.35]
    if 2022<=year<=2025:
        models=fit(X,Y)
        base=np.bincount([0 if h>v else 1 if h==v else 2 for h,v in Y],minlength=3)/len(Y)
    off=len(X)
    archive[year]=[]
    for r in rows:
        a,b=name(r['HomeTeam']),name(r['AwayTeam'])
        h,v=int(r['FTHG']),int(r['FTAG'])
        X.append(features(a,b))
        Y.append([h,v])
        archive[year].append([date(r),a,b,h,v])
        update(a,b,h,v)
        if year==2026:
            current[names.index(a),names.index(b)]=[h,v]
    if 2022<=year<=2025:
        pred=np.array([m.predict(np.array(X[off:]),num_threads=2) for m in models]).T
        probs=np.array([odds(*pair) for pair in pred])
        truth=np.array([0 if h>v else 1 if h==v else 2 for h,v in Y[off:]])
        tests.append([year,len(rows),round(100*np.mean(probs.argmax(1)==truth),1),round(-np.log(probs[np.arange(len(rows)),truth]).mean(),4),round(-np.log(base[truth]).mean(),4)])
assert len(current)==len(rows)
games=season['games']
assert len(set((a,b) for _,a,b,*_ in games))==306
pts=[0]*18
upcoming=[]
for i,(w,a,b,*score) in enumerate(games):
    if score:
        assert current[a,b]==score,(a,b,current[a,b],score)
        h,v=score
        pts[a]+=3 if h>v else int(h==v)
        pts[b]+=3 if v>h else int(h==v)
    if (a,b) in current:
        games[i]=[w,a,b,*current[a,b]]
    else:
        upcoming.append(features(names[a],names[b]))
assert pts==season['points']
models=fit(X,Y)
forecasts=[]
if upcoming:
    contrib=np.array([m.predict(np.array(upcoming),pred_contrib=True,num_threads=2) for m in models])
    for i in range(len(upcoming)):
        forecasts.append([*[round(math.exp(c[i].sum()),5) for c in contrib],*[np.round(c[i],5).tolist() for c in contrib]])
data=dict(names=names,games=games,elo=[round(state[n][0]) for n in names],tests=tests,forecasts=forecasts,count=len(X),date=date(rows[-1]))
for file,obj in [('data',data),('history',archive)]:
    Path(f'docs/{file}.json').write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print(len(X),tests,data['elo'],len(forecasts))

