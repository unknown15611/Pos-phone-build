#!/usr/bin/env bash
# Copies the build log to the `ci-logs` branch, so a result can be read with a plain git fetch.
# Runs at the end of every build, including failed ones. Needs GH_TOKEN and JOB_RESULT.
set -u

REPO="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is not set}"
RUN="${GITHUB_RUN_NUMBER:-0}"
RESULT="${JOB_RESULT:-unknown}"
SRC="${RUNNER_TEMP:-/tmp}/ci.log"
WORK="$(mktemp -d)"
LOG="$WORK/log.txt"

if [ -s "$SRC" ]; then
  cp "$SRC" "$LOG"
else
  echo "No build log was written. The job stopped before the build script started (result: ${RESULT})." > "$LOG"
fi

URL="https://x-access-token:${GH_TOKEN}@github.com/${REPO}.git"
cd "$WORK" && git init -q repo && cd repo
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

if git fetch -q --depth 1 "$URL" ci-logs 2>/dev/null; then
  git checkout -q -B ci-logs FETCH_HEAD
else
  git checkout -q --orphan ci-logs
fi

mkdir -p logs
cp "$LOG" "logs/run-${RUN}-${RESULT}.log"
git add logs
git commit -q -m "CI log: run ${RUN} (${RESULT})"
git push -q "$URL" HEAD:refs/heads/ci-logs
echo "log pushed: ci-logs logs/run-${RUN}-${RESULT}.log"
