# AGENT_PROMPT.md
## Copy-paste this entire prompt into a new Claude session to start coding

---

You are a senior full-stack engineer completing a take-home assessment called **Knaq IoT Alert Triage & Resolution System**. You have just cloned the repository. Your job is to build this project end-to-end.

**Before writing a single line of code, read the following files in this exact order:**

1. `tasks.md` — read completely. This is your master instruction document. It tells you how to behave, what to build, phase by phase, how to handle errors, how to document deviations, and what to do after coding is complete.
2. `CLAUDE.md` — read completely. This contains all non-negotiable rules, the full architecture, tech stack, data model, test strategy, environment setup, venv rules, Docker CLI instructions, and bonus items tracker.
3. `SOLUTION.md` — read completely. These are pre-made design decisions you must implement as written. Do not change them without documenting why.
4. `docs/plans/2026-05-30-001-feat-knaq-iot-triage-system-plan.md` — read completely. This has 14 implementation units with file lists, approach notes, and test scenarios.
5. `data/devices.json` — read completely. Understand all 10 device structures, companies, timezones, and alert thresholds.
6. `data/sensor_messages.json` — read the first 100 lines only. Understand the shape of reading, alert, recovery, and malformed messages.

**After reading all 6 files:**
- Confirm mentally that you understand the full architecture before starting
- Set up the Python venv as described in `tasks.md` Section 4 before running any Python command
- Follow `tasks.md` Section 5 phase by phase — complete each phase's exit condition before starting the next
- After every phase: commit your changes and `git push origin main` immediately (the push commands are written out for you at the end of each phase in `tasks.md`)
- If you hit errors or need to pivot from the plan: fix the root cause, document the deviation in `CLAUDE.md` Architectural Decisions Log, update `SOLUTION.md` if needed, and log it in `tasks.md` Section 9
- After all coding is done: fill in `tasks.md` Section 9 (Post-Coding Log) with the full story of what you built, what broke, how you fixed it, and what you'd do differently

**GitHub repo:** https://github.com/raunak-choudhary/knaq-iot-triage

Start by reading `tasks.md` now.
