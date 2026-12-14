# CampusQuest — Game Design & Economy

## 1. Core Principles
- **Learning First:** XP is awarded exclusively for verifiable learning actions (attendance, on-time homework, daily micro-quizzes, bi-weekly tests, coding problems, club participation, peer help).
- **Separate from Grades:** XP never alters official academic marks. Official marks feed into XP rules one-way (e.g., `scorePercent / 2`).
- **No Negative Points / No Public Shaming:** Missed days never deduct XP. Streak freeze tokens protect progress.
- **Privacy by Default:** Students can toggle `anonymousMode` (masked display name/campus) or `leaderboardOptOut` at any time.

## 2. Points Economy & Daily Caps
| Rule Key | Base XP | Daily Cap | Notes |
| --- | --- | --- | --- |
| `attendance` | 15 | 30 | From official attendance records |
| `homework_on_time` | 25 | 75 | Per on-time submission |
| `micro_quiz_base` | 20 | 20 | Once per day |
| `micro_quiz_correct` | 10 | 50 | Per correct answer |
| `biweekly_test` | `scorePercent / 2` | 100 | One-way academic feed |
| `coding_easy / medium / hard` | 20 / 40 / 75 | 60 / 120 / 150 | Tiered daily caps |
| `club_activity` | 30 | 60 | Verified participation |
| `streak_7_day` | 50 | 50 | 7-day milestone |
| `peer_help` | 15 | 45 | Accepted discussion answer |

## 3. Fairness & Inclusion
- **Level-Matched Leagues:** Students are grouped into ~20-student leagues by level (`Bronze`, `Silver`, `Gold`, `Platinum`) with weekly resets, 4 promotion slots, and 4 relegation slots.
- **Late-Starter Friendly:** A student starting at 0 XP can earn `first_xp`, `improved_10pct` (10%+ test score gain), and weekly league promotions within their first 7 days.

## 4. Anti-Gaming Controls
- **Idempotency Keys:** Prevent duplicate XP claims for the same event.
- **Rate Limits:** Daily micro-quiz is enforced at 1 attempt/day via a unique `(userId, dateKey)` MongoDB index.
- **Rapid-Submission Detection:** Quiz submissions completed in `< 3000ms` (for >= 3 questions) are automatically flagged in `AuditLog` and award 0 XP.
- **Faculty Voiding:** Faculty/admins can void suspicious XP events with a mandatory logged reason.
