with open('app/static/index.html', 'r', encoding='utf-8') as f:
    content = f.read()

checks = [
    ('Distribution API parse',  'hvac_pct !== undefined'),
    ('navFacilityName ID',       'id="navFacilityName"'),
    ('navFacilityName JS update','navFacilityName'),
    ('modalFacilityId element',  'id="modalFacilityId"'),
    ('Zone distrib HVAC',        'Chiller Plant (AHU)'),
    ('Zone distrib Lighting',    'Office LED Panels'),
    ('Zone distrib IT',          'Server Racks (IDF-04)'),
    ('Zone distrib Mechanical',  'Roof HVAC Units'),
    ('ZONE_CONFIG all null',     "distrib: null"),
    ('KPI total_energy_mwh',     'total_energy_mwh'),
]

all_ok = True
for name, pattern in checks:
    found = pattern in content
    status = 'OK   ' if found else 'FAIL '
    if not found: all_ok = False
    print(f'  [{status}] {name}')

print()
print('All checks passed!' if all_ok else 'SOME CHECKS FAILED - see above')

