# REBOOT Script: language spec

REBOOT Script is the language machines, buildings, and Nadia's orders run in the game. It reads like short English instructions but behaves like real code: lines run in order, blocks are set by indentation, and the same mistakes real programmers make produce the same bugs. Implementation: [`src/script/`](../../src/script/) (lexer, parser, interpreter). Tests: [`tests/unit/script.test.ts`](../../tests/unit/script.test.ts).

## 1. Design rules

| Rule | Meaning |
| --- | --- |
| Forgiving words, strict structure | Synonyms and articles are accepted ("move to the hub" = "go to hub"). Indentation, order and logic are not guessed. |
| One idea per line | Each line is one statement. Blocks end with `:` and their body is indented 4 spaces (tabs are accepted as 4). |
| Actions take time, logic does not | `go to`, `pick up`, `drop`, `wait` and `say` take world time. Conditions and `set` are instant, capped at 200 statements per tick so a runaway loop can't freeze the game. |
| Deterministic | The same program in the same world state always does the same thing (20 Hz fixed tick). |
| Learnable errors | Every diagnostic says what is wrong in plain words, where, and (when possible) offers a one-click fix. |

**Adaptive editor ladder.** New players start on the rung matching their age and experience — **Cards → Blocks → Blocks with code preview → Guided → Code** ([`src/game/learningPath.ts`](../../src/game/learningPath.ts)) — and move up when they demonstrate mastery. All rungs compile to the same REBOOT Script program.

## 2. Vocabulary

### Hauler & general commands

| Command | Canonical form | Accepted forms |
| --- | --- | --- |
| Move | `go to <place>` | go back to, move to, drive to, travel to, head to, return to, walk to |
| Load | `pick up materials` / `pick up food` / `pick up 1 food` | load, take, collect, grab, get; `supplies` = `food` = `water` |
| Unload | `drop all` | drop off, put down, drop, unload, deliver |
| Pause | `wait 2 seconds` | wait for, sleep |
| Speak / log | `say "Hello"` | print, show |
| Stop | `stop` | stops the program |

### Building commands (Chapters 4–5+)

| Command | Canonical form | Notes |
| --- | --- | --- |
| Produce | `pump water` · `grow food` · `craft repair kit` · `craft supplies` | `craft`, `produce`, `grow`, `pump`, `make` share the same verb |
| Route output | `route output to warehouse` | Also `send output to`, `output to`, `route to` |
| Power switch | `turn on` · `turn off` | Also `switch on`, `switch off` (used by Floodlights and controllable buildings) |

### Delegation orders for Nadia (Chapter 9)

| Form | Meaning |
| --- | --- |
| `nadia.explore("rail yard")` | Sends Nadia to explore a site without blocking the next line |
| `nadia.bring("scrap")` | Tells Nadia what to carry back from her trip |
| `say nadia.found` | Reads what Nadia found (`"nothing"` until she returns) |
| `when nadia returns:` | Runs each time Nadia arrives back in camp |

### Messages (Free Play / advanced)

| Form | Meaning |
| --- | --- |
| `send "need food"` | Broadcasts a message across the camp (requires powered Comm Tower) |
| `when message "need food":` | Runs when a matching message is broadcast |

**Places** are the script names of buildings, resource piles, and exploration sites (`hub`, `warehouse`, `scrap pile`, `east scrap pile`, `north scrap pile`, `roadside scrap`, `battery bank`, `floodlight`, smart targets `scraps` and `building site`, and Nadia's sites `rail yard`, `depot`, `garage`, `convoy`, `far valley`).

### Blocks, expressions & campaign chapters

| Form | Concept | Introduced in |
| --- | --- | --- |
| `go to`, `pick up`, `drop all`, `wait`, `say` | Sequence | Chapter 2 — Fix the Hauler |
| `repeat N times:`, `repeat forever:`, `while <check>:` | Loops | Chapter 3 — Routes, Counters & Decisions |
| `set <name> to <value>` | Variables | Chapter 3 — Routes, Counters & Decisions |
| `if <check>:` / `else if <check>:` / `else:` | Conditionals | Chapter 3 — Routes, Counters & Decisions |
| Building commands (`pump`, `grow`, `craft`, `route output to`, `turn on`/`off`) | Building code | Chapters 4–5 |
| `function name(a, b):` / `return <value>` | Functions | Chapter 5 — Buildings, Functions & Logs |
| `say` / `print` in Report & Logs | Monitoring | Chapter 5 — Buildings, Functions & Logs |
| `set xs to ["a", "b"]` / `for each x in xs:` | Lists | Chapter 6 — Supply Network |
| `try:` / `on error:` | Error handling | Chapter 7 — Never Stop |
| *(Radio decoding puzzle, no code)* | Encoding | Chapter 8 — Radio Tower (Encoding) |
| `nadia.explore(...)` / `nadia.bring(...)` / `nadia.found` / `when nadia returns:` | Delegation | Chapter 9 — Outer Valley |
| `send "..."` / `when message "...":` | Messages | Free Play / advanced |

**Sensors & checks:** `<place> is full`, `<place> is empty`, `cargo is empty`, `cargo is full`, `materials in hub`, `materials`, `battery_percent` (0–100), `is_night` (18:00–06:00), `is_day` (06:00–18:00), combined with `and`, `or`, `not`, and comparisons (`>`, `<`, `>=`, `<=`, `=`, `!=`). Numbers, booleans, lists, and quoted text are values.

## 3. Diagnostics style

| Situation | Example message | Quick fix |
| --- | --- | --- |
| Typo in a command | `"pik" is not a command. Did you mean "pick up"?` | Change to "pick" |
| Common slip | `goto` → "go to"; `until` → `while`; `elif` → `else if` | Replace |
| Unknown place | `There's no place called "hub 3". Click a building or pile in the world to insert its name.` | Closest name |
| Missing `:` / stray `:` | `Only block lines (repeat, while, if, else) end with ":". Remove it.` | Add / remove |
| Empty check | `While what? Add a check, for example "while storage is not full:".` | — |
| Loop that can't change | `This loop has no actions, so nothing will change while it checks. It may never end.` (warning) | — |

Severity: **error** blocks Run; **warning** runs but is flagged; **info** is a tip. Runtime problems (e.g. dropping at a full store) stop the machine on that line with a "?" marker above it in the world and a rust line in the editor.

## 4. Debugger contract

- **Run** starts or restarts from line 1. Editing does not change a running program until Run is pressed again (the editor says so).
- **Step** runs until the next statement starts, then pauses the world.
- **Rewind** scrubs the last 200 statements: line, variables and the machine's position and cargo (shown as a cyan ghost in the world).
- **Watch** shows line, cargo, destination, trips and variables.
- Saves store programs and positions, not the execution point: running machines restart from line 1 on load.

## 5. Examples (20)

```text
# 1  One delivery (Sequence)
go to scrap pile
pick up materials
go to hub
drop all
```

```text
# 2  Synonyms and articles
move to the scrap pile
load materials
return to the hub
unload
```

```text
# 3  Partial load
pick up 1 supplies
```

```text
# 4  Waiting and talking
say "Back in a minute"
wait 3 seconds
```

```text
# 5  Counted loop (Loops)
repeat 3 times:
    go to supply cache
    pick up supplies
    go to hub
    drop all
```

```text
# 6  Supply line that never ends (intended)
repeat forever:
    go to supply cache
    pick up supplies
    go to warehouse
    drop all
```

```text
# 7  The runaway hauler's bug (Chapter 2): a loop with no way out
repeat forever:
    go to road east
    go to road west
```

```text
# 8  While a pile still has something
while scrap pile is not empty:
    go to scrap pile
    pick up materials
    go to hub
    drop all
```

```text
# 9  Stop when storage is full (Conditionals)
repeat forever:
    if hub is full:
        stop
    go to scrap pile
    pick up materials
    go to hub
    drop all
```

```text
# 10 Choose a drop-off
go to scrap pile
pick up materials
if hub is full:
    go to warehouse
else:
    go to hub
drop all
```

```text
# 11 else if
if hub is full:
    go to warehouse
else if warehouse is full:
    say "Everything is full!"
    stop
else:
    go to hub
```

```text
# 12 Sensors in checks
while supplies in hub < 10:
    go to supply cache
    pick up supplies
    go to hub
    drop all
```

```text
# 13 Cargo check
if cargo > 0:
    go to hub
    drop all
```

```text
# 14 Combined conditions
while scrap pile is not empty and hub is not full:
    go to scrap pile
    pick up materials
    go to hub
    drop all
```

```text
# 15 A counter (Variables, taught later)
set trips to 0
repeat 5 times:
    go to scrap pile
    pick up materials
    go to hub
    drop all
    set trips to trips + 1
say trips
```

```text
# 16 Feeding a construction site
go to scrap pile
pick up materials
go to shelter
drop all
```

```text
# 17 Group program: every hauler shares the same route
repeat forever:
    go to east scrap pile
    pick up materials
    go to warehouse
    drop all
```

```text
# 18 Error: unknown place  ->  "There's no place called "hub 3"…"
go to hub 3
```

```text
# 19 Error: block without body  ->  ""repeat" needs at least one indented line under it."
repeat 3 times:
go to hub
```

```text
# 20 Error: keyword not learned yet  ->  "'when' is a real programming keyword…"
when hub is full:
    stop
```

## 6. Out of scope for v0.1

Events (`when`), functions, lists, error handling (`try`) and machine-to-machine messages arrive in later acts, each with its own Library entry and grammar extension.
