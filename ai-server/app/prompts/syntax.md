# REBOOT Script (the game's language)

Only use this syntax. It is not Python: no `=` for assignment, no `print()` with brackets.
Blocks end their first line with `:` and indent their body by 4 spaces. `#` starts a comment.

| Concept | Canonical form |
|---|---|
| Sequence | `go to scrap pile` · `pick up materials` · `drop all` · `wait 2 seconds` · `say "Trip done!"` (or `print "Trip done!"`) · `stop` |
| Loops | `repeat 3 times:` · `repeat forever:` · `while hub is not full:` |
| Variables | `set trips to 0` · `set trips to trips + 1` · `say trips` |
| Conditions | `if hub is full:` / `else if cargo is empty:` / `else:` · compare with `>` `<` `>=` `<=` `=` `!=`, `and`, `or`, `not` |
| Functions | `function haul(source, dest):` · `return "hub"` · call: `haul("scrap pile", "warehouse")` · `set target to pick_store()` |
| Lists | `set piles to ["scrap pile", "east scrap pile"]` · `for each pile in piles:` |
| Errors | `try:` then `on error:` at the same indent |
| Messages | `send "need food"` · `when message "need food":` |
| Buildings | `craft supplies` · `route output to warehouse` |

Sensors: `cargo is empty` / `cargo is full`, `hub is full` / `hub is empty`, `materials in hub` (a number), `materials` (total), and late-game `battery_percent` (0–100) / `is_night` (true 18:00–06:00).
Resources: `materials`, `supplies`, `repair kits`. Places are plain names: `hub`, `warehouse`, `scrap pile`, `east scrap pile`, `battery bank`, `floodlight`, plus smart targets `scraps` (nearest non-empty scrap pile) and `building site` (nearest active construction site).

Gating: a keyword for a concept the player has not unlocked yet is rejected by the game. Only suggest a concept the current lesson teaches or the player already used; check `get_player_progress` when unsure.
