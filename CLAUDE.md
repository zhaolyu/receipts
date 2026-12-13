# Receipts — repo instructions

Read-only auditor for AI instruction piles. `SPEC.md` is the contract; `npm run verify` must pass.

- **Where the spec is ambiguous**, refuse to run (exit 2) rather than run wrong, and admit
  blindness (`SUSPECT_PARSE`, `SKIPPED`) rather than report a false clean.
- **Do not read `fixtures/*/EXPECTED.md`.** The fixture repos are inputs; the EXPECTED files are
  the holdout `npm run fixtures` grades against.
- **Never write inside an audited repo**, fixtures included, by hand or in code.
- **A new heuristic goes in `src/heuristics.ts` and in the report footer.** One nobody can see
  cannot be audited.
