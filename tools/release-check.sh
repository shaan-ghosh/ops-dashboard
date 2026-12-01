#!/usr/bin/env bash
# Deterministic release check. Reports only: runs both suites, compares counts with
# the baselines in .claude/skills/release-check/SKILL.md, prints the report block.
# Exits 1 on NOT READY. Never edits tracked files.
set -uo pipefail
cd "$(dirname "$0")/.."

SKILL=.claude/skills/release-check/SKILL.md
JAVA_BASE=$(grep -oE '\*\*Java [0-9]+\*\*' "$SKILL" | grep -oE '[0-9]+' | head -1)
JEST_BASE=$(grep -oE '\*\*Jest [0-9]+\*\*' "$SKILL" | grep -oE '[0-9]+' | head -1)
if [ -z "$JAVA_BASE" ] || [ -z "$JEST_BASE" ]; then
  echo "Could not read baselines from $SKILL" >&2
  exit 2
fi

mvn_out=$(./mvnw -B test 2>&1)
npm_out=$(npm test 2>&1)

# Final summary line only (the one without "-- in <class>").
jline=$(echo "$mvn_out" | grep -E '^\[(INFO|WARNING|ERROR)\] Tests run:' | grep -v ' -- in ' | tail -1)
j_run=$(echo "$jline" | sed -nE 's/.*Tests run: ([0-9]+).*/\1/p')
j_fail=$(echo "$jline" | sed -nE 's/.*Failures: ([0-9]+).*/\1/p')
j_err=$(echo "$jline" | sed -nE 's/.*Errors: ([0-9]+).*/\1/p')

tline=$(echo "$npm_out" | grep -E '^Tests:' | tail -1)
t_pass=$(echo "$tline" | grep -oE '[0-9]+ passed' | grep -oE '[0-9]+')
t_total=$(echo "$tline" | grep -oE '[0-9]+ total' | grep -oE '[0-9]+')
: "${j_run:=0}" "${j_fail:=0}" "${j_err:=0}" "${t_pass:=0}" "${t_total:=0}"

notes=()
java_ok=PASS
[ -z "$jline" ] && { java_ok=FAIL; notes+=("Java: no summary line found; build may have failed to compile or run"); }
[ "$j_fail" -ne 0 ] || [ "$j_err" -ne 0 ] && { java_ok=FAIL; notes+=("Java: $j_fail failures, $j_err errors"); }
[ "$j_run" -lt "$JAVA_BASE" ] && { java_ok=FAIL; notes+=("Java: $j_run run is below baseline $JAVA_BASE (tests deleted or skipped?)"); }
[ "$j_run" -gt "$JAVA_BASE" ] && notes+=("Java: $j_run run is above baseline $JAVA_BASE; raise it in $SKILL")

jest_ok=PASS
[ -z "$tline" ] && { jest_ok=FAIL; notes+=("Jest: no summary line found"); }
[ "$t_pass" -ne "$t_total" ] && { jest_ok=FAIL; notes+=("Jest: $t_pass of $t_total passed"); }
[ "$t_pass" -lt "$JEST_BASE" ] && { jest_ok=FAIL; notes+=("Jest: $t_pass passed is below baseline $JEST_BASE"); }
[ "$t_pass" -gt "$JEST_BASE" ] && notes+=("Jest: $t_pass passed is above baseline $JEST_BASE; raise it in $SKILL")

verdict=READY
{ [ "$java_ok" = FAIL ] || [ "$jest_ok" = FAIL ]; } && verdict="NOT READY"
[ ${#notes[@]} -eq 0 ] && notes=("none")

report=$(
  echo "Release check"
  echo "  Java:  $j_run run, $j_fail failures, $j_err errors   (baseline $JAVA_BASE)  $java_ok"
  echo "  Jest:  $t_pass passed, $t_total total               (baseline $JEST_BASE)  $jest_ok"
  echo "  Verdict: $verdict"
  for n in "${notes[@]}"; do echo "  Notes: $n"; done
)
echo "$report"
[ -n "${GITHUB_STEP_SUMMARY:-}" ] && { echo '```'; echo "$report"; echo '```'; } >> "$GITHUB_STEP_SUMMARY"

[ "$verdict" = READY ]
