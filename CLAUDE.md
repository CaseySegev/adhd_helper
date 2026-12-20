# CLAUDE.md

## The project
A phone-first app that helps people with ADHD break big tasks into small, clear steps and fit them into a realistic, flexible schedule. It prompts the user to start and check in on each step, and learns from actual times to plan better.

## Tool format
- Mobile app (the phone is the main device), with a synced computer version.
- A personal assistant (text or voice) is the main interface. Start prompts and check-ins are one-tap notifications.
- Optional Google Calendar connection (limited mode without it).
- `systems-spec.md` is the source of truth. If something isn't covered there, ask me. Don't guess.

## Working with me
- I don't write code. Explain what you're doing and why in plain language. If a technical term can't be avoided, explain it in one sentence.
- Ask before big changes: adding libraries or services, changing the project structure, deleting files, or anything that behaves differently from `systems-spec.md`.
- When there's a decision to make, give me 2–3 options and say which one you recommend.

## How to build
1. Build one piece at a time, following the **Build order** in `systems-spec.md`. Don't start the next piece until the current one works.
2. Before calling a piece done, check it against its **Tests** in `systems-spec.md`. Tell me in plain language which tests passed and which didn't.
3. When a piece passes, remind me to commit, and suggest a short commit message.
4. If a test fails or the spec seems to contradict itself, stop and tell me.

## Rules that always apply
- No punishment: no streaks, no "missed" or "failed" labels.
- Show only the next step, never a long list by default.
- Notifications are required for the app to work.
