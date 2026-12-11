#!/usr/bin/env bash
# Lists the API lines changed since a commit that no test reached, as Markdown
# for CI's job summary. It's there to read, so it never fails for what it finds.
#
#   docker compose run --rm api-tests sh -c 'rm -rf TestResults && dotnet test --collect "XPlat Code Coverage" \
#     --settings coverage.runsettings --results-directory TestResults'
#   scripts/untested-lines.sh origin/main
set -euo pipefail

base="${1:?usage: scripts/untested-lines.sh <commit>}"
cd "$(dirname "$0")/.."

diff="$(git diff --unified=0 "$base" -- 'api/src/*.cs')"
reports="$(find api/TestResults -name coverage.info 2>/dev/null || true)"
if [ -z "$reports" ]; then
  echo "No coverage reports in api/TestResults: did the tests run with --collect?" >&2
  exit 1
fi

# The reports name files as the container sees them: ./api is mounted at /src.
# Two test projects reach the same code, so a line counts as reached if either did.
# shellcheck disable=SC2086 # one argument per report: their paths have no spaces
untested="$(
  awk '
    FNR == NR {
      if ($1 == "+++") { file = substr($2, 3) }
      else if ($1 == "@@") {
        split(substr($3, 2), added, ",")
        count = (added[2] == "") ? 1 : added[2]
        for (i = 0; i < count; i++) changed[file ":" (added[1] + i)] = 1
      }
      next
    }
    /^SF:/ { file = substr($0, 4); sub(/^\/src\//, "api/", file) }
    /^DA:/ {
      split(substr($0, 4), line, ",")
      key = file ":" line[1]
      if (key in changed) hits[key] += line[2]
    }
    END { for (key in hits) if (hits[key] == 0) print key }
  ' <(echo "$diff") $reports | sort -t: -k1,1 -k2,2n
)"

if [ -z "$diff" ]; then
  echo "No line of the API changed."
elif [ -z "$untested" ]; then
  echo "Tests reach every changed line of the API, not counting the files \`api/coverage.runsettings\` leaves out."
else
  echo "Changed lines of the API that no test reached:"
  echo
  sed 's/.*/- `&`/' <<<"$untested"
fi
