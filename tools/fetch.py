"""python3 tools/fetch.py 93653 83696 ...     or     python3 tools/fetch.py --list lists/top-300-two-flags-small.csv 20
Gets chosen maps (PNG and JSON) from their own page into maps/. One request every five seconds, 50 maps a run at most, and nothing twice.
It stops at the first error. The maps belong to their makers: look at a map's page and name its maker when you use it."""
import csv, os, sys, time, urllib.error, urllib.request
SITE, GAP, MOST = 'https://fortunatemaps.herokuapp.com', 5, 50
a = sys.argv[1:]
if a[:1] == ['--list'] and len(a) > 1:
    with open(a[1], encoding='utf-8') as f: ids = [r['number'] for r in csv.DictReader(f)][:int(a[2]) if len(a) > 2 else 10]
else: ids = a
if not ids or not all(i.isdigit() for i in ids): sys.exit(__doc__)
if len(ids) > MOST: sys.exit(f'{MOST} maps a run at most. Please choose.')
os.makedirs('maps', exist_ok=True)
last = 0
for i in ids:
    for kind in ('png', 'json'):
        to = os.path.join('maps', f'{i}.{kind}')
        if os.path.exists(to): continue
        time.sleep(max(0, last + GAP - time.time()))
        try:
            with urllib.request.urlopen(urllib.request.Request(f'{SITE}/{kind}/{i}.{kind}', headers={'User-Agent': 'map-finder/1.0'}), timeout=30) as r: data = r.read(3_000_000)
        except (urllib.error.URLError, OSError) as e: sys.exit(f'Stopped at map {i}: {e}. Try again later.')
        if (data[:4] == b'\x89PNG') != (kind == 'png'): sys.exit(f'Stopped at map {i}: this is not a map file.')
        with open(to + '.part', 'wb') as f: f.write(data)
        os.replace(to + '.part', to); last = time.time()
    print(i, f'{SITE}/map/{i}')
