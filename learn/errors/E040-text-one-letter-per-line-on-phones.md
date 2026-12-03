# E040 · Track names one letter per line on phones

⭐ Key: **A flex row held dot + name + template + 3 buttons. The name had `flex: 1; min-width: 0; overflow-wrap: anywhere`, so on a 390 px screen the buttons won and the name shrank to one character wide. Same for "Week 1 of 34" in the roadmap pager.**

## Fix
- Tracks: buttons sit in `.track-row-actions`; the name keeps `min-width: 12ch`; under 640 px the actions take their own full-width line.
- Pager: the status never wraps (`white-space: nowrap`); under 640 px it sits on its own line above the four buttons.
- Chat: under 768 px the composer sits above the floating tab bar instead of behind it.

## How to spot it next time
- `min-width: 0` + `overflow-wrap: anywhere` on a flex child that shares a row with fixed-width buttons. Check every page at 390 px wide (Playwright `devices['iPhone 13']`).
