import json, csv, glob, os, gzip
OUT='/home/claude/harness/out/'
dst='/mnt/project-files/404-echoes-playtests/runs.csv'
cols=['experiment','config','seed','depth','dead','death_enemy','ending','ending_depth','level','kills','final_weapon','installed','max_desync','fights','retreats','fight_kills','clinic_arrivals','clinic_first_depth','sources_arrived','harbor_visits','city_visits']
with open(dst,'w',newline='') as fh:
    w=csv.writer(fh); w.writerow(cols)
    for f in sorted(glob.glob(OUT+'*.jsonl')):
        for line in open(f):
            r=json.loads(line)
            w.writerow([r['exp'],r['name'],r['seed'],r['depth'],int(r['dead']),(r['death'] or {}).get('enemy',''),r['ending'] or '',r['endingDepth'] or '',r['level'],r['kills'],r['finalWeapon'],'+'.join(r['installed']),r['maxDesync'],len(r['fights']),sum(x['outcome']=='retreat' for x in r['fights']),sum(x['outcome']=='kill' for x in r['fights']),r['sourcesArrived'].get('infra',0),r['firstSourceDepth'].get('infra',''),json.dumps(r['sourcesArrived'],separators=(',',':')),r['roomsEntered'].get('Abandoned Freight Harbor',0),r['roomsEntered'].get('Inverted City',0)])
print(os.path.getsize(dst))
