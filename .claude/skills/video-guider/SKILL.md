---
name: video-guider
description: Use at the script step of every video except music videos (episodes, Shorts, long Shorts, Asked Claude, car comparisons, the auto run's long Shorts), and when the user asks what the analytics say to do differently. Applies the current analytics guide (guide.md in this folder, rebuilt by every vidanalysis run from the plain-English advice of its last three reports) to the topic choice, hook, title, script shape, length and visuals, and logs what was followed in the video's notes.md.
---

# Video guider

The user's rule, 2026-11-30: what the analytics say should shape **how** videos are made, not only **which** ones are
made (the success rating already does that). This skill carries the advice of the last three vidanalysis reports
into production.

- **The guide:** [guide.md](guide.md). The **vidanalysis** skill rebuilds it at the end of every run (step 9b), from
  the "In plain English: three things to try" sections of that report and the two before it. Never edit it by hand
  during a video. If it's wrong, fix it at the next vidanalysis run, or tell the user.
- **Not for music videos.** The music-video skill never reads it.

## When

| Video | Where it's applied |
|---|---|
| Episodes, Shorts, long Shorts (`new-episode`) | Read before writing the script (section 2); checked again at the script approval stop or the auto run's review |
| Auto long Shorts (`auto-long-shorts`) | When picking ideas (topic items only, alongside the success rating), by the writer agent, and at the review |
| Asked Claude (`asked-claude`) | Before writing the script (section 4): hook, title, shape and length items. Its topic is the question asked, so topic items don't apply |
| Car comparisons (`car-comparisons`) | Before the script (section 3) and the title (section 4): **craft items only** (`hook`, `title`, `shape`, `length`, `visuals`). Car videos go to another channel that vidanalysis doesn't measure, so `topic` items never apply |
| Shorts cut from an episode (`npm run short`) | Read with the parent's guide check: hook, title and length items |

## How

1. Read `guide.md`. Look at its **Built** line.
   - Older than 10 days: apply it anyway, and note in `notes.md` that it's stale.
   - Missing: note that no guide exists and carry on.
2. Take the items whose scope fits this video (table above). Each item carries a tag:
   - `topic`, `hook`, `title`, `shape`, `length` or `visuals`, which say what it changes;
   - **sure**, **fairly sure** or **guess**, which say how sure the report was.

   Treat a **guess** as a nudge, not a rule.
3. Write them into the video's `notes.md` under `## Guide (<Built date>)`, one line each:
   - **followed**, and how ("hook opens on the 1982 low");
   - or **skipped**, and why ("no running story fits this one").

   At the approval stop or the review, check the script, title and `summary` against the list again and update it.
4. Items under **For the user** in the guide are not production work: posting schedules, retitling videos already up,
   thumbnails. Never act on them during a video. Mention one only when the user asks what the analytics say.

## What the guide can't change

House rules win, every time. The guide is advice from view counts, so it never overrides any of the following:

- **CLAUDE.md:** the hard rules (facts only from the article and fact-check, licenses, the handoffs, one standard for
  every side, President Trump, blocked sources, new rules going forward only) and the blocked upload themes.
- **The user's own instructions** for this video.
- **The memory rules:** "epic only" for the auto run, no colons, 1.0× voice, the visual-variety rotation, and the rest.

If an item conflicts with one of these, skip it and say which rule won. The guide never adds a fact, a claim or a
source: "open with the most surprising true fact" means the most surprising fact the fact-check already holds. It
never changes the success rating's points. Those come from the numbers in vidanalysis, and the guide's advice usually
already shows up in them.
