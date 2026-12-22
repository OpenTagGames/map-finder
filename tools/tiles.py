"""The exact tiles on the page's cards, the makers and the play counts.
python3 tools/tiles.py --pack <folder of fm-N.json> catalog.jsonl played.tsv maps.jsonl.gz    gathers one input file
python3 tools/tiles.py maps.jsonl.gz [hide.txt] [leftout.txt]                                writes into docs/data/
docs/data/maps.json must be there (make.py). Writes tiles/K.bin (the maps at places 64K to 64K+63 of the index), tiles/front.bin
(the first screen), front.json (facts of the first screen) and more.json (maker, boosts behind a base and games played per map).
A map in a .bin file: width, height (2 bytes each), one byte a tile (see LETTERS), number of buttons, then for each button
its place, the number of gates or bombs it works and their places (all 2 bytes), then the number of portal ways and for each
its two ends and a 1 when it goes both ways, else 0 (all 2 bytes). All .bin files are raw deflate. Needs no library."""
import csv, glob, gzip, json, math, os, re, shutil, struct, sys, zlib
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EACH = 64
LETTERS = ' .#7913*@%pPxghjkomn()\u00b1[]RBYrbQG'   # P is a portal which only receives


def pack(folder, catalog, played, out):
    plays, by_name = {}, {}
    with open(played, encoding='utf-8') as f:
        for r in csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE):
            if r['key'].startswith('fm-'): plays[r['key']] = plays.get(r['key'], 0) + int(r['matches'])
            else: by_name[(r['name'].lower(), r['author'].lower())] = int(r['matches'])
    who = {}
    with open(catalog, encoding='utf-8') as f:
        for l in f:
            c = json.loads(l)
            if c['source'] == 'site': who[c['id']] = (c['author'] or '', c['name'] or '')
    done = set()
    with gzip.open(out, 'wt', encoding='utf-8') as o:
        for p in sorted(glob.glob(os.path.join(folder, 'fm-*.json')), key=lambda p: int(re.findall(r'\d+', os.path.basename(p))[0])):
            with open(p, encoding='utf-8') as f: m = json.load(f)
            i = m['id']; author, name = who.get(i, (m.get('author', ''), m.get('name', '')))
            k = (name.lower(), author.lower())
            n = plays.get(i, 0)
            if k in by_name and k not in done: n += by_name[k]; done.add(k)
            o.write(json.dumps([i, author, m['tiles'], [[l['button'], l['targets']] for l in m.get('links') or []],
                                [[a, b, 1] for a, b in m.get('portals') or []] + [[a, b, 0] for a, b in m.get('oneWay') or []], n], ensure_ascii=False) + '\n')


def record(tiles, links, ways):
    wide = max(map(len, tiles))
    rows = [r.ljust(wide) for r in tiles]
    ys = [y for y, r in enumerate(rows) if r.strip()] or [0]
    xs = [x for r in rows if r.strip() for x in (len(r) - len(r.lstrip()), len(r.rstrip()) - 1)] or [0]
    x0, x1, y0, y1 = min(xs), max(xs), ys[0], ys[-1]
    w, h = x1 - x0 + 1, y1 - y0 + 1
    sends = {tuple(a) for a, _, _ in ways} | {tuple(b) for _, b, both in ways if both}
    cells = bytearray()
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            c = rows[y][x]
            if c == 'p' and sends and (x, y) not in sends: c = 'P'
            k = LETTERS.find(c)
            cells.append(k if k >= 0 else 1)
    inside = lambda p: x0 <= p[0] <= x1 and y0 <= p[1] <= y1
    wires = [(b, [t for t in ts if inside(t)]) for b, ts in links if inside(b)]
    out = struct.pack('<HH', w, h) + bytes(cells) + struct.pack('<H', len(wires))
    for b, ts in wires:
        out += struct.pack('<HHH', b[0] - x0, b[1] - y0, len(ts)) + b''.join(struct.pack('<HH', t[0] - x0, t[1] - y0) for t in ts)
    ways = [w for w in ways if inside(w[0]) and inside(w[1])]
    return out + struct.pack('<H', len(ways)) + b''.join(struct.pack('<5H', a[0] - x0, a[1] - y0, b[0] - x0, b[1] - y0, both) for a, b, both in ways)


def behind(tiles):
    """boosts behind a base: within 12 tiles of a flag or end zone, and farther from the other side than that base is"""
    at = lambda s: [(x, y) for y, r in enumerate(tiles) for x, c in enumerate(r) if c in s]
    boosts, y = at('omn'), at('Y')
    if y: pairs = [(z, y[0]) for z in at('[]')]
    else:
        r, b = at('R'), at('B')
        pairs = [(r[0], b[0]), (b[0], r[0])] if r and b else []
    d = math.dist
    return sum(any(d(o, home) <= 12 and d(o, far) > d(home, far) + 1 for home, far in pairs) for o in boosts)


def score_of(D, i):
    """the start view's order, as page.js ranks it (it only decides which maps are in the two small first files)"""
    pieces = {'boosts': 8, 'bombs': 4, 'spikes': 10, 'powerups': 4, 'gates': 4, 'buttons': 4, 'portals': 4, 'team_tiles': 4, 'gravity': 3}
    ramp = lambda v, lo, hi: max(0, min(1, (v - lo) / (hi - lo)))
    kinds = sum(D[k][i] > 0 for k in pieces); many = sum(min(D[k][i], c) for k, c in pieces.items())
    s, w = ramp(D['floor'][i], 150, 1100), ramp(D['wall_shape'][i], 1.15, 3.2)
    v, a = ramp(kinds, 0, 5), ramp(many, 0, 24)
    sym = ramp(D['match'][i], .6, .95) * ramp(20 * w + 20 * v + 15 * a, 0, 25)
    total = 25 * s + 20 * w + 20 * v + 15 * a + D['basics'][i] + 10 * sym
    if D['floor'][i] < 250: total = min(total, 39)
    d = [abs(D[k][i] - mid) / max(1e-9, (hi - mid) if D[k][i] > mid else (mid - lo)) for k, (lo, mid, hi) in D['played']['nf' if D['nf'][i] else 'ctf'].items()]
    return total - 50 * sum(d) / len(d) - (200 if max(d) > 1 else 0)


def write(path, data):
    z = zlib.compressobj(9, zlib.DEFLATED, -15)
    with open(path, 'wb') as f: f.write(z.compress(data) + z.flush())
    return os.path.getsize(path)


def main(source, hide=None, leftout=None):
    data = os.path.join(ROOT, 'docs', 'data')
    with open(os.path.join(data, 'maps.json'), encoding='utf-8') as f: D = json.load(f)
    lines = lambda p: [l.strip() for l in open(p, encoding='utf-8') if l.strip() and not l.startswith('#')] if p else []
    bad = [re.compile(l, re.I) for l in lines(hide)]
    left = {l.lower() for l in lines(leftout)}
    n, place, numbers = 0, {}, []
    for i, step in enumerate(D['n']):
        n += step; place[f'fm-{n}'] = i; numbers.append(n)
    N = len(numbers)
    got, author, back, plays = [None] * N, [''] * N, [0] * N, [0] * N
    with gzip.open(source, 'rt', encoding='utf-8') as src:
        for l in src:
            number, who, tiles, links, ways, games = json.loads(l)
            i = place.get(number)
            if i is None: continue
            who = re.sub(r'\s+', ' ', re.sub(r'[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]', ' ', who)).strip()[:40]
            if who.lower() in left or '@' in who or re.search(r'https?:|www\.', who) or any(h.search(who) for h in bad): who = ''
            got[i], author[i], back[i], plays[i] = record(tiles, links, ways), who, behind(tiles), games
    if None in got: sys.exit(f'{got.count(None)} maps of the index are not in {source}')
    names = sorted({a for a in author if a}, key=str.lower)
    at = {a: k + 1 for k, a in enumerate(names)}
    out = os.path.join(data, 'tiles')
    shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
    sizes = [write(os.path.join(out, f'{k}.bin'), b''.join(got[k * EACH:(k + 1) * EACH])) for k in range((N + EACH - 1) // EACH)]
    had, first = set(), []
    for i in sorted((i for i in range(N) if D['basics'][i] >= 10 and D['narrowest'][i] and not D['same_walls_as'][i]), key=lambda i: -score_of(D, i)):
        name = D['name'][i].lower()
        if name and name in had: continue
        had.add(name); first.append(i)
        if len(first) == 12: break
    start = write(os.path.join(out, 'front.bin'), b''.join(struct.pack('<I', i) + got[i] for i in first))
    front = {k: ([v[i] for i in first] if isinstance(v, list) and len(v) == N else v) for k, v in D.items()}
    front.update(n=[numbers[i] for i in first], place=first, total=N, authors=[''] + [author[i] for i in first], author=list(range(1, len(first) + 1)),
                 behind=[back[i] for i in first], plays=[plays[i] for i in first])
    for name, what in (('front', front), ('more', {'authors': [''] + names, 'author': [at.get(a, 0) for a in author], 'behind': back, 'plays': plays})):
        with open(os.path.join(data, name + '.json'), 'w', encoding='utf-8') as f: json.dump(what, f, separators=(',', ':'), ensure_ascii=False)
    print(f'{N} maps in {len(sizes)} files, {sum(sizes) + start} bytes; median {sorted(sizes)[len(sizes) // 2]}, largest {max(sizes)}; front.bin {start} bytes; '
          f'{len(names)} makers; {sum(not a for a in author)} maps without one; {sum(p > 0 for p in plays)} maps with a play count')


if __name__ == '__main__':
    if len(sys.argv) == 6 and sys.argv[1] == '--pack': pack(*sys.argv[2:])
    elif 2 <= len(sys.argv) <= 4: main(*sys.argv[1:])
    else: sys.exit(__doc__)
