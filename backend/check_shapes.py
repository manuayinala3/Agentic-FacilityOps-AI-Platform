import urllib.request, json

BASE = 'http://127.0.0.1:8000'

def get(url):
    with urllib.request.urlopen(url, timeout=5) as r:
        return json.loads(r.read())

print('=== Full KPI keys ===')
kpis = get(BASE + '/api/energy/kpis?facility_id=FAC-001')
print(json.dumps(kpis, indent=2))

print()
print('=== Full Dept Heads response (top level) ===')
dh = get(BASE + '/api/dept-heads')
if isinstance(dh, list):
    print('Type: LIST, len =', len(dh))
    if dh:
        print('First item keys:', list(dh[0].keys()))
        print(json.dumps(dh[0], indent=2))
elif isinstance(dh, dict):
    print('Type: DICT, keys =', list(dh.keys()))
    for k, v in dh.items():
        if isinstance(v, list) and v:
            print(f'  {k}[0] keys:', list(v[0].keys()))
            print(json.dumps(v[0], indent=2))
        else:
            print(f'  {k}:', v)

print()
print('=== Full Recommendations sample ===')
recs = get(BASE + '/api/energy/recommendations?facility_id=FAC-001')
if isinstance(recs, dict):
    print('Dict keys:', list(recs.keys()))
    rlist = recs.get('recommendations', [])
    if rlist:
        print('First rec keys:', list(rlist[0].keys()))
        print(json.dumps(rlist[0], indent=2))
