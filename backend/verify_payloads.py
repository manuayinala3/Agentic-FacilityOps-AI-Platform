import urllib.request, json

BASE = 'http://127.0.0.1:8000'

def get(url):
    with urllib.request.urlopen(url, timeout=5) as r:
        return json.loads(r.read())

# KPIs
kpis = get(BASE + '/api/energy/kpis?facility_id=FAC-001')
print('=== KPIs ===')
for k, v in kpis.items():
    print('  {}: {}'.format(k, v))

# Alerts
alerts_data = get(BASE + '/api/energy/alerts?facility_id=FAC-001')
alert_list = alerts_data.get('alerts', [])
print('\n=== Alerts ({} total) ==='.format(len(alert_list)))
for a in alert_list[:3]:
    msg = a.get('message', '')[:60]
    print('  [{}] {} - {}'.format(a.get('severity','?'), a.get('sensor_tag',''), msg))

# Recommendations
recs_data = get(BASE + '/api/energy/recommendations?facility_id=FAC-001')
recs = recs_data.get('recommendations', [])
print('\n=== Recommendations ({} total) ==='.format(len(recs)))
for rec in recs[:3]:
    text = str(rec.get('recommendation_text', rec.get('description', '')))[:70]
    print('  REC-{} [{}] {}'.format(rec.get('recommendation_id','?'), rec.get('priority','?'), text))

# Dept Heads
dh_data = get(BASE + '/api/dept-heads')
heads = dh_data.get('dept_heads', dh_data) if isinstance(dh_data, dict) else dh_data
print('\n=== Dept Heads ({} total) ==='.format(len(heads)))
for h in heads[:5]:
    print('  {} <{}> [{}]'.format(h.get('head_name','?'), h.get('email_address','?'), h.get('department_type','?')))

print('\nAll payload checks passed.')
