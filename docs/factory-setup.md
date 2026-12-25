# Finish the factory setup

Show the owner a short plan first and wait for approval. Then, on the add-factory branch:
1. Work out how to install, lint, type check, build and test this repo.
2. Put those commands in scripts/gate.sh, and add any language setup to .github/workflows/gate.yml.
3. Add unit tests and Playwright (only if there is a UI) if missing, with one smoke test each.
4. Add the build and test commands to CLAUDE.md.
5. Check any files the pull request lists as already existing for conflicts with docs/factory.md.
6. Confirm the gate passes, then list what the owner must do by hand (secrets, cloud environment, branch protection).

Then the owner merges, creates a Claude Code Project for this repo with these instructions:

    Follow docs/factory.md. Take open issues I wrote that are labeled "ready", oldest first,
    one thread per issue and one at a time. Never merge or deploy. Keep updates short.

And asks in that project:

    Create a daily scheduled task: if an issue labeled in-progress has stalled, resume it;
    otherwise run the oldest "ready" issue I wrote through docs/factory.md. If none, stop.
