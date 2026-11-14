path = r'app\static\index.html'
with open(path, 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Remove lines 373-411 (0-indexed: 372-410 inclusive) - the orphaned hidden SVG block
# These are the placeholder div with old SVG + duplicate zone inspector IDs
del lines[372:411]  # removes lines 373-411 (1-indexed)

with open(path, 'w', encoding='utf-8') as f:
    f.writelines(lines)

print(f"Done. File now has {len(lines)} lines.")
# Verify removal
for i, l in enumerate(lines[370:378], start=371):
    print(f"{i}: {l.rstrip()}")

