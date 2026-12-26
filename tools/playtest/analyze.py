import json, statistics as st, math, collections, sys
OUT='/home/claude/harness/out/'
def load(f):
    with open(OUT+f) as fh:
        for line in fh:
            if line.strip(): yield json.loads(line)
def ci(xs):
    if len(xs)<2: return 0
    return 1.96*st.pstdev(xs)/math.sqrt(len(xs))
def pct(a,b): return round(100*a/b,1) if b else 0
R={}
# ---------- archetypes ----------
arch=collections.defaultdict(list)
for r in load('archetype.jsonl'):
    # slim
    arch[r['name']].append(r)
allnat=[r for v in arch.values() for r in v]
N=len(allnat)
rooms=collections.Counter(); roomsRuns=collections.Counter(); offered=collections.Counter()
for r in allnat:
    for k,v in r['roomsEntered'].items(): rooms[k]+=v; roomsRuns[k]+=1
    for k,v in r['roomsOffered'].items(): offered[k]+=v
depths=[r['depth'] for r in allnat]
R['natural_n']=N; R['natural_mean_depth']=round(st.mean(depths),1)
R['rooms']=sorted([{'room':k,'visits_per_run':round(rooms[k]/N,2),'runs_with_visit_pct':pct(roomsRuns[k],N),'offered_per_run':round(offered[k]/N,2)} for k in set(rooms)|set(offered)], key=lambda x:-x['visits_per_run'])
SRC={'legacy':'Legacy transmission chamber','bio':'Unverified survivor shelter','infra':'Surgical beacon facility','pred':'Predatory transmission chamber (Signal Maw)','unknown':'Unclassified transmission vault','forge':'Advanced manufacturing station','foreign':'Null aperture','final':'Central transmission network'}
srcs=[]
for sid,name in SRC.items():
    arr=[r['sourcesArrived'].get(sid,0) for r in allnat]
    resd=[r['sourcesResolved'].get(sid,0) for r in allnat]
    first=[r['firstSourceDepth'][sid] for r in allnat if sid in r['firstSourceDepth']]
    dist=collections.Counter(min(a,3) for a in arr)
    srcs.append({'id':sid,'name':name,'arrivals_per_run':round(st.mean(arr),3),'runs_with_arrival_pct':pct(sum(1 for a in arr if a),N),
      'dist':{str(k):pct(dist[k],N) for k in range(4)}, 'resolved_per_run':round(st.mean(resd),3),
      'first_depth_median':(st.median(first) if first else None),'max_in_run':max(arr)})
R['sources']=srcs
# clinic detail per archetype and by depth reached
cl={}
for k,v in arch.items():
    a=[r['sourcesArrived'].get('infra',0) for r in v]
    cl[k]={'n':len(v),'per_run':round(st.mean(a),3),'pct_runs':pct(sum(1 for x in a if x),len(v)),'dist':{str(i):pct(sum(1 for x in a if min(x,3)==i),len(v)) for i in range(4)}}
R['clinic_by_archetype']=cl
bands=[(0,20),(20,40),(40,60),(60,80),(80,100),(100,151)]
cb=[]
for lo,hi in bands:
    v=[r for r in allnat if lo<=r['depth']<hi]
    if not v: continue
    a=[r['sourcesArrived'].get('infra',0) for r in v]
    cb.append({'depth':f'{lo}-{hi-1}','n':len(v),'pct_runs':pct(sum(1 for x in a if x),len(v)),'per_run':round(st.mean(a),2)})
R['clinic_by_depth']=cb
# total sources per run
tot=[sum(r['sourcesArrived'].values()) for r in allnat]
R['sources_per_run_mean']=round(st.mean(tot),2)
R['rooms_per_source']=round(sum(depths)/max(1,sum(tot)),1)
# secret rooms per archetype
sec={}
for k,v in arch.items():
    sec[k]={ 'harbor_pct':pct(sum(1 for r in v if r['roomsEntered'].get('Abandoned Freight Harbor')),len(v)),
             'city_pct':pct(sum(1 for r in v if r['roomsEntered'].get('Inverted City')),len(v))}
R['secret_by_archetype']=sec
# archetype summary
asum=[]
for k,v in arch.items():
    d=[r['depth'] for r in v]
    ends=collections.Counter(r['ending'] for r in v if r['ending'])
    deaths=collections.Counter(r['death']['enemy'] for r in v if r['death'])
    inst=collections.Counter(i for r in v for i in r['installed'])
    asum.append({'name':k,'n':len(v),'depth_mean':round(st.mean(d),1),'depth_ci':round(ci(d),1),'depth_median':st.median(d),
      'death_pct':pct(sum(r['dead'] for r in v),len(v)),'reach30':pct(sum(1 for x in d if x>=30),len(v)),'reach60':pct(sum(1 for x in d if x>=60),len(v)),'reach100':pct(sum(1 for x in d if x>=100),len(v)),
      'ending_pct':pct(sum(1 for r in v if r['ending']),len(v)),'endings':dict(ends),
      'ending_depth_median':(st.median([r['endingDepth'] for r in v if r['ending']]) if ends else None),
      'installs_mean':round(st.mean(len(r['installed']) for r in v),2),'max_desync_mean':round(st.mean(r['maxDesync'] for r in v),1),
      'level_mean':round(st.mean(r['level'] for r in v),1),'kills_mean':round(st.mean(r['kills'] for r in v),1),
      'top_installs':[[i,pct(c,len(v))] for i,c in inst.most_common(8)],
      'deaths_by':dict(deaths.most_common()), 'stalls':sum(1 for r in v if r.get('stalled'))})
R['archetypes']=sorted(asum,key=lambda x:-x['depth_mean'])
# natural weapon data
wf=collections.Counter(); we=collections.Counter(); wr=collections.Counter(); runsFound=collections.Counter()
fights=collections.defaultdict(list)
for r in allnat:
    for k,v in r['weaponsFound'].items(): wf[k]+=v; runsFound[k]+=1
    for k,v in r['weaponsEquipped'].items(): we[k]+=v
    for k,v in r['weaponRooms'].items(): wr[k]+=v
    for f in r['fights']:
        if not f['boss']: fights[f['weapon']].append(f)
totalRooms=sum(wr.values())
nw=[]
for w in ['Rebar blade','Servo cleaver','Arc prod','Industrial cutter','Pneumatic driver','Induction rod','Recursive edge','Resonance hammer','Tether lance','Null instrument']:
    fs=fights[w]
    def sub(lo,hi):
        x=[f for f in fs if lo<=f['depth']<hi]
        if len(x)<30: return None
        return {'n':len(x),'kill_pct':pct(sum(f['outcome']=='kill' for f in x),len(x)),'death_pct':pct(sum(f['outcome']=='death' for f in x),len(x)),
                'retreat_pct':pct(sum(f['outcome']=='retreat' for f in x),len(x)),'dmg_per_turn':round(sum(f['dealt'] for f in x)/max(1,sum(f['turns'] for f in x)),1),
                'hp_lost':round(st.mean(f['taken'] for f in x),1),'turns':round(st.mean(f['turns'] for f in x),1)}
    nw.append({'weapon':w,'found_per_run':round(wf[w]/N,3),'runs_found_pct':pct(runsFound[w],N),'equip_rate_pct':pct(we[w],wf[w]) if wf[w] else None,
      'room_share_pct':pct(wr[w],totalRooms),'fights':len(fs),'all':sub(0,999),'d0_20':sub(0,20),'d20_50':sub(20,50),'d50_plus':sub(50,999)})
R['weapons_natural']=nw
# boss
bf=[f for r in allnat for f in r['fights'] if f['boss']]
R['boss']={'fights':len(bf),'kill_pct':pct(sum(f['outcome']=='kill' for f in bf),len(bf)),'death_pct':pct(sum(f['outcome']=='death' for f in bf),len(bf)),'median_depth':st.median([f['depth'] for f in bf]) if bf else None}
# natural aug data
af=collections.Counter(); ai=collections.Counter(); aid=collections.defaultdict(list)
for r in allnat:
    if r['name']=='unaugmented': continue
    for a in r['augFound']: af[a['id']]+=1
    for a in r['installs']: ai[a['id']]+=1; aid[a['id']].append(a['depth'])
Na=sum(len(v) for k,v in arch.items() if k!='unaugmented')
R['aug_natural']=sorted([{'id':k,'found_per_run':round(af[k]/Na,3),'installed_given_found_pct':pct(ai[k],af[k]),'median_install_depth':st.median(aid[k]) if aid[k] else None} for k in af],key=lambda x:-x['found_per_run'])
R['aug_found_total_mean']=round(sum(af.values())/Na,2)
del arch, allnat
# ---------- forced weapons ----------
wfz=collections.defaultdict(list)
for r in load('weapon_forced.jsonl'):
    wfz[r['name']].append({'depth':r['depth'],'dead':r['dead'],'ending':r['ending'],'fights':[f for f in r['fights'] if not f['boss']],'boss':[f for f in r['fights'] if f['boss']],'death':r['death'],'maxDesync':r['maxDesync']})
out=[]
for w,v in wfz.items():
    d=[r['depth'] for r in v]; fs=[f for r in v for f in r['fights']]; bs=[f for r in v for f in r['boss']]
    late=[f for f in fs if f['depth']>=30]
    out.append({'weapon':w,'n':len(v),'depth_mean':round(st.mean(d),1),'depth_ci':round(ci(d),1),'depth_median':st.median(d),'death_pct':pct(sum(r['dead'] for r in v),len(v)),
      'reach30':pct(sum(1 for x in d if x>=30),len(v)),'reach60':pct(sum(1 for x in d if x>=60),len(v)),'reach100':pct(sum(1 for x in d if x>=100),len(v)),
      'ending_pct':pct(sum(1 for r in v if r['ending']),len(v)),
      'kill_pct':pct(sum(f['outcome']=='kill' for f in fs),len(fs)),'retreat_pct':pct(sum(f['outcome']=='retreat' for f in fs),len(fs)),'fight_death_pct':pct(sum(f['outcome']=='death' for f in fs),len(fs)),
      'dmg_per_turn':round(sum(f['dealt'] for f in fs)/sum(f['turns'] for f in fs),2),'turns_per_fight':round(st.mean(f['turns'] for f in fs),2),'hp_lost_per_fight':round(st.mean(f['taken'] for f in fs),1),
      'dmg_per_turn_late':round(sum(f['dealt'] for f in late)/max(1,sum(f['turns'] for f in late)),2),'hp_lost_late':round(st.mean(f['taken'] for f in late),1) if late else None,
      'boss_fights':len(bs),'boss_kill_pct':pct(sum(f['outcome']=='kill' for f in bs),len(bs)),'max_desync_mean':round(st.mean(r['maxDesync'] for r in v),1)})
R['weapons_forced']=sorted(out,key=lambda x:-x['depth_mean'])
del wfz
# ---------- forced augs ----------
afz=collections.defaultdict(list)
for r in load('aug_forced.jsonl'):
    afz[r['name']].append({'depth':r['depth'],'dead':r['dead'],'ending':r['ending'],'secret':(r['roomsEntered'].get('Abandoned Freight Harbor',0)+r['roomsEntered'].get('Inverted City',0)),'fights':len(r['fights']),'retreats':sum(f['outcome']=='retreat' for f in r['fights']),'hp_lost':sum(f['taken'] for f in r['fights']),'kills':r['kills'],'maxDesync':r['maxDesync']})
base=[r['depth'] for r in afz['none']]; bm=st.mean(base)
out=[]
for a,v in afz.items():
    d=[r['depth'] for r in v]
    m=st.mean(d)
    se=math.sqrt(st.pvariance(d)/len(d)+st.pvariance(base)/len(base))
    out.append({'aug':a,'n':len(v),'depth_mean':round(m,1),'delta_vs_none':round(m-bm,1),'delta_ci':round(1.96*se,1),'depth_median':st.median(d),'death_pct':pct(sum(r['dead'] for r in v),len(v)),
      'reach60':pct(sum(1 for x in d if x>=60),len(v)),'ending_pct':pct(sum(1 for r in v if r['ending']),len(v)),'secret_per_run':round(st.mean(r['secret'] for r in v),2),
      'retreats_per_run':round(st.mean(r['retreats'] for r in v),2),'kills_per_run':round(st.mean(r['kills'] for r in v),1),'max_desync_mean':round(st.mean(r['maxDesync'] for r in v),1)})
R['augs_forced']=sorted(out,key=lambda x:-x['depth_mean'])
json.dump(R,open('summary.json','w'),indent=1)
print('ok')
