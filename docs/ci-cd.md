# CI/CD

Every push to `main` ships what it touched, after CI passes. Secrets live in
Proton Pass; GitHub holds one read-only Proton Pass token, scoped to the
`production` environment.

| Workflow | Runs on | Does |
| --- | --- | --- |
| `ci.yml` | pull requests; called first by the two below | `bun lint`, `bun fmt --check`, `expo lint` (mobile), typecheck (`bun check`, api/web/mobile), `bun test` in `apps/api`. Bun pinned to 1.5.0. No secrets. |
| `deploy.yml` | push to `main` touching `apps/api`, `apps/web`, `bun.lock`, deploy scripts; manual run (all / backend / frontend) | `scripts/deploy-backend.sh` (`bun build --compile --trim` to one linux-x64 executable, `pg_dump` backup, `db:push`, restart) and/or `scripts/deploy-frontend.sh` (build, rsync). Backend first. |
| `mobile-release.yml` | push to `main` touching `apps/mobile` or shared utils → Android to Play **internal** + iOS to **TestFlight**; GitHub release → both, attached to the release; manual run | builds, signs, uploads. Build numbers: max(store's next free, app.json) (`scripts/play.sh`, `scripts/asc.sh`). |

## How the secrets flow

```
GitHub environment "production"  ──  PROTON_PASS_TOKEN
        │   Proton Pass token "spentowl-github-ci": viewer on vault "SpentOwl CI" only,
        │   expires 2027-12-06 (a copy is in Dev Keys → "SpentOwl GitHub CI token (PROTON_PASS_TOKEN)")
        ▼  protonpass/load-secret-action (pinned by SHA), values masked in logs
Proton Pass vault "SpentOwl CI"
  ├─ Android upload key   keystore_b64, store_password, key_alias, key_password
  ├─ Tailscale bombay-beaufort   oauth_client_id, oauth_secret
  │                       (copy of pass://CI/tailscale-bombay-beaufort, the master shared with the
  │                        other hishivam repos; Proton's per-item token grant fails, so CI reads a copy)
  ├─ Tailscale CI         old taild8dbdb client from the oc days, unused since 2026-12-14
  └─ App Store Connect    key_id, issuer_id, key_p8_b64, dist_cert_p12_b64, dev_cert_p12_b64,
                          dist_cert_password (one password for both p12s)
                          (team API key "SpentOwl CI", Admin, key 6P88FPM952; Apple Distribution
                           + Apple Development certs made for CI on 2026-12-07, expire 2027-12-07;
                           archive signs with Development, the export re-signs with Distribution)
```

To add a secret: add a field to an item in "SpentOwl CI" and one line to the
workflow's load step, `NAME: pass://SpentOwl CI/<item>/<field>`, then read
`steps.pass.outputs.NAME`. Nothing changes in GitHub.

- The deploy job joins the **bombay-beaufort** tailnet as an ephemeral `tag:ci`
  node through the Tailscale OAuth client (scope `auth_keys`, tag `tag:ci`)
  and reaches `hishivam` over **Tailscale SSH**. No SSH key is stored; the host
  key of `hishivam` is pinned in `deploy.yml`. The tailnet policy lets `tag:ci`
  SSH as root into `tag:prod`, and `hishivam` is tagged `tag:prod`.
  (Until 2026-12-14 prod was `oc` on tailnet `taild8dbdb`.)
- The policy's allow-all ACL (`*` → `*:*`) means a `tag:ci` node can open
  connections to every device on the tailnet. SSH logins stay limited to
  `tag:prod`.
- The prod `DATABASE_URL` is never stored for CI: the deploy reads it from the
  server's `/etc/spentowl/env`, as the local deploy does, and masks it in the logs.
- Google Play uploads use Workload Identity Federation (`bun play:setup`), not
  a key.
- Secret-using jobs run only on `main` / `v*` tags (environment branch policy),
  never on pull requests, so a fork's PR can't reach them. The repo is public,
  so its Actions logs are too: the deploy scripts don't print the service journal in CI.

## Setup (done 2026-12-06 unless marked)

1. Tailscale: `oc` tagged `tag:prod`; OAuth client created into Proton Pass.
2. Proton Pass: vault "SpentOwl CI" filled (`bun secrets:ci` refreshes the
   Android item); token `spentowl-github-ci` created and scoped.
3. **GitHub (needs a repo admin)**: environment `production` limited to
   `main` and `v*` tags, then the token as its secret:

```bash
gh api -X PUT repos/Sonal-19/finance-tracker/environments/production -F "deployment_branch_policy[protected_branches]=false" -F "deployment_branch_policy[custom_branch_policies]=true"
```

```bash
gh api -X POST repos/Sonal-19/finance-tracker/environments/production/deployment-branch-policies -f name=main -f type=branch
```

```bash
gh api -X POST repos/Sonal-19/finance-tracker/environments/production/deployment-branch-policies -f name='v*' -f type=tag
```

```bash
pass-cli item view "pass://Dev Keys/SpentOwl GitHub CI token (PROTON_PASS_TOKEN)/token" | tr -d '\n' | gh secret set PROTON_PASS_TOKEN --env production -R Sonal-19/finance-tracker
```

```bash
for s in ANDROID_KEYSTORE_B64 ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_ALIAS ANDROID_KEY_PASSWORD; do gh secret delete "$s" -R Sonal-19/finance-tracker; done
```

4. **iOS (done 2026-12-07)**: item "App Store Connect" in "SpentOwl CI" with the
   six fields above. The certs' private keys exist only in those p12s. Before
   2027-12-07, make new DISTRIBUTION and DEVELOPMENT certs (ASC API
   `POST /v1/certificates` with a CSR, or Xcode → Settings → Accounts), export
   them as p12s and replace `dist_cert_p12_b64`, `dev_cert_p12_b64` and
   `dist_cert_password`. Set the repo variable `IOS_UPLOAD=false` to build
   without uploading to TestFlight.

Renewing the token (before 2027-12-06):
`pass-cli personal-access-token renew --personal-access-token-name spentowl-github-ci --expiration 1y`
gives a new value: save it in the Dev Keys item and run the `gh secret set`
line again.

## Try it

Actions → Deploy → Run workflow (target `frontend` is the least risky first
run), then Mobile release → Run workflow (android).
