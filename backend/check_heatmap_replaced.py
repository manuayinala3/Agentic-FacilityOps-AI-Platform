path = r'app\static\index.html'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

# Check for duplicate IDs
import re
ids = re.findall(r'id="([^"]+)"', content)
from collections import Counter
dupes = {k: v for k, v in Counter(ids).items() if v > 1}
if dupes:
    print("DUPLICATE IDs:", dupes)
else:
    print("No duplicate IDs found")

# Check new elements exist
new_checks = [
    'id="dailySubMeterChart"',
    'id="btnStackedBar"',
    'id="btnGroupedBar"',
    'id="stat7dHvac"',
    'id="stat7dLight"',
    'id="stat7dEquip"',
    'id="stat7dPeak"',
    'loadDailySubMeterChart',
    '7-Day Sub-Meter Breakdown',
    'bar-chart-3',
]
for c in new_checks:
    found = c in content
    print(f"  [{'OK' if found else 'MISSING'}] {c}")

# Check old heatmap elements are gone
old_checks = [
    '2D Architectural Energy Heatmap',
    'btnPowerDensity',
    'btnThermalLoss',
    'floor-btn',
    'changeFloorLevel',
]
print("\nOld heatmap elements (should be gone from HTML or only in JS):")
for c in old_checks:
    n = content.count(c)
    # setHeatmapMode and changeFloorLevel can remain in JS - just not in HTML button elements
    print(f"  [{n} occurrences] {c}")

print(f"\nTotal lines: {content.count(chr(10))}")

