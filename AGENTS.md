# Zapier Development Instructions

These instructions apply to the entire Zapier directory.

## Workspace and branch

- Work in `zapier` on the existing `main` branch.
- Do not create another branch or a Git worktree for this project.
- Keep all Zapier source, tests, scripts, documentation, and package outputs under this directory.
- Preserve unrelated changes elsewhere in the repository.

## Language

- All authored application code, comments, identifiers, UI labels, help text, error messages, log messages, test descriptions, and package metadata must be English.
- Do not put Chinese text in application code, including Chinese text disguised as Unicode escapes.
- Collected content and user-provided data may contain Chinese or any other Unicode text. Preserve that content; do not translate or strip it.
- Upstream schema labels must be converted to English UI text without modifying parameter keys, enum wire values, or collected records.
- New development documentation must be English. The existing Chinese `RESEARCH.md` is historical research and must never be included in an application artifact.

## Packages

- Deliver a production package named `thordata-zapier` and a private test package named `thordata-zapier-testenv` under this directory.
- Use one shared implementation with explicit, fixed environment configuration.
- Keep Zapier app IDs, credentials, schema snapshots, build output, and smoke-test evidence separate for each environment.
- Never silently fall back from test services to production services or the reverse.
- Follow `DEVELOPMENT.md` for the implementation contract and acceptance criteria.

## Current milestone

The user has authorized implementation according to DEVELOPMENT.md. Complete implementation and local verification on main. Registration, deployment, publication, and external messages are separate actions; report their status independently.
