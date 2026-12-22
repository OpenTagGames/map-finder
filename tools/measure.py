"""python3 tools/measure.py map.txt     facts and score of one map written as text, one line a row
python3 tools/measure.py --all maps.tsv.gz out.tsv [processes]     a whole collection: number, mode, rows joined by |

Characters: # wall, 7 9 1 3 slanted walls, space outside, . floor, R B Y flags, [ ] end zones, r b spawn tiles, Q any other start, o m n boosts, @ bomb, * spike,
% power-up, p portal, g h j k gates, x button, ( ) and plus-minus team tiles, G gravity well. Needs no library."""
import gzip, hashlib, sys
from collections import deque

WALLS, SLANT = set('#'), set('7913')
PIECES = {'boosts': 'omn', 'bombs': '@', 'spikes': '*', 'powerups': '%', 'gates': 'ghjk', 'buttons': 'x', 'portals': 'p', 'team_tiles': '()\u00b1', 'gravity': 'G'}
CAPS = {'boosts': 8, 'bombs': 4, 'spikes': 10, 'powerups': 4, 'gates': 4, 'buttons': 4, 'portals': 4, 'team_tiles': 4, 'gravity': 3}
SWAP = {**dict(zip('RBrbmnhj()[]', 'BRbrnmjh)(][')), 'k': 'k'}
# the slanted wall after a mirror left to right, and after swapping rows and columns
MIRROR, FLIP = dict(zip('7913', '9731')), dict(zip('7913', '7193'))
WAYS = ((1, 0), (-1, 0), (0, 1), (0, -1))
FIELDS = ['id', 'mode', 'width', 'height', 'floor', 'symmetry', 'match', *PIECES, 'flag_steps', 'narrowest', 'wall_shape', 'basics', 'same', 'same_walls']


def turned(rows):
    """the map in all eight turns and mirrors"""
    out = []
    for _ in range(2):
        rows = [''.join(MIRROR.get(c, c) for c in reversed(r)) for r in rows]
        for _ in range(4):
            rows = [''.join(FLIP.get(c, c) for c in col) for col in zip(*rows)]                 # rows and columns change places
            rows = [''.join(MIRROR.get(c, c) for c in reversed(r)) for r in rows]               # then a mirror: a quarter turn
            out.append(rows)
    return out


def marks(rows):
    """two short names: one is equal for maps with the same tiles, the other for maps with the same walls. Turns, mirrors and swapped teams count as the same"""
    top, bottom = [i for i, r in enumerate(rows) if r.strip()], [i for r in rows for i, c in enumerate(r) if c != ' ']
    if not top:
        return '', ''
    rows = [r[min(bottom):max(bottom) + 1] for r in rows[top[0]:top[-1] + 1]]
    short = lambda s: hashlib.sha256(s.encode()).hexdigest()[:12]
    every = turned(rows)
    full = min('|'.join(r) for q in every for r in (q, [''.join(SWAP.get(c, c) for c in x) for x in q]))
    walls = min('|'.join(''.join(c if c in '#7913 ' else '.' for c in x) for x in q) for q in every)
    return short(full), short(walls)


def narrowest(rows, w, h, a, b, steps, most=12):
    """the fewest tiles that would close every way from a to b (gates count as open, spikes as closed, portals are not used). Counted up to `most`.
    The tiles right round a and b do not count: one tile has only four neighbours, so every map would have a narrow place there"""
    free = [[c not in '#7913* ' for c in r] for r in rows]
    if not free[a[1]][a[0]] or not free[b[1]][b[0]]:
        return 0
    def area(t, steps):
        got, edge = {t}, [t]
        for _ in range(steps):
            edge = [u for x, y in edge for dx, dy in WAYS for u in [(x + dx, y + dy)] if 0 <= u[0] < w and 0 <= u[1] < h and free[u[1]][u[0]] and u not in got and not got.add(u)]
        return got
    far = max(0, min(5, (steps - 2) // 3))
    A, B = area(a, far), area(b, far)
    if A & B: return 0
    came, went = {}, {}   # the ways found so far: from where each tile is entered, to where it is left
    ends = {a, b}
    for n in range(most):
        # a tile may be used by one way only; a search may walk an older way backwards and so undo a part of it
        start = (a, 0); back = {start: None}; q = deque([start]); hit = None
        while q and hit is None:
            t, inside = q.popleft()
            x, y = t
            if t != a and inside == 1 and t in came:                       # entered a used tile: only back along its way
                nxt = [(came[t], 0)] if came[t] != a else []
            else:
                nxt = []
                for u in [(p + dx, q_ + dy) for p, q_ in (A if t == a else (t,)) for dx, dy in WAYS]:
                    if u in B: u = b
                    if 0 <= u[0] < w and 0 <= u[1] < h and free[u[1]][u[0]] and u not in A and went.get(t) != u and not (t == a and came.get(u) == a):
                        nxt.append((u, 1))
                if t in came and came[t] != a and inside == 0:
                    nxt.append((came[t], 0))
            for s in nxt:
                if s[0] == b and s[1] == 1:
                    back[s] = (t, inside); hit = s; break
                if s not in back:
                    back[s] = (t, inside); q.append(s)
        if hit is None:
            return n
        steps, s = [], hit
        while back[s] is not None:
            steps.append((back[s], s)); s = back[s]
        gone, new = [], []
        for (t, _), (u, forward) in steps:
            (new if forward else gone).append((t, u) if forward else (u, t))
        for t, u in gone:                                                  # this piece of an older way is undone
            if went.get(t) == u: del went[t]
            if came.get(u) == t: del came[u]
        for t, u in new:
            if t not in ends: went[t] = u
            if u not in ends: came[u] = t
    return most


def measure(rows, mode):
    w, h = max(map(len, rows)), len(rows)
    rows = [r.ljust(w) for r in rows]
    at = lambda x, y: rows[y][x] if 0 <= x < w and 0 <= y < h else '#'
    solid = lambda c: c in WALLS or c in SLANT
    find = lambda s: [(x, y) for y, r in enumerate(rows) for x, c in enumerate(r) if c in s]
    first = find('RBYrbQ[]') or [(x, y) for y in range(h) for x in range(w) if not solid(rows[y][x])]
    seen, q = set(first), list(first)
    while q:
        x, y = q.pop()
        for dx, dy in WAYS:
            u = (x + dx, y + dy)
            if u not in seen and 0 <= u[0] < w and 0 <= u[1] < h and not solid(rows[u[1]][u[0]]):
                seen.add(u); q.append(u)
    count, edge = {}, 0.
    for x, y in seen:
        c = rows[y][x]; count[c] = count.get(c, 0) + 1
        for dx, dy in WAYS:
            n = at(x + dx, y + dy)
            if solid(n): edge += 1.5 if n in SLANT else 1
    has = lambda s: sum(count.get(c, 0) for c in s)
    f = {'mode': mode, 'width': w, 'height': h, 'floor': len(seen), **{k: has(s) for k, s in PIECES.items()}}
    # symmetry: the share of open tiles whose partner is the same kind, with the teams changed
    kind = lambda c: '#' if solid(c) else c
    best = ('none', 0.)
    for name, to in (('half turn', lambda x, y: (w - 1 - x, h - 1 - y)), ('left and right', lambda x, y: (w - 1 - x, y)), ('top and bottom', lambda x, y: (x, h - 1 - y))):
        good = sum(kind(SWAP.get(rows[y][x], rows[y][x])) == kind(at(*to(x, y))) for x, y in seen)
        if seen and good / len(seen) > best[1]: best = (name, good / len(seen))
    f['symmetry'], f['match'] = best[0] if best[1] >= .9 else 'none', round(best[1], 2)
    f['wall_shape'] = round(edge / (4 * len(seen) ** .5), 2) if seen else 0
    # from flag to flag, or from the neutral flag to an end zone
    a, b = (find('R'), find('B')) if mode == 'ctf' else (find('Y'), find('[]'))
    f['flag_steps'], f['narrowest'] = 0, 0
    if a and b:
        far, q = {a[0]: 0}, deque([a[0]]); goals = set(b); end = None
        while q:
            t = q.popleft()
            if t in goals: end = t; break
            for dx, dy in WAYS:
                u = (t[0] + dx, t[1] + dy)
                if u not in far and u in seen and rows[u[1]][u[0]] not in '* ':
                    far[u] = far[t] + 1; q.append(u)
        if end: f['flag_steps'], f['narrowest'] = far[end], narrowest(rows, w, h, a[0], end, far[end])
    team = lambda s, home: bool(has(s) or has(home))
    ends_ok = has('[') and has(']')
    flags = has('R') and has('B') if mode == 'ctf' else has('Y') and ends_ok
    spawns = team('r', 'R' if mode == 'ctf' else '[') + team('b', 'B' if mode == 'ctf' else ']')
    f['basics'] = (6 if flags else 0) + 2 * spawns
    f['same'], f['same_walls'] = marks(rows)
    return f


def score(f, weights=None):
    """0 to 100 from the facts. See QUALITY.md: it knows a real arena from an empty box, and little more"""
    W = {'size': 25, 'walls': 20, 'variety': 20, 'amount': 15, 'basics': 10, 'symmetry': 10, **(weights or {})}
    ramp = lambda v, lo, hi: max(0, min(1, (v - lo) / (hi - lo)))
    kinds, amount = sum(f[k] > 0 for k in PIECES), sum(min(f[k], c) for k, c in CAPS.items())
    p = {'size': ramp(f['floor'], 150, 1100), 'walls': ramp(f['wall_shape'], 1.15, 3.2), 'variety': ramp(kinds, 0, 5), 'amount': ramp(amount, 0, 24), 'basics': f['basics'] / 10}
    p['symmetry'] = ramp(f['match'], .6, .95) * ramp(20 * p['walls'] + 20 * p['variety'] + 15 * p['amount'], 0, 25)
    total = 100 * sum(W[k] * p[k] for k in p) / max(1e-9, sum(W.values()))
    return round(min(total, 39) if f['floor'] < 250 else total), p


def line(l):
    n, mode, rows = l.rstrip('\n').split('\t')
    f = {'id': n, **measure(rows.split('|'), mode)}
    return '\t'.join(str(f[k]) for k in FIELDS) + '\n'


if __name__ == '__main__':
    if len(sys.argv) > 3 and sys.argv[1] == '--all':
        from multiprocessing import Pool
        with (gzip.open if sys.argv[2].endswith('.gz') else open)(sys.argv[2], 'rt', encoding='utf-8') as src, open(sys.argv[3], 'w', encoding='utf-8') as out, Pool(int((sys.argv + ['4'])[4])) as p:
            out.write('\t'.join(FIELDS) + '\n')
            for r in p.imap(line, src, 200): out.write(r)
    elif len(sys.argv) == 2:
        with open(sys.argv[1], encoding='utf-8') as t: rows = t.read().rstrip('\n').split('\n')
        f = measure(rows, 'nf' if any('Y' in r for r in rows) else 'ctf')
        for k, v in f.items(): print(f'{k:12} {v}')
        s, parts = score(f); print(f'{"score":12} {s}  ({", ".join(f"{k} {v:.0%}" for k, v in parts.items())})')
    else: sys.exit(__doc__)
