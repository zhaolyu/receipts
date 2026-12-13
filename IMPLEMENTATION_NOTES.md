# Implementation notes

Gaps that no code comment or test carries. Each resolved `IMPL CHOICE` is explained where it is
made: `src/heuristics.ts` for the constants, `scripts/fixtures.ts` for the grader.

## Known weaknesses

| Weakness | Consequence | Where it should go |
| --- | --- | --- |
| `probation` keys on file mtime | A fresh `git clone` resets every mtime, so probation silently stops firing on CI and on any new machine. **The most fragile rule in the build.** | Git-history-derived age; explicitly out of scope in v0 §7 |
| No `.gitignore` awareness | Auditing Forge walked 11,791 candidates — into gitignored child repos and agent worktrees — and hit the 500-file cap. Reported honestly, but the ratio is meaningless at that scale | v1: skip gitignored paths by default |
| Rule detection misses table-stated and prose-stated rules | `SUSPECT_PARSE` fires and the count is honest, but a repo that writes rules in tables gets a near-empty audit | v1: a table-row heuristic, gated on precision |
| Duplicate pairing is O(n²) over rules | 808 rules → ~326k comparisons, still under 500 ms. It will not stay linear-ish forever | Only if a real repo makes it slow |
| `inboundRefs` is a text search | A skill named `next` or `graph` matches common English and looks referenced when it is not | Tighten to link-and-path syntax if `retire` starts under-firing |
| Token estimate is `bytes / 4` | Wrong for CJK and for heavy code blocks. It feeds only the budget ratio | — |
