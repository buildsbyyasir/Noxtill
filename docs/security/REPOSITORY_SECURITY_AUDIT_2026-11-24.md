# Noxtill Repository Security Audit — 24 November 2026

## Status

**Main is still infected. Do not run, build, or deploy `main`.** Eleven other branch tips have targeted cleanup commits and their known loader/editor-startup paths were rechecked. No merge or production deployment was performed.

## Confirmed malicious code

On `main` at `4d681cf44a49d4d4efc44a3d4880405a15fcc9b0`:

- `init`, `backend/init`, and `frontend/init` are identical 20,329-byte blobs (`a8b974ccd906d8ac77ad9090ef45f31f5082fce2`).
- Root, backend, and frontend npm scripts invoke `node init`.
- `frontend/postcss.config.mjs` is 19,368 bytes and contains an obfuscated payload after the normal config. A clean baseline is 94–101 bytes.
- The loader includes obfuscated JavaScript, `child_process`, a detached Node process, Ethereum JSON-RPC queries used to discover server addresses, HTTP(S) requests, custom base64 payload-header decoding, and `eval` of retrieved code. This confirms remote-code-execution capability in source. It does **not** prove payload execution or credential theft.

## Historical source / Git account attribution

These are GitHub commit identities, not proof of which human physically operated an account:

- **2 Oct 2026:** `c130f7353770aaa9615bc232341a45446bd5b21b`, authored/committed as `Waleedamin008`; obfuscated PostCSS and VS Code auto-run content.
- **4 Oct 2026:** `1ab72e552b097e7370a8a3b4fff67437228aa7dc`, authored/committed as `Waleedamin008`; described as security cleanup of the October 2 payload.
- **8–11 Oct 2026:** `ba63704d68b314ce12464dadbb267d64c631121d` and `8455da7e04742f5080dde6f7eeddb2f2c8d885e8`, under `Waleedamin008`, are in the history of the `api.js` loader.
- **12 Oct 2026:** `2eaa9a5c2ee2cfc8c9d6a7cf005c4782fe61a1c8`, under `Waleedamin008`, adds another obfuscated PostCSS payload.
- **13 Oct 2026:** cleanup commit `a89b9d2dc07a4c21038e177e46bc9f8a941477db` says commits `ba63704`, `8455da7`, and `2eaa9a5` were pushed by collaborator account `MUmerch641` and re-committed under another author's name. That statement is from the cleanup commit message; I did not have GitHub push-actor audit logs to independently verify the actor.
- **17 Nov 2026:** PR #32's normal GitHub merge commit `283f2bc97f0ecd0dd76a48ac4082db2119afaa06` is clean. Alternate merge `238749f7810b6ff23df529f88d868ac54dd48fe8` has the same parents but a different tree containing three `init` loaders and injected PostCSS/ESLint/VS Code content. GitHub records author `fullstackpro07`.
- **19 Nov 2026:** PR #33's normal GitHub merge `0d81391a8283c93878e8b33b06cbc4b6dd84644f` is clean. Alternate main merge `4d681cf44a49d4d4efc44a3d4880405a15fcc9b0` has the same parents but a different, infected tree. GitHub records author/committer `MUmerch6`.

Those two November comparisons are strong evidence that alternate merge trees, not the clean GitHub-generated PR merge results, were written to main. The commit account can be identified; whether an account was compromised cannot be determined from commit metadata alone.

Current collaborator permissions observed: `fullstackpro07` = admin; `MUmerch6` = write; `MUmerch641` = none; `Waleedamin008` = none. Current permission does not establish historic permissions.

## CI and deployment

GitHub Actions run [44673422242](https://github.com/fullstackpro07/Noxtill/actions/runs/44673422242) on 20 Nov failed at `malware-guard`; backend and frontend jobs were skipped. The deployment workflow is gated on successful CI for a main-branch push, so this failed run did not pass the deployment gate. This does **not** establish whether any earlier build or deployment executed the loader. Production runtime status is unknown.

## Static review scope and limits

- Recursive main tree inventory: 6,392 tracked files; tree was not truncated. 12 branches were inspected.
- Targeted content review: loaders, npm manifests, PostCSS/ESLint/VS Code startup files, malware guard, CI/deploy workflows, selected developer scripts, and the tracked development log.
- Dependency lockfiles contain 1,648 package entries. All resolved package URLs inspected were on `registry.npmjs.org`; no custom registry/Git URL was found. Install-script entries include expected dependencies such as Prisma, bcrypt, Puppeteer and native platform packages.
- `backend/.dev-server.log` is 18,104,279 bytes; reviewed matches were normal NestJS CLI/task-kill output. The checked log had no obvious AWS access key, GitHub token, private-key block, JWT, DB URL, auth bearer, or email pattern.
- No suspicious code was executed. No `npm install`, build, test, or app start was performed.
- This is a static audit and targeted source review, **not** line-by-line manual review of every application source file. Production host, AWS/SSM/CloudWatch runtime evidence, secret usage logs, and GitHub push audit logs were not available. Credential theft/execution is unconfirmed.

## Cleaned branch tips

Known malware loader paths and confirmed editor auto-run files have been removed from these branch tips; npm script hooks were cleaned; clean PostCSS/ESLint configs restored where infected; `.env` and `.env.*` ignore rules restored; the tracked development log and local Claude permission file removed where present.

| Branch | Cleaned head |
|---|---|
| `codex/aws-release-cleanup` | `c94807ffc98ab7a72aa0f65c857077546d87ad49` |
| `feature/seven-client-modules` | `a67e7895d88d22658f157cb146a0fde92f6f6350` |
| `fix/patch-vulnerabilities-96a6cec9-1791305074` | `e4a896b8141be46ba2a6aa22bf226ba6bab43feb` |
| `free-tools-favicon-update` | `b9dad168cbe780bf3deb098d93fdfb5898412440` |
| `fullcode` | `caf2f54212d6c57f989b6c8f3bf42c169c96c0ea` |
| `integration/merge-contact-center` | `57b75ac19dfbde3a6cd937cfffb9ee8e092ad88f` |
| `module21-contact-center` | `7a8492f23c25dcf0980192aee8b72e36eb810dc7` |
| `new-Test-branch` | `6b07bfc474af90333a4e4e16395fd14444ced4d5` |
| `noxtill-transformation-2026-11-24` | `a950d0ddfb7f11e8afbcc8c4210f28e12c100c21` |
| `security-cleanup-2026-11-24` | `85779107906ced68685061d4fd39ae6ed1a519fb` |
| `updatedCode` | `4696828757991ffcf6a06be40ad6e3a1df609ebf` |

Final recursive tree checks found none of the known `init` / `api.js` loaders, fake fonts, malicious PostCSS/ESLint blobs, or auto-run VS Code task files at those 11 branch tips. The security branch's malware guard was widened to scan markdown/text, env files, npm config files, additional source/config types, and to flag oversized files rather than silently skip them.

## Required next steps

1. Keep `main` frozen. It still contains the loader and npm execution hooks.
2. Review the dedicated `security-cleanup-2026-11-24` branch and explicitly authorize a PR/merge to `main`. This audit did not create a PR or merge to main.
3. Before any CI/build, review dependency lifecycle scripts in an isolated disposable environment; disable deployment while doing so.
4. Check AWS EC2/SSM, processes, scheduled tasks, containers, deployment directories and CloudWatch logs; establish the production commit SHA.
5. Rotate potentially exposed AWS, GitHub, DB, payment, SMTP and third-party API credentials. If the loader executed, it could access its Node process environment.
6. Review GitHub audit logs, push events, PAT/SSH key inventory, collaborator invitations, branch protection and workflow modifications to identify the exact push actor/session/source machine.
7. Only after static verification and credential rotation, run `npm audit`, lint, tests and builds in isolation, then release from a verified clean SHA.

**Final status:** 11 non-main branches have targeted cleanup commits and known malware paths rechecked. Main remains infected. Noxtill cannot yet be declared fully clean or safe to deploy.
