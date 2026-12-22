# The score, and where it fails

The score goes from 0 to 100. It looks at the map only, never at votes or plays.

| Part | Counts | Nothing | Full |
|---|---|---|---|
| Size: floor a ball can reach | 25 | 150 tiles | 1,100 tiles |
| Shape of the walls: wall edges against an empty square of the same floor | 20 | 1.15 times | 3.2 times |
| Kinds of pieces | 20 | none | 5 kinds |
| Number of pieces, each kind up to a limit | 15 | none | 24 |
| Flags and starts for both teams | 10 | missing | there |
| Symmetry: tiles that match their partner | 10 | 60% | 95%, and only on a map with walls and pieces |

A map with fewer than 250 tiles of floor never gets more than 39.

## Does it agree with what people play?

Hardly. These numbers come from an earlier check with real games:

- It tells maps that were played a lot from maps that were played little in 71 of 100 pairs. By luck it would be 50. A good part of that is only size and age.
- It does not tell which of the played maps people like. We measured liking by who stays to the end and who plays again. The link was -0.10 on 72 maps, where 0 means none and 1 means perfect.
- Approval on the map site: 0.09 on 18 maps. That is nothing either.
- A second estimate used simulated games and the shape of the map. It reached 0.30 on casual maps it had not seen, and none on ranked maps.

So use it to skip empty boxes and unfinished maps. Do not use it to choose between two good maps. Play them.

## How the lists are sorted

Thousands of maps reach 100 points, many of them giant or odd. So the lists and the page also ask how close a map is to the maps of real public games, in floor, way between the flags, narrowest place, walls and pieces. The range comes from the maps with 150 games or more; it is `PLAYED` in `tools/make.py`. This finds more of what is played already. New ideas stand further down.

## Weak sides

- Large maps win. A brilliant small map gets fewer points than a dull large one.
- It counts pieces and does not see whether they make sense where they stand.
- The narrowest place, the way between the flags and the copies are measured, but they do not count toward the score.
- Buttons, portals and start circles from the JSON files were not read. A portal is only a piece here, and no way through.

## Your own weights

Move the bars on the page, or in Python:

```python
from measure import measure, score
facts = measure(rows, 'ctf')
print(score(facts, {'size': 5, 'walls': 40}))
```

If you find weights that agree better with what people play, please open an issue and show how you checked.
