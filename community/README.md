# Run the AgentEval community pilot

## Approve the next eight challenges

Use one pull request into `main` that changes only `community/challenges/YYYY-MM-DD.json`. Name it for the first Monday in UTC. Copy a previous batch, replace all eight IDs and dates, and choose verified [Museum cases](../docs/guide/failure-museum.md). Draft from reviewed examples and contributor suggestions. Invite distinct variations and one check people can take back to their own project.

Run `node --test community/*.test.mjs` and `node community/preview.mjs`. After committing, run `node community/preview.mjs "$(git rev-parse origin/main)"` to preview only the change against an up-to-date base. Check the commands, rendered links, task, evidence, dates and final copy. Never include private recordings or real credentials.

**Merging the dedicated PR approves all eight posts.** Only the designated maintainer (`lokesh75-kank`) should squash merge it. A branch merge into any other base cannot authorize a post. Keep the batch separate from code and documentation. If the first Monday has arrived before approval, shift the new schedule forward and preview again. To edit a future issue, change only that batch, leave elapsed entries intact and review a new preview.

## Publication and recovery

GitHub Actions checks at 16:23 UTC on Mondays and retries on subsequent days of the same week. It posts at most one approved challenge for that week. A draft or an ordinary PR never triggers posting. The publisher has no model dependency. The final marker in each issue identifies the challenge and week. Leave it intact, even when closing the issue.

- **Preview.** Run Weekly community challenge on main with the publish box unchecked. Locally, use `node community/publish.mjs` with an authenticated GitHub CLI. A preview reads GitHub without posting.
- **Verify.** Compare the first published issue with the PR summary. Check the next Monday in the queue. Leave room for several responses and link follow-up reports and PRs.
- **Pause.** Disable Weekly community challenge in Actions. Community weekly review can continue. If a post timed out, inspect both open and closed bot issues first. Keep the original issue and marker. Resolve any approval or API warnings before re-enabling. A manual retry on main with publishing checked uses the same guards. Missed weeks are never backfilled.
- **Refill.** Check the warning in the Actions summary when two weeks remain. Prepare the next batch separately. When the queue runs out the job posts nothing.

## Review once a week

Open **Community weekly review** in Actions for the Sunday summary. Budget 10 minutes for triage, 35 for reviews and 15 for follow-up with developers who offered evidence. Use part of the review time to prepare and approve the next batch. Record actual time and the oldest open submission. Leave work that needs more review pending.

Apply these labels during triage. Create each label in GitHub when first needed. Only use public, reviewed evidence. The report reads issues and pull requests. Comments, edits and bot messages do not count as new submissions.

| Label | Apply when |
|---|---|
| `community-verified` | A useful report, reproduction or check improvement has been reviewed. Mark one record for the same person's same contribution. Credit distinct work separately. |
| `duplicate` or `invalid` | Exclude the submission from counts. |
| `project-verified` | A [working integration](../CONTRIBUTING.md#share-a-check-from-your-project) demonstrates a pass and an intentional failure on an independent project's default branch. Use a public GitHub permalink with the full commit SHA as the first revision link. |
| `project-no-change` | The project confirms it has had no relevant change since adoption. |
| `project-changed` | A later integration report or PR links a new relevant revision. Apply `project-verified` to that record as well. |
| `project-rerun` or `project-no-rerun` | On the later record, confirm a fresh evaluation or an explicit decision to skip it. A replay of the same recording does not verify a changed agent. Leave missing evidence unknown. |

Use a fresh project record for the later revision. Do not change the original link. Verify the linked test and policy manually before applying labels. Never execute untrusted code in the publisher or report job. Private use and projects outside these public records remain unmeasured. A link in the review summary points to a public submission. Ask for permission before featuring a project.

## Day 30

The first published issue starts a 30-day UTC window. Run the read-only review manually at the end or use the following Sunday's summary. It retains the first 30 days alongside current activity and reflects later triage of those records. Compare confirmed returns with starters who had a chance to return. Check GitHub Insights for traffic separately. Choose month-two targets based on this baseline and the time spent reviewing. Revisit Arena once several cases have reproducible starting files and independent checks.
