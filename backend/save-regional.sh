#!/usr/bin/env bash
# Keep collection separate from the Pages queue. Only the regional JSON may
# travel from the collector's checkout to the fresh main worktree.
set -euo pipefail
region=${1:?}
case "$region" in europe|japan) ;; *) exit 2 ;; esac
file="public-data/$region-alerts.json"
root=$(git rev-parse --show-toplevel)
batch=$(mktemp -d "${RUNNER_TEMP:?}/regional.XXXXXXXX")
for attempt in 1 2 3 4; do
  git fetch --no-tags origin refs/heads/main
  target="$batch/$attempt"
  git worktree add --quiet --detach "$target" FETCH_HEAD
  node "$root/backend/apply-regional.mjs" "$region" "$root/$file" "$target/$file"
  if git -C "$target" diff --quiet -- "$file"; then
    echo "Retained current $region snapshot"
    exit 0
  fi
  git -C "$target" add -- "$file"
  git -C "$target" -c user.name='github-actions[bot]' \
    -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
    commit -qm "Publish $region snapshot [skip ci]"
  if git -C "$target" push origin HEAD:main; then
    echo 'saved=true' >> "${GITHUB_OUTPUT:?}"
    exit 0
  fi
  # A concurrent update won. Revalidate against the new head before retrying.
  sleep "$attempt"
done
echo '::error::Unable to save regional snapshot'
exit 1
