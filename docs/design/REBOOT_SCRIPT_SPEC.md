# REBOOT Script: language spec v0.1 (N-02)

REBOOT Script is the language machines run in the game. It reads like short English instructions but behaves like real code: lines run in order, blocks are set by indentation, and the same mistakes real programmers make produce the same bugs. Implementation: [`src/script/`](../../src/script/) (lexer, parser, interpreter). Tests: [`tests/unit/script.test.ts`](../../tests/unit/script.test.ts).

## 1. Design rules

| Rule | Meaning |
| --- | --- |
| Forgiving words, strict structure | Synonyms and articles are accepted ("move to the hub" = "go to hub"). Indentation, order and logic are not guessed. |
| One idea per line | Each line is one statement. Blocks end with `:` and their body is indented 4 spaces (tabs are accepted as 4). |
| Actions take time, logic does not | `go to`, `pick up`, `drop`, `wait` and `say` take world time. Conditions and `set` are instant, capped at 200 statements per tick so a runaway loop can't freeze the game. |
| Deterministic | The same program in the same world state always does the same thing (20 Hz fixed tick). |
| Learnable errors | Every diagnostic says what is wrong in plain words, where, and (when possible) offers a one-click fix. |

**Cards first.** New players write programs as step cards ([`src/game/ui/cards.ts`](../../src/game/ui/cards.ts)): one card is one line, and the Repeat control is a `repeat …:` line with the cards indented under it. Cards and text are always the same program. "Edit as text" unlocks after the first loop; code the cards cannot show (if, while, nesting) opens as text.

## 2. Vocabulary (v0.1, Act 1)

| Command | Canonical form | Accepted forms |
| --- | --- | --- |
| Move | `go to <place>` | go back to, move to, drive to, travel to, head to, return to, walk to |
| Load | `pick up materials` / `pick up food` / `pick up 1 food` | load, take, collect, grab, get; `supplies` = `food` |
| Unload | `drop all` | drop off, put down, drop, unload, deliver |
| Pause | `wait 2 seconds` | wait for, sleep |
| Speak | `say "Hello"` | print, show |

**Places** are the script names of buildings and resource piles in the world ("hub", "scrap pile", "warehouse 2"). Clicking an object while the editor is open inserts its name.

**Blocks and expressions:**

| Form | Concept | Unlocked by |
| --- | --- | --- |
| `repeat N times:` | Loops | Library: Loops (Chapter 3, after Cart-1's first delivery) |
| `repeat forever:`, `while <check>:` | Loops (More) | Using a loop successfully |
| `if <check>:` / `else if <check>:` / `else:` | Conditionals | Library: Storage full (Act 1 insight) |
| `set <name> to <value>` | Variables | Parsed in v0.1; taught later |
| `stop` | Ends the program | Always |

Checks: `<place> is full`, `<place> is not empty`, `cargo > 0`, `supplies in hub < 10`, combined with `and` / `or` / `not`. Numbers and quoted text are values.

Keywords from later acts (`when`, `function`, `for`, `try`) are recognised and answered with: *"…is a real programming keyword, but you haven't found it in the Library yet."*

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
