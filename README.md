# Map finder

[![Search for a map and see it drawn tile by tile](media/film.webp)](https://opentaggames.github.io/map-finder/)

**[Find a map](https://opentaggames.github.io/map-finder/)**: type a name, a maker, a number or an idea such as "small neutral flag map with portals and no spikes", "long lanes, boosts behind the base" or "like Pilot". Every map is drawn at its true tiles. One click shows it large, with zoom, pan and the wires from buttons to gates and between portals. A double click opens the map's own page.

**Play now** on a card opens the map in [Rolling flags](https://opentaggames.github.io/rolling-flags-rs/), against bots: the whole map travels in the address, no server holds it. **More filters** opens sliders for size, the way between the flags, the narrowest place and every kind of piece, with the number of maps that fit beside them. The whole search is in the address, so you can send it as a link. For 122 maps the page also tells how they play: length, captures, flag time, returns and pops against the average, and where on the map players pop.

90,887 maps from [Fortunate Maps](https://fortunatemaps.herokuapp.com), the community's map site, measured one by one.

## What is in here

| Part | What |
|---|---|
| `docs/data/maps.json` | one entry a map: number, name, mode, size, floor, symmetry, pieces, steps between the flags, narrowest place, and which earlier map has the same tiles or the same walls |
| `docs/data/tiles/` | every map at its true tiles with its button and portal wires, 64 maps a file, loaded only for the maps on screen |
| `docs/data/more.json` | maker, boosts behind a base and games played, one entry a map |
| `docs/data/plays.json`, `heat.bin` | how 122 maps were played, and where players popped on them; sums only |
| `docs/packs/` | twelve of our own texture packs, which draw the maps |
| `lists/` | 1,000 maps with two flags and 1,000 with a neutral flag that are most like the maps of real public games and score well, and 300 each of small, middle and large ones, as tables with links |
| `tools/measure.py` | measures any map written as text, or a whole collection |
| `tools/tiles.py` | writes the tiles, makers and play counts the page shows; `tools/leftout.txt` names the makers who asked to be left out |
| `tools/plays.py` | joins the sums of played matches to the maps, by their tiles, else by name and maker |
| `tools/fetch.py` | gets maps you chose from their own pages: one request every five seconds, 50 maps a run, nothing twice, and it stops at the first error |
| [QUALITY.md](QUALITY.md) | how the score is made, how little it says about fun, and how to use your own weights |

`docs/data/maps.json` holds one long list a field. The numbers in `n` are the steps from one map number to the next, which keeps the file small: add them up. A 0 in `same_as` or `same_walls_as` means that no earlier map is the same. The lists hold one map of each set of copies.

12,143 maps have exactly the tiles of an earlier one, also when it is turned, mirrored or the teams are swapped. 23,988 have the same walls as an earlier one. 4,477 maps show only their number, because their name is empty, insulting, or may be the name of a player.

## The match numbers

They come from [TagPro Analytics](https://tagpro.eu), which collects public matches and offers them for analysis. Please credit that site too when you use them. We hold about 200,000 of its newest matches, not all of them. A map shows numbers when 30 or more of those were public matches on it; each figure says how many. The average it is held against is that of all these public matches with the same kind of flag. With fewer than 100 matches a difference must be larger before the page puts it into words.

- The length of a match and the time a flag is held are the middle value. Captures, returns and pops are averages a match. "Ended three or more apart" is the share of matches with that final difference.
- The colours over a map count pops of both teams in squares of 3 by 3 tiles, in public and private matches.
- "Games in all" is another number: the count since the beginning, from that site's list of maps, for 657 maps.
- No player, no single match and no date is in these files.

## What is not in here, and why

- **The map files.** The maps belong to their makers, and the site states no licence for them. The tiles here are what the page needs to draw them, not files to upload or play.
- **Ratings.** We have no likes or ratings for these maps. We have play counts for 657 of them only, from public games, so "Games played in all" orders just those.
- **Lanes and start distances.** The number of ways is not counted, only the narrowest place between the flags. Starts lie in files we did not read for all maps.

The site has no page with terms and no robots file (looked up in December 2026). So nothing forbids fetching, and nothing allows it either. Please keep the slow pace of `fetch.py`.

Each map shows its maker's name as the map site shows it publicly. Is your map or your name here and you do not want that? Open an issue with the map number or the name, and we take it out.

## Licence

[CC BY 4.0](LICENSE) for the measurements and texts, [MIT](LICENSE-CODE) for the code. Neither covers the maps, their tiles or their names. This is an unofficial fan project, not made by the makers of the game or of the map site.
