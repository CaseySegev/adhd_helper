# ADHD Task & Time Tool: Systems Spec

## Pain point
People with ADHD struggle to break down tasks and manage time when there's a lot to do. As a result, things get left to the last minute and cause stress they didn't need to, or don't get done at all.

## Core system
**Task Breakdown.** Every other system uses its output. The **learning loop** (Time Estimation + Learning from Results + Memory) comes second: it makes the tool more accurate over time.

## Constraints
- Up to 10 small steps per big task or phase (no need to fill all 10).
- **Soft 1-hour cap per step:** Breakdown aims for steps of up to about 1 hour, before the buffer is added. It exists to avoid overwhelm, not as a hard rule.
- A big task (or one phase of a long task) is spread over no more than 1 week.
- Google Calendar is the only calendar. Connecting it is optional (see Limited mode).
- **Phone first:** the phone is the main device. A computer version also works, kept in sync.
- **Notifications are required.** The tool doesn't work without them (see First-time setup).

## Rule for every system: no punishment
- No streaks, no "missed" or "failed" labels.
- Warnings and summaries talk about the plan, never the user.

---

## Platform: phone first
- **Why:** opening a phone is much easier than turning on a computer at the start of every day, and phone notifications are harder to miss.
- **Phone:** the main device. Every daily action works there: start prompts, check-ins, breaks, the assistant, and the start- and end-of-day messages.
- **Computer:** also works, with the same data. It's handy for longer conversations with the assistant, like adding a big task.
- **Notifications go to the phone only.** The computer shows the current step and any waiting prompt inside the app, but doesn't send its own notifications.
- **Sync:** an answer on one device counts everywhere. For example, pressing "Done" on the computer clears that notification on the phone.
- **Offline:** start prompts, check-ins, breaks and their buttons work without internet, and reminders fire even when the app is closed. Answers sync when the connection is back.

---

## Interface: Personal Assistant
The assistant is the main way the user interacts with the app. It isn't a separate system: it sits on top of the six systems and runs them. Its main job is **getting things started**: it turns messy input into a clear task, asking clarifying questions and filling in what it can on its own.

- **Input:** text or voice.

**First-time setup**
The assistant guides setup as a short conversation with buttons:
1. **Allow notifications (required).** The assistant first says in one line why: start prompts and check-ins are how the tool makes sure tasks actually happen. If the user says no, it explains once more and asks again. On the phone this may mean guiding the user to the phone's settings, since many phones only show the permission prompt once.
   - **No notifications, no app.** Setup waits at this step until notifications are allowed. Without reminders, the tool would only be a breakdown helper, which any AI chat already does.
2. **Connect Google Calendar (optional).** For fixed events and the daily task events. Without it, the tool runs in limited mode (see below).
3. **Set working hours (required).** A window for each day of the week.
4. **Notification levels (required).** The assistant suggests default levels, and the user accepts them with one tap or changes them.

When setup is done, the assistant moves straight to adding the first task.

**Notifications turned off later**
- If the user turns off notifications in the phone's settings after setup, the tool notices the next time it runs.
- Planning stops until notifications are back on. The assistant explains why in one line and shows how to turn them on again.

**Limited mode (no Google Calendar)**
- Breakdown, time estimation, learning, notifications and the assistant all work as usual.
- **Scheduling uses only the working windows.** Every time outside them counts as unavailable. The tool has no way of knowing about classes or meetings, so the user should set windows that leave them out.
- **What's missing:** reading fixed events, the 30-minute rule, the fixed-event caps on "Keep going" and "Delay," the automatic pause when an event starts, and the daily task events in the calendar.
- The user can connect Google Calendar later through the assistant, and the full rules apply from then on.

**Adding a new task**
  1. The user describes the task however they like, even messy or partial.
  2. The assistant fills in what it can and asks (with buttons) only for what's missing:
     - **Description:** what the task is and what "done" looks like
     - **Deadline:** optional (no deadline means an automatic one week after it's added)
     - **Importance:** optional
     - **Category:** suggested by the assistant, confirmed by the user with one tap
  3. Breakdown runs. If the task needs phases, the assistant suggests them (see Long tasks).
  4. The assistant shows when the task will start. The user accepts it or changes it with one tap.

**Ongoing**
- Explains re-planning options in plain words and answers questions about the plan.
- **Starts conversations twice a day, timed to that day's working hours:**
  - **Start of day** (when the working window opens): today's plan, opening with the first step only. If the first step starts as the window opens, this message and the first start prompt are **one notification**, with the start prompt's buttons (Start / Delay / Smaller first step). If a step from the day before is still unanswered, the message asks about that step first.
  - **End of day** (when the working window closes, or after the last step if the user is still working): the end-of-day summary (see Data Display). If the plan is paused, this message replaces the paused step's notification (see Notifications → Pause at the end of the day).

**Rules to keep mental load low**
- Start prompts and check-ins stay one tap and never need a conversation.
- The assistant offers choices as buttons, not open questions.
- It doesn't ask for anything it can reasonably infer.

---

## 1. Task Breakdown (core)
- Takes a big, general task and breaks it into smaller, specific steps. The user can edit, add or remove steps.
- Each step has a clear finish line, so the user knows when to press "Done."
- **Category:** each big task gets one (school, cleaning, and so on). The tool suggests it and the user confirms or changes it with one tap.
- **Step type:** each step gets one (reading, writing, washing, and so on). The tool assigns it on its own, with no taps. The user can fix it later in the end-of-day summary.
- **Splitting by history:** if the user's real history (with no buffer left) shows a step type takes **over 90 minutes**, Breakdown splits those steps next time.
- **Over 10 steps after splitting:** the extra steps move into a new phase that follows (see Long tasks).
- **Starter version:** when the user picks "Smaller first step" at a start prompt, Breakdown makes a 2–5 minute opening action for that step (for example, "open the doc and write the title").

**Long tasks: phases**
- A task is split into **phases**, in order, when it can't fit in 1 week, or when it ends up with more than 10 steps.
- Each phase works like a big task: no more than 1 week and up to 10 steps.
- **Who defines them:** the assistant suggests the phases while the task is being added, asking clarifying questions if needed. The user confirms or changes them.
- **Phase deadlines:** the assistant splits the time before the final deadline between phases according to each phase's estimated size, and the user confirms. Phases still start as soon as possible, so phase deadlines work as checkpoints.
- Steps are broken down for each phase as it comes up.

## 2. Learning loop: Time Estimation + Learning from Results + Memory
One loop in three parts: Memory stores the actual times, Learning compares them with the plan, and Estimation uses the result.

**Time Estimation**
- Estimates are per **category + step type** (for example, school → writing is tracked separately from school → reading).
- **First time (no history):** a general AI estimate of how long that kind of step usually takes, plus a **25% buffer**, because people with ADHD often underestimate how long tasks take.
- **Buffer fade:** the buffer drops by 5% with each finished step of the same category + step type, reaching 0% after 5 steps (25% → 20% → 15% → 10% → 5% → 0%).
- **Blending:** each finished step moves the estimate toward the user's real times.
- With the buffer, a step can go a little over the 1-hour cap. That's fine.

**Learning from Results**
- Compares estimated with actual time per category + step type and updates future estimates.
- **Actual time = from "Start" to "Done."** Time before starting (late starts, delays) doesn't count as step time.
- **Paused steps:** the user's own estimate of how long it took is used instead (see Notifications → After a pause).
- **Steps cut off by a fixed event:** the time from "Start" to the event's start counts. It's known exactly, so no estimate is needed.
- **Reasons for delays:** the answers to "What's in the way?" (see Notifications → Delay limit) are saved, so patterns can show up (for example, a step type that's often "too big" gets broken down smaller next time).
- Learns the user's realistic **daily work maximum** from how much they actually finish per day.
- Learns **when the user actually works**, to suggest changes to their working hours.

**Memory**
- Stores breakdowns, step types, estimates, actual times, delay reasons and corrections.
- A step-type correction in the end-of-day summary moves that time to the right history and improves future step-type picks.

## 3. Scheduling
**Spreading tasks out**
- Places steps on the schedule by size, inside the day's working hours and around fixed events (timed Google Calendar events such as classes and meetings). In limited mode, only the working hours are used.
- **As soon as possible:** every task is scheduled in the earliest free time that doesn't push back a more urgent task. A deadline far away doesn't mean starting later. Example: a short task due in 3 weeks starts as soon as there's room, not in the week before it's due.
- **The 1-week cap counts from when the task starts**, not from when it's due.
- **Several big tasks:** nearest deadline first. The user can mark a task as important to move it up, but **deadlines win**: importance only changes the order when no deadline is at risk.
- **Mixing:** steps from different big tasks can share a day. Steps inside one big task keep their order.
- **Deadlines:** optional. A task without one gets an **automatic deadline one week after it's added**.

**Before a fixed event: 30-minute rule**
- No new step starts in the last 30 minutes before a fixed event. If a step ends with less than 30 minutes to go, the next step waits until after the event.
- That time is for **getting ready** for the event. If no preparation is needed, it counts as a break.
- This applies when planning and during the day (after an early finish, "Start next" isn't offered inside those 30 minutes).

**Working hours**
- The user sets a working window **for each day of the week** (for example, Sunday 16:00–21:00, Friday 10:00–13:00).
- Steps are planned only inside that day's window.
- **The tool adjusts:** when Learning sees the user regularly working at other times, the tool suggests a new window. The user confirms or changes it with one tap.
- It's a planning limit, not a stop. The user can keep working past the window if they choose.

**Breaks**
- **Rhythm:** a 10-minute break after every 45 minutes of work.
- Breaks are placed in the plan like steps.
- **Breaks never cut a step in half.** The break comes at the first point between steps once 45 minutes of work have passed.
- Breaks are lighter than steps: no check-ins, no time tracking, and they don't count toward the daily maximum.
- **No skipping:** the user can shorten a break to 5 minutes, but can't skip it.

**Daily maximum and overload**
- **Starting daily maximum:** 3 hours of planned work, until there's history.
- It's a planning limit, not a stop. Scheduling plans up to the maximum. When it's reached, the user can choose to take on more steps that day.
- Extra work the user chooses to do counts toward learning the daily maximum.
- **When overload happens:** Scheduling never plans past the maximum on its own. A day can only go over it in two ways:
  - Postponement pushes steps into it (after "Keep going," a late start, or "Stop for now").
  - Deadlines leave no other room.
- When that happens, the tool warns and offers options (the same as rule clashes).

**Postponement (Scheduling run again)**
- Starts from a Notifications answer ("Keep going," "Stop for now," a late start, an early finish, a step cut off by a fixed event, or the answer after a pause).
- **Steps not reached by the end of the day** (never started) go back into the queue automatically, with no question asked, and Postponement finds them new slots.
- A late start keeps the step's full length. The rest of the day shifts later.
- An early finish moves the rest of the day earlier (see Notifications → Finishing early).
- Never moves fixed events.

**Rule clashes**
- **Task won't fit before its deadline:** warn and offer 2–3 options:
  - shorten the remaining steps
  - drop a step that isn't essential
  - move another task that has more room
  - extend the week (automatic one-week deadlines only)

## 4. Notifications
**Harder to ignore (phone)**
- **Buttons on the notification:** start prompts, check-ins and breaks can be answered straight from the lock screen, without opening the app. Choices with a second level (like 5 / 10 / 15 minutes) open on the notification itself.
- **Step names are shown** on the lock screen, so the user knows what to do without opening the app.
- **Stays until answered (always on):** start prompts and check-ins can't be swiped away. They stay until the user presses a button, including while the plan is paused. This isn't part of the level settings and can't be turned off. The one exception: at the end of the day, the end-of-day message replaces a paused step's notification (see Pause at the end of the day).
- **Where the phone doesn't allow it (likely iPhone):** a swiped-away start prompt or check-in is sent again after 1 minute. The re-sent notification counts as the next reminder, so the limit of 3 per step still holds.
- **Stronger second reminder:** the second reminder uses a louder sound and a longer vibration than the first.
- **User sets the level:** the user chooses how intrusive each type of notification is (start prompts, check-ins, breaks, start- and end-of-day messages), so notifications don't become a distraction of their own. Defaults are set during first-time setup.
- **Silent mode / Focus:** the user chooses, as part of the level settings, whether notifications break through.

**Notification load**
- **At most 3 per step:** an unanswered start prompt plus 2 reminders, or an answered start prompt plus 2 unanswered check-in reminders. After that, the plan pauses.
- **About 2 per step** when the user answers right away (start prompt and one check-in), plus "Break time" for breaks. A break's end is the next step's start prompt, not a separate notification.

**Start prompt**
- At a step's planned start time: "Start now?" with three buttons:
  - **Start**: the step's timer begins. This is the start time used for actual time.
  - **Delay**: the user picks 5 / 10 / 15 minutes, then the start prompt comes again.
  - **Smaller first step**: Breakdown gives a 2–5 minute starter version. When it's done, the rest of the step follows.
- **No answer:** up to 2 reminders, 5 minutes apart. Then the plan pauses until the user responds.

**Delay limit**
- "Delay" can be used **2 times** per step.
- After the second delay, the next start prompt doesn't offer "Delay." It asks **"What's in the way?"** instead, and the answer leads to a matching option:
  - **Too big** → Smaller first step (a 2–5 minute starter version).
  - **Low energy** → Stop for now (the step moves to another day).
  - **Distracted** → Start now, or Smaller first step.
  - **Not the right time** → Stop for now.
- The question is about the plan, not the user. There's no wrong answer.
- The answer is saved to Memory.

**Check-in reminders**, with three buttons:
- **Done**: record the actual time and show the next step.
- **Keep going**: the user picks how much time to add (5 / 10 / 15 minutes), and the rest of the day shifts if needed.
- **Stop for now**: the step goes back into the queue, and Postponement finds it a slot on another day.

**Check-in timing (steps of 5 minutes or more)**
- **First reminder:** when 10% of the step's time is left, but never more than 10 minutes before the end. Examples: 50-minute step → 5 minutes left; 10-minute step → 1 minute left.
- **Second reminder:** only if the first got no answer, halfway between the first reminder and the end. Example: first at 5 minutes left → second at 2.5 minutes left.
- **Still no answer:** the plan pauses when the step's time runs out, and waits until the user responds.
- **Steps under 5 minutes:** no early reminder, just one check-in when the step ends. If there's no answer, the plan pauses.
- **After "Keep going":** the same reminder rule applies to the added time.

**Fixed events (classes, meetings)** (only with Google Calendar connected)
- **Time choices are capped:** "Keep going" and "Delay" only offer times that end before the next fixed event. Example: class in 8 minutes → only "5 minutes" is offered.
- **No time left:** if less than 5 minutes remain before the event, "Keep going" and "Delay" are hidden, leaving Done / Stop for now (or Start / Smaller first step at a start prompt).
- **Getting ready:** when a step ends inside the 30 minutes before an event, the tool says so ("Class in 25 minutes: time to get ready") with two buttons:
  - **Need to prepare**: free time until the event.
  - **Nothing to prepare**: counts as a break.
- **Step still running when the event starts** (for example, after a late start): the step pauses automatically when the event begins, and no notifications go off during the event.
- **After the event:** the tool asks about the step with **Done / Keep going / Stop for now**. The time worked before the event is saved automatically.

**Finishing early** (the user presses "Done" before the step's time is up)
- The goal is to keep the user in the zone, so the next step is offered right away:
  - **Start next**: the next step's timer begins now (not offered within 30 minutes of a fixed event).
  - **5-minute break**: then the next step's start prompt.
- Either way, the rest of the day moves earlier. Fixed events stay where they are.
- Planned breaks still come when 45 minutes of work have passed.

**Breaks**
- **Break start:** "Break time," with an option to shorten it to 5 minutes.
- **Break end:** the next step's start prompt.
- **Safety net:** if the user shortens 2 breaks in a row, the tool reminds them to take the next break in full.

**After a pause** (the plan froze because reminders got no answer; not the same as a break)
- When the user returns, the tool first asks about the paused step:
  - **Paused at the start** (never pressed "Start"): the start prompt again (Start / Delay / Smaller first step), plus **Stop for now**.
  - **Paused at the end** (started, no check-in answer): "Did you finish [step]?" with **Done / Keep going / Stop for now**.
- **If the step was started:** the tool asks roughly how long it took (button choices), and that estimate is saved as the actual time.
- The answer then goes to Postponement, which updates the rest of the day.

**Pause at the end of the day**
- If the plan is still paused when the end-of-day message is due, that message **replaces** the paused step's notification, so the user gets one notification instead of two.
- **Started step:** the message asks "Did you finish [step]?"
  - **Yes:** the tool asks roughly how long it took, then shows the summary.
  - **No:** the tool asks roughly how long the user worked on it so far, then "Continue on [day]?" with three buttons:
    - **Yes, [day]:** the rest of the step goes into the **next open working window**, even if that's not the very next day. The button names that day: "Yes, tomorrow" when the window is tomorrow, otherwise the weekday (for example, "Yes, Tuesday"). Deadlines and priority decide where the step falls in that window.
    - **Keep going now:** the user picks how much time to add (5 / 10 / 15 minutes) and keeps working past the window. The summary comes after the step ends.
    - **Another day:** the step goes back into the queue, and Postponement finds it a slot.
- **Never-started step** (paused at the start): no question. It goes back into the queue like any step not reached that day (see Scheduling → Postponement).
- After the answer, the summary is shown with every step's time.
- The end-of-day message doesn't stay on the screen until answered, so nothing sticky is left up overnight.
- **Still no answer:** the next start-of-day message asks about the paused step before showing the new day's plan.

**Other**
- **Time tracking:** "Start" and "Done" set the actual time, which is saved to Memory. Learning, Postponement and the summary read it from there.
- **Show only the next step:** what to do, the estimated time, and how they'll know it's finished. The full day's plan is hidden by default and opens with one tap.

## 5. Data Display: End-of-Day Summary
- Delivered by the assistant in its end-of-day message.
- If the plan is paused, the message first asks about the paused step (see Notifications → Pause at the end of the day).
- Shows planned vs. actual time.
- Lists steps with their type, planned time and actual time. The user can change a step type here.
- Shows patterns by step type (for example, "writing steps take you about twice as long as planned").
- Kept short: highlights the steps whose type or time stood out, so reviewing doesn't become a chore.

## 6. Google Calendar (optional)
- **Reads:** timed events as fixed scheduling constraints. All-day events don't count as busy.
- **Writes:** one all-day event per work day for each big task (for example, "Essay: 2 steps"). Small steps and breaks aren't written; Notifications handles those.
- **Keeps in sync:** when steps move, the daily events update. If a day loses all its steps for a task, that day's event is removed.
- **Ignores its own events** when reading constraints.
- **Not connected:** the tool runs in limited mode (see Interface → Limited mode).

---

## Build order
Build one piece at a time, in this order. Each piece must pass its Tests (next section) before the next one starts. Early pieces can use simple screens; the assistant (piece 9) is added on top later.

1. **Setup and settings.** Notification permission (required), working hours for each day, notification levels with defaults.
2. **Task Breakdown.** A task goes in; up to 10 steps come out, each with a finish line, step type, category and first estimate (with the 25% buffer). Steps can be edited, added and removed.
3. **Scheduling.** Placing steps in the working windows: as soon as possible, breaks, daily maximum, deadlines, priority, 1-week cap, rule clashes.
4. **Notifications.** Start prompt, delay limit, check-ins and their timing, breaks, finishing early, time tracking, lock-screen buttons, stays-until-answered.
5. **Postponement.** Re-planning after "Keep going," "Stop for now," late starts, early finishes and steps not reached; overload warnings.
6. **Pauses and daily messages.** After a pause, start- and end-of-day messages, pause at the end of the day, the end-of-day summary.
7. **Learning loop.** Buffer fade, blending estimates toward real times, splitting by history, overflow into phases, delay reasons, step-type corrections, learned daily maximum and working hours.
8. **Google Calendar.** Reading fixed events, the 30-minute rule, capped time choices, automatic pause during events, daily task events, limited mode.
9. **Personal assistant.** Messy text and voice input, clarifying buttons, guided setup, showing the start time, phases for long tasks.
10. **Platform extras.** Computer version and sync, offline use, re-send on phones that allow swiping, silent mode / Focus setting, notifications turned off later.

## Tests
Plain-language checks for each piece. A piece is done when every check passes.

**1. Setup and settings**
- Without notification permission, the app doesn't move past setup.
- After saying no once, the user gets one short explanation and is asked again (or guided to the phone's settings).
- A different working window can be saved for each day of the week, and a day can be left empty.
- Default notification levels can be accepted with one tap.

**2. Task Breakdown**
- "Write a history essay, due Friday" gives 10 steps or fewer.
- Every step has a clear finish line (for example, "Write 3 bullet points for the intro," not "Work on intro").
- Every step has a step type and an estimate. With no history, the estimate includes the 25% buffer.
- Before the buffer, no step is planned at more than about 1 hour.
- The tool suggests a category, and the user can change it with one tap.
- The user can edit, add and remove steps.

**3. Scheduling**
- No step is planned outside the day's working window.
- A new task starts in the earliest free time, even if its deadline is weeks away.
- After 45 minutes of work, a 10-minute break comes at the next point between steps, never in the middle of a step.
- No day is planned past the daily maximum (3 hours at the start).
- With two tasks, the one with the nearer deadline goes first. An important task never pushes another task past its deadline.
- A task with no deadline gets one 7 days after it's added.
- No task (or phase) is spread over more than 1 week from its first step.
- If a task can't fit before its deadline, the user sees a warning with 2–3 options.

**4. Notifications**
- A start prompt appears at the step's planned time with Start / Delay / Smaller first step.
- With no answer: 2 more reminders, 5 minutes apart, then the plan pauses.
- After 2 delays, "Delay" is gone and "What's in the way?" appears with 4 answers, each leading to its matching option.
- A 50-minute step: check-ins at 5 and 2.5 minutes left (the second only if the first got no answer).
- A 3-minute step: one check-in at the end, no early reminder.
- One step never sends more than 3 notifications.
- Actual time runs from "Start" to "Done." Delays don't count.
- An early "Done" offers Start next / 5-minute break.
- A break can be shortened to 5 minutes but not skipped. After 2 shortened breaks in a row, the user is reminded to take the next one in full.
- Prompts can be answered from the lock screen and stay until answered.

**5. Postponement**
- "Keep going" + 10 minutes moves the rest of the day 10 minutes later.
- "Stop for now" moves the step to another day.
- A 15-minute late start keeps the step's full length and shifts the rest of the day.
- An early finish moves the rest of the day earlier.
- Steps not reached by the end of the day go back into the queue with no question asked.
- An overload warning only appears when Postponement or a deadline pushes a day past the maximum.

**6. Pauses and daily messages**
- After a pause, returning to the app asks about the paused step first, with the right buttons for "paused at the start" vs. "paused at the end."
- For a started step, the tool asks roughly how long it took and saves that.
- The start-of-day message comes when the window opens and shows only the first step. If the first step starts then, it's one notification with the start prompt's buttons.
- The end-of-day message comes when the window closes, or after the last step if the user is still working.
- If the plan is paused at the end of the day, the end-of-day message replaces the paused notification. "No" leads to "Continue on [day]?" with the right day name, Keep going now and Another day.
- A never-started step at the end of the day goes back into the queue with no question.
- The summary lists planned vs. actual time and lets the user change a step's type.

**7. Learning loop**
- The buffer for one category + step type goes 25% → 20% → 15% → 10% → 5% → 0% over 5 finished steps.
- After a few steps that took longer than planned, new estimates for that type are longer.
- A step type that really takes over 90 minutes is split next time.
- If splitting pushes a task past 10 steps, the extra steps move into a new phase.
- "What's in the way?" answers are saved. A step type often marked "too big" gets smaller steps next time.
- Changing a step's type in the summary moves its time to the right history.

**8. Google Calendar**
- A timed class blocks planning. An all-day event doesn't.
- No step starts in the 30 minutes before a class.
- "Keep going" and "Delay" only offer times that end before the next class.
- A step still running when a class starts pauses automatically, with no notifications during the class.
- One all-day event per work day per big task is written, updated when steps move and removed when a day has none left.
- The tool doesn't treat its own events as busy.
- Without a calendar connection, the app works in limited mode with working windows only.

**9. Personal assistant**
- "Paper due Friday, also need to clean my room" becomes two tasks with categories and deadlines.
- The assistant asks only for missing information, with buttons, never open questions.
- Voice input works the same as text.
- Setup runs as a short conversation and ends by moving to the first task.
- After breakdown, the assistant shows when the task will start, and the user can accept or change it.
- A task that won't fit in 1 week gets suggested phases with checkpoint deadlines.

**10. Platform extras**
- Pressing "Done" on the computer clears the notification on the phone.
- The computer doesn't send notifications.
- With no internet, buttons still work and reminders still fire. Answers sync once the connection is back.
- On phones that allow swiping a prompt away, it comes back after 1 minute as the next reminder.
- The user can choose whether notifications break through silent mode / Focus.
- Turning notifications off in the phone's settings stops planning until they're turned back on.

---

## Review 1 (2026-12-19)
All 12 items settled.

## Review 2: after adding the phone platform (2026-12-19 to 2026-12-20)
All 15 items settled.
- 1. Notifications go to the phone only.
- 2. "Stays until answered" is always on.
- 3. On phones that don't allow it, a swiped notification is re-sent after 1 minute as the next reminder.
- 4. Silent mode / Focus: the user chooses.
- 5. Works offline and syncs later.
- 6. Step names show on the lock screen.
- 7. Start-of-day message and first start prompt are merged.
- 8. A pause at the end of the day is taken over by the end-of-day message, which asks whether to continue in the next open window (named by day). Steps not reached that day go back to rescheduling.
- 9. Fixed events: capped time choices, 30-minute rule, automatic pause during the event.
- 10. "Delay" works 2 times, then "What's in the way?"
- 11. Notification load: at most 3 per step.
- 12. First-time setup is guided by the assistant.
- 13. No notifications, no app.
- 14. Notifications turned off later: planning stops until they're back on.
- 15. No Google Calendar: limited mode with working windows only.
