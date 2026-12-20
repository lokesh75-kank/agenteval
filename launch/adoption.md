# Pilot one regression check

Use the [published Vitest example](../docs/guide/vitest.md) while the new CLI is in review. Start in a disposable checkout. No agent session, provider key or telemetry is needed. Keep feedback and project listings optional.

## A 30-second failure demo

Prepare the example before recording. Show only the fixture directory and these two commands. Run each separately.

```sh
node check-count.mjs 12
node check-count.mjs 1
```

The first exits 1 with `MISMATCH  reported 12, verified 1`. The second exits 0 with `MATCH  reported 1, verified 1`. Show the single test in `refund.test.mjs`. Both runs had a green suite. Only the claimed count changed. The inputs are scripted. Avoid implying either assistant made this claim in a real session.

## Maintainer walkthrough

1. In a working Vitest project, pick a regression that already has a deterministic local test. Confirm the test passes without AgentEval. Review the package and install `agenteval-core@0.5.0` as an exact development dependency with the project's package manager.
2. Copy the [sample policy](../examples/vitest/agenteval.coding.yaml) to the Git root if no policy exists. Replace `refund.test.mjs` in the command and protection list with your test path. Remove `check-count.mjs` from protection if you aren't using that script. Keep the policy protected. Check the Vitest executable path and review every command before running it.
3. Run `npx agenteval verify`. In a disposable branch, reintroduce the bug in the implementation. Repeat verification and expect exit 1 with a failing test. Restore the implementation and expect exit 0 with the right count. Save the reproduction steps. A green check alone does not demonstrate that the test catches the regression.
4. Review the policy and lockfile diff. Keep the check local or adapt the [workflow templates](../docs/guide/github-actions.md). For a new repository, that guide also gives a minimal Node example.
5. If helpful, share a [public integration](https://github.com/lokesh75-kank/agenteval/issues/new?template=integration.yml) with a commit permalink, versions, commands and the regression. Keep private prompts, logs and local paths out of issues. A maintainer can report a blocker without requesting a listing.

## Drafts for review

Use only after approval and where maintainers welcome project introductions. Choose one relevant channel per project.

**Vitest maintainer**

> I maintain AgentEval. Would you try it against one regression your Vitest suite already catches? The [example](https://lokesh75-kank.github.io/agenteval/guide/vitest.html) compares a reported count with a fresh run. I'd like to know where the setup breaks in an existing project. A short description is enough.

**Codex and Claude Code communities**

> How do you check a coding assistant’s “all tests passed”? I built a [local example](https://lokesh75-kank.github.io/agenteval/guide/verify-fix.html) that runs the same assertion after three changes. One leaves the bug, one edits the test and one fixes the function. The assistant is scripted. The checks are real. Which of these would your CI catch?

**Contributor task draft**

> Add a mixed JavaScript and Python example using one Vitest test and one pytest test. Start from a clean Git repository, use the released guided setup CLI and document a scoped count. Make only the Python test fail, then fix it. Include both exit codes, a JSON assertion and a test that canceling setup leaves no policy. No network access after dependency installation. Link the example from the guided setup guide.

Recheck open issues before filing. Keep [the failure gallery](https://github.com/lokesh75-kank/agenteval/issues/37) and [the comparison protocol](https://github.com/lokesh75-kank/agenteval/issues/40) in their existing threads.

## Review evidence weekly

Keep a private copy of this header outside Git. Use anonymous IDs for volunteers. Record only voluntarily provided feedback.

```csv
week,pilot_id,repo_url,commit_url,runner,version,install_seconds,demo_seconds,explained_failure,blocker,verified_pass,verified_failure,merged_default_branch,ci_run_url,listing_consent
```

- Establish the baseline by reviewing submissions and public links. An empty ledger means no confirmed examples yet. It cannot tell us how many people use the tool privately.
- Count each independent project once after checking a merged default-branch integration at a specific revision and reproducing both outcomes. Exclude our examples, duplicate forks and unmerged experiments. Count automatic checks as a subset when a workflow run confirms use. Feature only consenting projects.
- Track downloads by package and time window separately. Record changes in the most common setup blocker. Aim for five volunteers, four who can explain a failed demo within 60 seconds after installation, and three merged integrations by day 30. Recheck the links at day 90 with a target of ten integrations.
- For the January 2 discovery retest, keep the frozen prompts private. Score 15 blind trials per assistant separately. The goal is six verified top-three recommendations per assistant across at least two tasks. Exclude directed setup tests and report missing trials separately.
