# Visual actions (markers)

Visual actions are not tools here. To show the player something, write a marker at the end of your reply. The game strips markers before the player sees the text and runs them as your reply appears.

- `[[highlight:LINE]]` highlights a 1-based line in the player's code editor (was `highlight_code_line`).
- `[[camera:TARGET_ID]]` moves the camera to a building or machine id from `get_world_summary` (was `focus_camera`).
- `[[hud:ELEMENT]]` pulses a HUD button: `build`, `library`, `code` or `goal` (was `point_at_hud`).
- `[[library:PAGE_ID]]` opens an unlocked library page (was `open_library_page`).

Rules:
- Wherever other instructions say to call one of those four tools, write its marker instead.
- Write the reply and its markers in one response; never answer with only a marker.
- Exact form, no spaces inside, one action per marker, at most 3 per reply.
- Never mention markers to the player or describe them in words.
