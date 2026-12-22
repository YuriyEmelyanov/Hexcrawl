# Release promotion

The production workflow never runs npm or rebuilds the approved application. `Check`
builds one production bundle, tests that bundle plus the existing specialized fixtures,
then retains an immutable Actions artifact for a successful attempt. The artifact has
`dist/` and `manifest.json`. The latter records each file path, byte count and SHA-256,
as well as the actual checkout and its Git tree. The private Sites wrapper may differ,
but the deployed application files must come unchanged from this `dist/`.

## Standard PR release

1. Wait for the complete green `Check` run on the current PR test merge. The artifact
   is `hexcrawl-release-<run-id>-<attempt>`. Use its immutable numeric artifact ID
   and GitHub's exact ZIP digest. Do not select by name alone. Download the bundle
   and verify with `node scripts/ci/release-bundle.mjs verify <folder>`.
2. Deploy that **downloaded** payload to the owner-private test stand without running
   another production build. Check the stage editor and player assets against the
   manifest. Record the deployment ID, displayed version and SHA-256 of exact
   manifest.json bytes. Get owner approval for that specific version before merge.
3. Save this machine-readable approval receipt on the owner-controlled
   `agent-operations` branch at
   `agent-work/releases/approved/pr-<PR-number>.json` before merging. Only trusted
   release operators should have permission to change these receipts. The existing
   main-merge authorization remains necessary; a receipt alone cannot publish.
   Use this shape, substituting actual observed values (hashes are full lower-case):

   ```json
   {
     "schema_version": 1,
     "repository": "YuriyEmelyanov/Hexcrawl",
     "pr_number": 557,
     "head_sha": "<PR head>",
     "base_sha": "<tested main/base>",
     "checkout_sha": "<actual synthetic PR merge SHA>",
     "checkout_tree": "<actual Git tree SHA>",
     "workflow_run_id": 123,
     "workflow_run_attempt": 1,
     "artifact_id": 456,
     "artifact_digest": "sha256:<exact GitHub artifact ZIP SHA-256>",
     "manifest_digest": "sha256:<original manifest.json SHA-256>",
     "stand": {"deployment_id": "appgdep_example", "version": 110},
     "approval": {"by": "YuriyEmelyanov", "at": "2026-12-22T11:38:00Z"}
   }
   ```
4. Immediately before merging, re-read main and the PR: require receipt base == current main, receipt head == current PR head, and the same completed green attempt and artifact ID/digest. If anything has changed, return to step 1. Merge the reviewed PR only after owner authorization. Production accepts only the unique associated, merged,
   same-repository PR and receipt whose source checkout's tree equals the main
   release tree and whose tested base equals the merge's actual first parent.
   This works for squash commits with a different SHA, not for unprovable rebase
   sequences or a stale base. GitHub API supplies the checkout Git object, while
   `run.head_sha` is used only as an association hint and is not the tested tree.
5. The main workflow checks the fixed Check workflow and every required job
   on that exact attempt, rejects expired or replaced artifacts, verifies the ZIP
   digest, safely extracts regular files, checks exact app bytes and wraps the same
   payload for Pages in its current run. Only the Pages deploy job gets Pages/OIDC
   write permission. It rechecks current main immediately before deploying.
   Afterward, the smoke job checks the real public editor/player HTML and each
   directly referenced JS/CSS file against approved bytes.

The proposed Check workflow has no Pages-write or OIDC permission. The deploy workflow runs only on main. On 22 Dec 2026 the GitHub Pages environment had a single deployment branch policy for `main`; `main` and `agent-operations` were not covered by branch protection or rulesets. Before cutover verify that only the owner and explicitly authorized release operators/apps have write access. The receipt is trusted operational metadata, not a cryptographic signature. Do not treat arbitrary PR/test output as authorization. The read-only prepare job uses `contents: read`, `actions: read` and
`pull-requests: read`. Keep source run and published receipt links in release
notes. If retrying on the same workflows, **Re-run all jobs**, because the artifact
and browser gates are scoped to one attempt.

The `promotion-dry-run` Check job exercises the same Pages packaging action without Pages-write permissions. Both dry run and production prepare compare every regular file in the actual tar (including hidden files) with the verified manifest before deployment. An archive that drops or changes even a single file blocks release.

## Direct push, obsolete candidate or expired artifact

The old live version remains in service. Run **Check** manually on the exact
current main SHA, wait for the full check, and deploy that artifact to the private
stand for fresh acceptance. Record the same receipt except `pr_number: null`,
`base_sha: null` and both `head_sha` and `checkout_sha` equal that current main
SHA. Write it to `agent-work/releases/approved/main-<SHA>.json`. Run
**Deploy to GitHub Pages** manually on main with the input `main-<SHA>`
(no extension). It rejects a receipt for any other main HEAD. Do not substitute
another artifact on cache miss or treat a failed/skipped matrix job as success.

## Rollback and migration

This first cut intentionally does **not** provide a privileged automatic replay
of a stale build. The safe fallback is an owner-authorized revert branch on
current main, then the same candidate, stand and publish steps. Preserve prior
release evidence for diagnosis. If the smoke step fails, Pages may already be live:
inspect actual public bytes, either correct a propagation issue or roll back by
this revert procedure. A workflow reaction cancelling a failing smoke does not
undo a deployment. The main freshness check narrows races but is not an atomic
lock with out-of-band pushes; avoid changing main while Pages is publishing.

Before enabling production, test exact app payload parity, promotion's negative
cases, and timing against the prior pipeline in a non-publishing validation run.
Do not merge the workflow cutover until its candidate is staged and approved;
the first cutover may need manual main preparation if the older main could not
supply an approved artifact. The current live site is not changed by a failed gate.
