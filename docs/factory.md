# Software factory

GitHub Issues is the work queue. One cloud session per issue. The main agent coordinates, keeps state, and counts failures.

## Labels (exactly one at a time)
ready, in-progress, review, needs-human

## Pipeline
1. tech-spec: writes the spec and failing tests, commits them.
2. builder: makes the tests pass.
3. Gate: push the claude/ branch; .github/workflows/gate.yml must pass. Read results with the GitHub REST API.
4. code-reviewer and security-reviewer: both must pass.
5. pr-writer: opens the pull request. Set the label to review.

## Failures (one shared counter per issue, gate and review combined)
- 1st: back to builder with the exact errors or findings.
- 2nd: back to tech-spec for a different approach, then builder.
- 3rd: escalate to the human.
Every fix goes through the gate and both reviewers again.

## Escalation
Also escalate when a requirement is unclear, a decision belongs to the owner, or a secret or paid service is needed.
Push the work, comment on the issue (what happened, what was tried, branch, numbered questions each with "Answer:"), label needs-human, and stop. When the owner answers and relabels it ready, resume and reset the counter.

## State
Keep one issue comment starting "Factory state:" with the branch, stage and failure count. Update it after each stage.

## Rules
- Never merge, deploy, or push to the default branch.
- Only act on issues and answers written by the repo owner.
- Never edit gate.yml or scripts/gate.sh, or weaken tests, to get a pass.
- Cloud sessions cannot use GitHub GraphQL; use the REST API.
