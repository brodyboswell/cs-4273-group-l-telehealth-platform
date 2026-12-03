# Local ticket: Make text client openings work and report outcomes truthfully

**Status:** Ready for implementation  
**Priority:** P1  
**Tracker:** Local Markdown

## Problem

In the Text chat, asking the virtual client to open the whiteboard produced a reply saying it was open, while the app stayed in the welcome room. The earlier feelings-chart exchange in the same session showed the same mismatch.

## Findings

### Confirmed cause in the tested checkout

- The tested workspace was on `client-control-open-tools` at `012c772`; it was clean, had no upstream, and was four commits behind `main`.
- In this branch, `components/session/SessionToolbar.tsx` renders Client control as a `defaultChecked` checkbox with no state handler.
- `app/api/chat/route.ts` only gives the model tools for an already active activity. It has no text-chat `open_activity` tool or browser navigation command.
- Therefore, the model could only answer in ordinary prose. It had no action that could switch the shared screen, so its claim that the tool was open was not evidence of navigation.

### Branch and build status

- The opening implementation is on local branch `integration/client-opening-tools` at `5c109d1`, not on the tested branch or `main`.
- The integration branch has ten commits not in `main` and is four commits behind `main`. Bring the feature onto a branch based on current `main` before treating it as the release candidate.
- The integration branch’s spec records a production build pass, but manual authenticated-browser acceptance is still outstanding. No fresh build was run during this review.

### Review findings in the integration implementation

1. `app/api/chat/route.ts` prefers the provider’s free-form `reply.text` even when it accepted `open_activity`. That text can claim the activity is already open before the browser confirms it, or say a companion activity action happened even though the server rejected that action.
2. `lib/activities/browserOpening.ts` calls `navigate()` as soon as an opening is accepted. If Client control is disabled while the route transition is pending, the navigation can continue while the opener later records the result as refused.
3. Navigation failures are recorded internally, but the chat hides system transcript entries and gives the learner no clear failure state.
4. The browser opener hard-codes activity IDs while the server derives them from the activity registry, so the lists can drift.
5. The integration branch includes `.scratch/client-opening-tools/issues/` files and a large `image.png`; the associated commit says to remove these before merging.

## Work required

- Integrate the opening implementation onto a branch based on current `main`; keep the tested checkout and build aligned with that branch.
- Wire Client control into session state and send current control/screen eligibility with text requests. Expose the validated opening tool only on eligible screens and only while control is enabled.
- Dispatch navigation only for a valid server-approved request. Recheck the latest control state before navigation and make a pending transition unable to complete after control is turned off.
- Do not use provider free-form text to describe an opening as completed or to claim a rejected companion action. Use request wording until the browser confirms the destination is ready; then record and surface the actual opened/refused result in a human-readable way.
- Keep opening requests, browser outcomes, and follow-up activity actions distinct in the transcript. Start a follow-up only after a successful, ready destination; do not trigger one for refused, no-op, or learner-initiated navigation.
- Use one registry-derived source for the activity IDs available to both server validation and browser navigation. Remove the scratch ticket attachments and image from the merge scope.

## Acceptance criteria

- From the welcome room and full-screen Text chat, with Client control enabled, the client can open the feelings chart and whiteboard; chess opens only when requested by the learner.
- The app actually navigates to the requested activity and keeps the persistent chat mounted.
- Turning Client control off before the destination is ready prevents the pending opening from taking effect. Turning it back on permits later openings.
- The client never claims navigation succeeded before the browser confirms it. Refusals and navigation failures are visible to the learner, and the transcript distinguishes request from outcome.
- Mixed model replies do not present rejected activity actions as completed. Automatic activity use occurs only after a successful client opening and a ready destination.
- Add or update focused server and browser-opener regression coverage for the false-success reply and control-off transition cases. Manually verify authenticated browser flows from the welcome room and full-screen chat.
- Rebase or merge onto current `main`, then run lint, typecheck, application tests, relevant voice-agent checks, and a fresh production build. Record manual browser acceptance separately from automated checks.
