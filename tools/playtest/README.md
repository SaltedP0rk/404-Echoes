# 404 // ECHOES agent playtest harness

Plays full runs of the real game logic from index.html (Alpha 0.8.8) headlessly in Node.

- `extract_game.py path/to/index.html` writes `game.stripped.js` (the game's own script, art removed).
- `env.js` loads that script in a Node `vm` with a stub page, seeds `Math.random`, and disables only drawing.
- `agent.js` is the heuristic player. It acts only through the game's own functions (chooseRoom, attack, campAct, cyberAct, scavenge, resolveSource...) and only when the matching button would be enabled.
- `experiments.js` / `experiments2.js` define the build styles and controlled tests.
- `node run.js out` runs them on 4 processes (`EXPS=./experiments2.js node run.js out` for the second set).
- `analyze.py`, `analyze2.py`, `tocsv.py` build summary.json and runs.csv.

Requires Node 18+ and Python 3. No npm packages.
