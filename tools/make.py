"""python3 tools/make.py facts.tsv names.tsv [hide.txt]: writes docs/data/maps.json for the page and the lists.
facts.tsv comes from measure.py --all. names.tsv: number, name. hide.txt: patterns, one a line; a map name that fits one is shown as its number only."""
import csv, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from measure import FIELDS, PIECES, score
# what the maps of real public games are like: nearly all of them lie between the first and the last number, the middle one is the median
PLAYED = {"ctf": {"floor": [421.0, 557.0, 899.0], "flag_steps": [21.6, 32.0, 42.0], "narrowest": [6.2, 10.0, 12.0], "wall_shape": [1.73, 2.01, 3.2], "boosts": [4.0, 8.0, 12.0], "bombs": [0.0, 2.0, 6.0], "spikes": [0.0, 2.0, 12.4], "powerups": [1.6, 2.0, 3.0]},
          "nf": {"floor": [683.64, 1069.0, 1512.44], "flag_steps": [12.0, 19.0, 28.28], "narrowest": [6.0, 9.0, 12.0], "wall_shape": [1.82, 2.65, 3.59], "boosts": [6.0, 12.0, 20.56], "bombs": [0.0, 4.0, 8.0], "spikes": [0.0, 1.0, 10.56], "powerups": [0.0, 2.0, 2.0]}}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = 'https://fortunatemaps.herokuapp.com/map/'
hide = [re.compile(l.strip(), re.I) for l in open(sys.argv[3], encoding='utf-8') if l.strip()] if len(sys.argv) > 3 else []
names = {}
for l in open(sys.argv[2], encoding='utf-8'):
    n, name = l.rstrip('\n').split('\t')[:2]
    name = re.sub(r'\s+', ' ', re.sub(r'[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]', ' ', name)).strip()[:60]
    names[n] = '' if any(h.search(name) for h in hide) or '@' in name or re.search(r'https?:|www\.', name) else name
SMALL, LARGE = ({m: v['floor'][0] + (v['floor'][i] - v['floor'][0]) * q + 0 for m, v in PLAYED.items()} for i, q in ((1, .75), (1, 1.15)))
rows = []
with open(sys.argv[1], encoding='utf-8') as f:
    for r in csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE):
        if not r['id'].startswith('fm-') or r['id'] not in names: continue
        for k in FIELDS:
            if k not in ('id', 'mode', 'symmetry', 'same', 'same_walls'): r[k] = float(r[k]) if k in ('match', 'wall_shape') else int(r[k])
        r['n'] = int(r['id'][3:]); r['name'] = names[r['id']]; rows.append(r)
rows.sort(key=lambda r: r['n'])
# the copy group of a map is the lowest number in it
for key in ('same', 'same_walls'):
    first = {}
    for r in rows: first.setdefault(r[key], r['n'])
    for r in rows: r[key + '_as'] = 0 if first[r[key]] == r['n'] else first[r[key]]
SYM = ['none', 'half turn', 'left and right', 'top and bottom']
cols = {'n': [b['n'] - a for a, b in zip([0] + [r['n'] for r in rows], rows)], 'name': [r['name'] for r in rows], 'nf': [int(r['mode'] == 'nf') for r in rows], 'symmetry': [SYM.index(r['symmetry']) for r in rows]}
for k in ['width', 'height', 'floor', 'match', *PIECES, 'flag_steps', 'narrowest', 'wall_shape', 'basics', 'same_as', 'same_walls_as']: cols[k] = [int(r[k]) if r[k] == int(r[k]) else r[k] for r in rows]
with open(os.path.join(ROOT, 'docs', 'data', 'maps.json'), 'w', encoding='utf-8') as f:
    f.write('{"version":1,"source":"%s","symmetry":%s,\n' % (SOURCE, json.dumps(SYM) + ',"played":' + json.dumps(PLAYED)) + ',\n'.join(f'"{k}":' + json.dumps(v, separators=(',', ':'), ensure_ascii=False) for k, v in cols.items()) + '}\n')
def like(r):
    """0 for a map in the middle of the played ones, 1 at the edge, more outside"""
    d = [(r[k] - mid) / max(1e-9, (hi - mid) if r[k] > mid else (mid - lo)) for k, (lo, mid, hi) in PLAYED[r['mode']].items()]
    return max(map(abs, d)), sum(map(abs, d)) / len(d)
KEEP = ['number', 'name', 'link', 'score', 'width', 'height', 'floor', 'symmetry', 'flag_steps', 'narrowest', *PIECES]
def write(name, some):
    with open(os.path.join(ROOT, 'lists', name + '.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(KEEP)
        for r in some: w.writerow([r['n'], r['name'], SOURCE + str(r['n']), r['score'], *[r[k] for k in KEEP[4:]]])
for r in rows: r['score'] = score(r)[0]
good = sorted((r for r in rows if not r['same_walls_as'] and r['basics'] == 10 and r['symmetry'] != 'none' and like(r)[0] <= 1), key=lambda r: (like(r)[1] - r['score'] / 50, r['n']))
for m, words in (('ctf', 'two-flags'), ('nf', 'neutral-flag')):
    g = [r for r in good if r['mode'] == m]; write('top-1000-' + words, g[:1000])
    for size, lo, hi in (('small', 0, SMALL[m]), ('middle', SMALL[m], LARGE[m]), ('large', LARGE[m], 9999)): write(f'top-300-{words}-{size}', [r for r in g if lo <= r['floor'] < hi][:300])
print(len(rows), 'maps;', sum(r['same_as'] > 0 for r in rows), 'with the same tiles as an earlier one;', sum(r['same_walls_as'] > 0 for r in rows), 'with the same walls;', sum(not r['name'] for r in rows), 'without a name;', len(good), 'fit for the lists;', os.path.getsize(os.path.join(ROOT, 'docs', 'data', 'maps.json')), 'bytes')
