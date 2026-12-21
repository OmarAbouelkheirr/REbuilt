# REBOOT round two | The cart can win and crash on the same run

20 December 2026 · feat/hackathon-final · c0d60e1

**Keep the two-player Dispatch pitch. Make one completed run the unit of proof.** The strongest demo failure I found is a correct-looking guard earning chapter credit before the cart reports three materials still aboard. The strongest adaptation failure is a child being invited to switch to the only editor already on screen.

## What I tested

- **UI play.** Ran npm run dev:game and Playwright Chromium at 1440 × 900 CSS pixels. Used the pilot.spec.ts approach with chapter presets, store profiles, simulated shutdown and repair, openCode, accelerated ticks and cleared dialogue. Carried the actual learning path into the Chapter 4 preset. Used UI actions including DOM button activation and keyboard text entry. Inspected all 11 screenshots below. These were checkpoint runs, bypassing onboarding, travel controls and normal chapter transitions. No human timing or learning claims.
- **Simulation probes.** Separate Playwright page importing this branch's session and store through Vite. Used fresh Chapter 4 worlds, setProgramSource, runProgram and world.tick, without rendering or editing mission flags. These cover the rest of Chapter 4 independently of editor choice. Results below distinguish these from UI runs.
- **Source only.** Later missions, preview acceptance, downshifts and Python tutoring policy. No live model session, Arabic evaluation, full campaign or independent rerun of the supplied test count. Paths below start at src/game unless stated. Compared the prior Astra review and merged plan. Dev server stopped.

## Three routes through the pilot

| Profile | Chapter 3 | Chapter 4 | What changed |
|---|---|---|---|
| under_10 + first_time | [Cards only](kid3.png). Reversed four cards with six Move up presses. One clean delivery. | [Cards](kid4.png). Times started at 3, More to 4, Run. One clean loop. [Counter transition](kidafter.png) showed Blocks only, a Meet your blocks overlay and a Try it / Maybe later invitation to use Blocks. | The arithmetic question works. Reordering by arrows is busywork when the mission panel already spells out every step. The first real decision should be predicting what Drop does with empty cargo. |
| 18_plus + programmer | [Code](adult3.png) with Cards, Blocks and Guided available. Replaced the reversed route and ran it successfully. | [Code](adult4.png). Wrapped the same route in repeat 4 times. [Counter](adultafter.png) stayed in Code, dropped Cards, offered no promotion. The new script says three trips while the trace still shows four from the last job. | Immediate control works. The expert solves the same division and receives the same replacement template. Label the trace as previous run or reset it on assignment. Give experts a throughput constraint. |
| 10_13 + blocks | [Blocks only](middle3.png). Ran the scrambled stack as prompted. Got one runtime error and no completion. Jumped to Chapter 4 with that evidence. | [Wrap route in Repeat](middle4.png) produced 3. [After Run](middleafter.png) the HUD showed 12/16 split across lines. No switch offer. The coach still says to wrap the route after the button disappears. | A partial delivery is a useful puzzle. Show “12 delivered, 4 short. Change the 3 or run again?” Keep this feedback beside the stack. |

**The ladder changes presentation, instructions and access.** It also changes how much construction is automated. It does not select different win conditions here. See learningPath.ts:335–347,416–453 and content/missions.ts:390–403,435–481. Experts bypass offers. Two clean scores at least 85 can unlock an offer below the ceiling, three below 50 can suggest easing after completed work (learningPath.ts:453–493). A player stuck on one objective can see a tip after an error or three attempts (ui/Terminal.tsx:329–331,382–398). They cannot accumulate three low completions there.

**Fix the false choice.** The novice's stored level is Cards. The counter's minimum is Blocks. The offer calculation promotes the stored level to Blocks even though the minimum already put the player there (learningPath.ts:434–472, ui/Terminal.tsx:256–267,389–398). Explain “Cards taught the route. Blocks let you count.” Save the offer for a visible change, or explicitly ask whether to keep Blocks for future simple routes. Preview is an extra pane, not a fifth tab. The existing tests/e2e/pilot.spec.ts:3–75 exercises defer/reopen/accept for under_10 + blocks with seeded evidence, a different case from the child above.

## What help actually did

In a fresh middle-profile loop run, [Hint](middlehint.png) suggested counting one trip. Before even running, the stored row read runs 0, helped true, helpClass solution. The first hint costs all 35 independence points, capping a clean completion at 65, below 85. Meanwhile the visible mission instructions can reveal the entire Chapter 3 route for free. See content/missions.ts:394,442–444,1340–1347 and learningPath.ts:306–320. Classify the first observation prompt as clarify/concept. Reserve solution for the explicit four-repeat answer.

[Ask HUB](middlehub.png) replaced the workspace with an offline message telling the player to start a local server. Keep the editor accessible and offer the next local clue there. The same tab appeared for the other profiles. I did not receive a model answer. The pilot uses its own coach, while the comment-inserting LessonCoach is gated by !task (ui/Terminal.tsx:382–419). The Python ladder limits escalation and separates diagnostics (ai-server/app/agent/hint_ladder.py:59–67,100–106). Quick Explain More calls requestHint before sending (ui/AssistantPanel.tsx:202–215), so a local solution penalty can precede a shallow reply. Test that path separately from typed prompts.

## Plan corrections from simulation

1. **Confirmed, with a second failure mode.** Start Chapter 4, run the four-trip route, then initialise trips to 0 and increment and say it after each of three deliveries. Hub route loaded with one free space. Guard every drop with if hub is full then stop, else drop all. The director reached objective index 3, phase offer. Cart-1 was in error with “The hub is full. Cart-1 still carries 3.” The sensor checks zero room, the drop can transfer partially and the lesson leaves one slot (content/missions.ts:129–132,478–481, sim/world.ts:2068–2070,2150–2180).
2. **Confirmed dead branch.** On a fresh equivalent setup, stop followed by an unreachable if hub is full containing stop reached index 3, phase waiting within four ticks. Cargo stayed zero. Concept flags are set at launch (sim/world.ts:1778–1784). Require an observed sensor decision and the right terminal result from Cart-1 in this attempt.
3. **Add the counter to the fix list.** After the four-trip win, set trips to 99 followed by say trips advanced straight to Hub route with no delivery. See content/missions.ts:459–461 and sim/world.ts:1985. Require at least two successful drops paired with reports 1 then 2 in that run. Decide explicitly whether all three are required.
4. **Decide what 16 means.** Two unchanged runs of repeat 3 advanced to Trip counter. This is fair for a cumulative delivery contract (content/missions.ts:440–441). It cannot prove a player calculated four trips. Keep cumulative campaign progress and grade one dispatch separately.
5. **Open and Full saves alone are insufficient.** In that two-run variant, after the counter, free space changed from 4 to 7 over 1,800 idle ticks. The guard then failed with one aboard. Isolate practice storage from background changes through arrival. Log space at decision time. Run one four-unit pickup per state, since the current starter repeats three times (content/missions.ts:147–151). Open must deliver four and finish empty. Full must attempt no drop, stop holding four and report no error. Reset cargo, position, runtime and evidence on retry. Invalidate both checks on source changes. Test a delayed judge click.
6. **Qualify the later fixes.** Functions already require a tagged delivery plus an editable definition. Verify the actual call and the two source arguments at delivery (content/missions.ts:693–726, sim/world.ts:2174–2176). Recovery already links a caught error to later delivery in that runtime. Prove the intended empty node and subsequent valid delivery (content/missions.ts:939–956, sim/world.ts:2174,2211). Keep empty roadside scrap as a labelled drill. Removing the fault alone defeats the exercise.

## Release order for 21–27 December

| Date | Must | Should if green |
|---|---|---|
| 21 | Pin this revision. Turn the five Chapter 4 probes above into regressions. Capture a delayed Full run. | Fix 12/16 wrapping and stale trace labels. |
| 22 | Fix attempt identity, counter and branch grading, storage isolation and misleading Blocks offer. | Extend event attribution to functions and recovery. Require it before showcasing those chapters. |
| 23 | Ship one source-preserving Dispatch with visible pickup, sensor and outcome. Exercise child Blocks and adult Code plus reload. | Expert contract with eight spaces and three loads. Deliver eight and retain four safely. |
| 24 | Feed HUB the latest attempt only. Correct help classification, offline clue and Arabic/English selection. | Ask one transfer question after Dispatch. A printer tray has one space and a four-page job. What must it check? |
| 25 | Evaluate 12 prompts × 2 languages × 2 profiles = 48 cases. Log allowed vs actual rung, answer leaks, grounding, latency and cost. Include repeat turns and Quick Explain More. Observe 4–6 players and freeze. | Show a short unattended shift using the player's saved route. |
| 26 | Regress unit, browser and backend paths. Rehearse the live judge toggle, slow clicks and disconnected route. Record backup. | Display-only chapter numbering and captions. |
| 27 | Fix release blockers only. Verify three clean launches and evidence slide. | Rehearse the distinction between rules, simulation evidence and model output. |

**Later.** Roll out transfer questions after testing the first one, expand the night ledger and build more variants. Protect the live proof and honest AI measurements before spending rehearsal time on presentation. The most useful observed-play question is whether a player can explain why one free space is unsafe for four units without a hint.
