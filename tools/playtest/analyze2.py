import json, statistics as st, math, collections
exec(open('analyze.py').read().split("R={}")[0])
R=json.load(open('summary.json'))
def weapons_forced(f):
    wfz=collections.defaultdict(list)
    for r in load(f):
        wfz[r['name']].append({'depth':r['depth'],'dead':r['dead'],'ending':r['ending'],'fights':[x for x in r['fights'] if not x['boss']],'boss':[x for x in r['fights'] if x['boss']]})
    out=[]
    for w,v in wfz.items():
        d=[r['depth'] for r in v]; fs=[x for r in v for x in r['fights']]; bs=[x for r in v for x in r['boss']]
        out.append({'weapon':w,'n':len(v),'depth_mean':round(st.mean(d),1),'depth_ci':round(ci(d),1),'depth_median':st.median(d),'death_pct':pct(sum(r['dead'] for r in v),len(v)),
          'reach60':pct(sum(1 for x in d if x>=60),len(v)),'ending_pct':pct(sum(1 for r in v if r['ending']),len(v)),
          'kill_pct':pct(sum(x['outcome']=='kill' for x in fs),len(fs)),'retreat_pct':pct(sum(x['outcome']=='retreat' for x in fs),len(fs)),'fight_death_pct':pct(sum(x['outcome']=='death' for x in fs),len(fs)),
          'dmg_per_turn':round(sum(x['dealt'] for x in fs)/sum(x['turns'] for x in fs),2),'turns_per_kill':round(st.mean([x['turns'] for x in fs if x['outcome']=='kill']),2),'hp_lost_per_kill':round(st.mean([x['taken'] for x in fs if x['outcome']=='kill']),1),
          'boss_fights':len(bs),'boss_kill_pct':pct(sum(x['outcome']=='kill' for x in bs),len(bs))})
    return sorted(out,key=lambda x:-x['depth_mean'])
def augs_forced(f):
    afz=collections.defaultdict(list)
    for r in load(f):
        afz[r['name']].append({'depth':r['depth'],'dead':r['dead'],'ending':r['ending'],'retreats':sum(x['outcome']=='retreat' for x in r['fights']),'kills':r['kills']})
    base=[r['depth'] for r in afz['none']]; bm=st.mean(base); out=[]
    for a,v in afz.items():
        d=[r['depth'] for r in v]; m=st.mean(d)
        se=math.sqrt(st.pvariance(d)/len(d)+st.pvariance(base)/len(base))
        out.append({'aug':a,'n':len(v),'depth_mean':round(m,1),'delta_vs_none':round(m-bm,1),'delta_ci':round(1.96*se,1),'death_pct':pct(sum(r['dead'] for r in v),len(v)),'ending_pct':pct(sum(1 for r in v if r['ending']),len(v)),'retreats_per_run':round(st.mean(r['retreats'] for r in v),1),'kills_per_run':round(st.mean(r['kills'] for r in v),1)})
    return sorted(out,key=lambda x:-x['depth_mean'])
def archetypes(f):
    arch=collections.defaultdict(list)
    for r in load(f): arch[r['name']].append({'depth':r['depth'],'dead':r['dead'],'ending':r['ending'],'endingDepth':r['endingDepth'],'inst':len(r['installed']),'infra':r['sourcesArrived'].get('infra',0),'src':sum(r['sourcesArrived'].values()),'retreats':sum(x['outcome']=='retreat' for x in r['fights']),'fights':len(r['fights'])})
    out=[]
    for k,v in arch.items():
        d=[r['depth'] for r in v]
        out.append({'name':k,'n':len(v),'depth_mean':round(st.mean(d),1),'depth_ci':round(ci(d),1),'depth_median':st.median(d),'death_pct':pct(sum(r['dead'] for r in v),len(v)),'ending_pct':pct(sum(1 for r in v if r['ending']),len(v)),
          'clinic_pct':pct(sum(1 for r in v if r['infra']),len(v)),'clinic_per_run':round(st.mean(r['infra'] for r in v),3),'sources_per_run':round(st.mean(r['src'] for r in v),2),'rooms_per_source':round(sum(d)/max(1,sum(r['src'] for r in v)),1),
          'retreat_share_pct':pct(sum(r['retreats'] for r in v),sum(r['fights'] for r in v))})
    return sorted(out,key=lambda x:-x['depth_mean'])
R['weapons_forced_fighter']=weapons_forced('weapon_forced_fighter.jsonl')
R['augs_forced_fighter']=augs_forced('aug_forced_fighter.jsonl')
R['archetypes_fighter']=archetypes('archetype_fighter.jsonl')
R['signal_chaser']=archetypes('signal_chaser.jsonl')
R['archetypes_cautious_extra']=archetypes('archetype.jsonl')
json.dump(R,open('summary.json','w'),indent=1)
for k in ['weapons_forced_fighter','augs_forced_fighter','archetypes_fighter','signal_chaser','archetypes_cautious_extra']:
    print('==',k)
    for x in R[k]: print(x)
