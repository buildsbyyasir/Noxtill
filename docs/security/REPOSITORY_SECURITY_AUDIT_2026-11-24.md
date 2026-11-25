# Noxtill Repository Security Audit and Remediation — 24 November 2026

## Executive status

The audited main snapshot `4d681cf44a49d4d4efc44a3d4880405a15fcc9b0` contained an injected obfuscated loader. A subsequent malware-only remediation was merged to main in commit `9cad58a22b472d875a39c30479b34c1f429ba4f7`. The automatic AWS deployment workflow was disabled in commit `c4292dfc24e1d874dbe60de13c7b657c08d484a2`.

Known malicious entry points (`init`, `backend/init`, `frontend/init`) are absent from the post-remediation main tree, and the frontend PostCSS configuration is restored to its short Tailwind configuration. This is not proof that all application behavior or the production host is clean.

## Confirmed historical findings

- The original loader files were identical obfuscated JavaScript appended after legitimate initialization code.
- The loader included a detached child process, remote endpoint discovery, HTTP(S) payload retrieval, and dynamic execution of downloaded code. This proves capability in the source, not that it executed on production or stole credentials.
- Root, backend and frontend npm commands previously invoked the loader.
- The frontend PostCSS configuration contained a second injected obfuscated payload after the valid configuration.
- October and November Git history includes multiple cleanup/reintroduction cycles. November alternate merge trees did not match the normal GitHub-generated PR merge trees.
- Git commit identities identify the account recorded on a commit, not the human behind the keyboard. A compromised account or token remains possible.

## Remediation completed

- Removed the root, backend and frontend loader files.
- Removed the injected PostCSS content and restored the normal PostCSS configuration.
- Removed launcher invocations from npm scripts.
- Removed confirmed local editor auto-run files and local development artifacts.
- Added a repository malware scanner and CI gate.
- Disabled automatic AWS deployment while the incident is investigated.
- Added CI hardening: read-only contents permission, checkout credentials are not persisted, and a pinned baseline scanner runs before the enhanced scanner.
- Added npm preinstall scans at the root, backend and frontend.
- Updated Docker build stages to copy source and the scanner before dependency installation, so the install-time scan can inspect the source tree.

## Verification status

- The enhanced malware-guard step passed on the earlier security branch commit `1dfe06ad1a06f11f90723b0ce7dc5e6abf2dc7e9`.
- A follow-up branch based on the post-remediation main adds the pinned baseline scanner and install-time checks. Its own complete CI must pass before merge.
- Known loader paths and the restored PostCSS file were rechecked in the post-remediation tree.
- Dependency install, build, tests and production deployment are separate verification layers; a static scan passing does not substitute for them.

## Remaining incident-response work

1. Complete backend and frontend CI, including dependency installation, lint, typecheck, tests and builds.
2. Inspect the production EC2 instance, running processes, containers, scheduled tasks, startup services, SSM history and CloudWatch logs. Establish the exact production release SHA.
3. Rotate potentially exposed AWS, GitHub, database, payment, SMTP and third-party credentials. Review token use and access logs.
4. Review GitHub audit events, collaborator access, PAT/SSH keys, GitHub App permissions, branch protections and workflow changes.
5. Keep production deployment disabled until code verification, host investigation and credential rotation are complete.
6. Consider a carefully planned Git history rewrite after all branches and references are reviewed. Removing malicious files from the current tree does not erase old malicious blobs from historical commits.

## Scope and limitations

This was a static repository and Git-history review plus targeted CI checks. It was not a line-by-line manual audit of every TypeScript/JavaScript file, a complete dependency supply-chain certification, or a forensic examination of the production host. Production runtime compromise and credential theft remain unconfirmed. No scanner can guarantee that a repository contains no malicious behavior.


## Branch-reference coverage follow-up — 24 November 2026

The repository had 17 active branch refs and no Git tags at the time of this check. Their current trees were previously checked for the known loader paths, which were absent. This was not a full scanner pass of every branch tip.

A follow-up CI change now fetches every remote branch and tag using a short-lived, read-only GitHub token scoped to one fetch step. It then runs the independently pinned baseline scanner and the reviewed enhanced scanner against every fetched ref. The enhanced scanner integrity check runs before the enhanced scanner is executed. The token is not persisted in Git configuration and is not available to npm lifecycle scripts.

The all-ref workflow change must complete its own CI run successfully before it is treated as verified. If a legacy branch tip contains an old malicious file or a heuristic hit, CI will report the exact ref and file; that branch must be reviewed and cleaned before it is merged. No branch or tag has been deleted as part of this change.


## Legacy feature-branch finding — 24 November 2026

The all-ref scanner found `feature/seven-client-modules:docs/support.js`. Review showed a generated design-component runtime that fetches component HTML/external module source and evaluates component logic with `new Function`. Its comments describe it as generated output, but the corresponding `dc-runtime/src` source directory, HTML entrypoints, and component documents were absent from that branch tree, and repository code search found no references to the artifact. This is a high-risk dynamic-code execution capability; the review did not establish that it was malware or that it executed.

To keep the stale feature branch from reintroducing an unused remote-code-evaluation artifact, only `docs/support.js` was removed from that branch in commit `ff385e2b4c5476d1500b018fb8e1e0c8dda392db`. The rest of the feature branch was left untouched. The all-ref scanner must be rerun to discover any further findings across all branch heads.


### Additional copies removed from legacy branches

The same orphaned generated runtime was present at the tips of `fix/patch-vulnerabilities-96a6cec9-1791305074`, `free-tools-favicon-update`, `fullcode`, `module21-contact-center`, `new-Test-branch`, and `updatedCode`. The first four used blob `cb009b69ec6b5e00f48c6287a587fe7e0c6c421b`; the latter two used blob `1cde5a16a6dc29a732c7e7325fe66710882f83f6`. Only `docs/support.js` was removed from each branch. No feature source or other files were changed. The all-ref scan must still finish before this cleanup is marked verified.


## All-reference scan result — 24 November 2026

The updated all-ref CI workflow completed its malware gate successfully on branch commit `d988248f85c36e4dabdf1928da2e2bd8a13c9456`. It fetched and scanned 18 remote branch/tag refs (18 branch refs, no tags) with both the independently pinned baseline scanner and the reviewed enhanced scanner. Every scanned ref passed after the orphaned `docs/support.js` runtime was removed from the seven affected legacy branch tips and the CRLF-only byte-identical converter blob was pinned to the reviewed allowlist. Candidate-commit scanning and scanner-integrity verification also passed.

The verification-only push trigger has been restored to `main` before this PR is merged. The `pull_request` trigger remains scoped to PRs targeting `main`.

## Current remediation update — 25 November 2026

The latest checked main snapshot is `77377f4975ad7c1c5c4aa269887aeee8ea419219`.

- The latest checked CI run (`45608967599`) passed the malware-guard job and scanned 21 branch/tag refs.
- That CI run did not pass overall: backend lint reported four errors (two Prettier errors in `backend/src/common/cors.spec.ts`; two unsafe callback-type errors in `backend/src/main.ts`); frontend lint passed with 166 warnings; frontend TypeScript passed; frontend production build failed while prerendering `/compare/noxtill-vs-zoho-one`.
- Frontend `npm ci` reported 16 dependency advisories: 8 moderate, 7 high, 1 critical. The package-specific advisory list was not present in the install summary and must be captured by `npm audit --json` before any dependency is upgraded or removed.
- The repository malware guard is a targeted static detector for known loader signatures and correlated suspicious patterns. It is not a full semantic malware analysis and cannot certify the absence of every malicious behavior.
- The production server, its runtime state, credentials and AWS/GitHub access history are outside this repository scan and remain unverified.

This update is factual status, not a declaration that production or the entire application is safe.

### Frontend Node runtime alignment — 25 November 2026

The frontend lockfile installs `@zxing/library@0.23.0`, whose declared engine is Node.js `>=24.0.0`. Before this remediation the frontend CI and both frontend Docker stages used Node.js 22, which produced an unsupported-engine warning during install. The remediation branch aligns the frontend CI runner, build image and runtime image to Node.js 24 and declares the same minimum in `frontend/package.json`. Backend remains on Node.js 22 because this finding is frontend-specific. Node.js 24 is listed as an LTS release by the Node.js project; Next.js 16 documents a lower minimum Node.js version, so 24 is above its stated minimum. This runtime change still requires successful CI and staging verification before production use.
