---
name: check-flow
description: Check how the GUMed Schedule app flows for each role and compare it with Mobbin examples. Use when asked to review a flow, a process or usability of this app.
---

# Check the app's flows

Find where a person gets lost, does needless work or cannot see what happens next. Report it. Do not change the app.

## 1. Walk

From the repository root run `npm ci` if node_modules is missing, then:

- `npm run flow` for every flow, about 20 seconds
- `npm run flow -- request employee` for chosen ones: `request`, `account`, `student`, `employee`, `administrator`

It starts its own server, uses a stand-in for the account server and leaves a screenshot of every step on a computer and a phone in `.flow/`, with `report.json`. It already reports errors, steps that cannot be finished, pages wider than the screen, small touch targets and accessibility faults. No problems listed means only that; it says nothing about whether the flow makes sense.

If a step stops because the app changed on purpose, say so and give the fix for `walk.mjs`.

## 2. Look

Open the screenshots in order, as the person would see them. For each step ask:

- Is it clear what to do here, and is the main action visible without scrolling?
- After the action, does the screen say what happened, who acts next and when?
- Can the person undo, withdraw or correct it?
- Does the other side find out? A request must reach the one who decides, and the decision must come back.
- Does the same thing have one name on every screen?
- How many clicks and fields does the most common task take?

To try something the walk does not cover, run `npm run dev` and use the Playwright MCP tools on the demo accounts. Never create accounts there: that server is the real one.

## 3. Compare with Mobbin

Use the Mobbin MCP tools: `search_flows` for a whole path, `search_screens` for one screen. Search by the task, not by the app type, for example "approving a time off request" for requests, "create calendar event" for new classes. Two or three searches for each flow, 3 to 5 results each. Look at the pictures; do not judge by titles. Link every example by its `mobbin_url`.

If the tools are missing or ask for sign-in, say so in the report and go on without the comparison. Do not invent examples.

## 4. Report

Write it in Polish, short, most important first:

1. One sentence: what is the biggest problem.
2. A table: problem, where (flow, step, screenshot), what it costs the person, what others do (Mobbin link), proposal.
3. The proposed flow as numbered steps, with the number of clicks now and after.
4. What works well and should stay, in one or two lines.

Keep what you saw apart from what you suppose. Check in the code before you write that something is impossible.
