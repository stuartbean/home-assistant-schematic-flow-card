#!/usr/bin/env bash
set -euo pipefail

version=${1:-}
source_ref=${2:-pr/jinja-templates}
repo=stuartbean/home-assistant-schematic-flow-card

if [[ $# -gt 2 || ! $version =~ ^[0-9]+\.[0-9]+\.[0-9]+(-beta\.[0-9]+)?$ ]]; then
  printf 'Usage: bash scripts/release.sh VERSION [SOURCE_REF]\n' >&2
  exit 1
fi

branch="release/$version"
tag="v$version"
branch_ref="refs/heads/$branch"
tag_ref="refs/tags/$tag"
script_path="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"

cd "$(git rev-parse --show-toplevel)"
if [[ $(git remote get-url --push origin) != "https://github.com/$repo.git" ]]; then
  printf 'origin must point to the release fork %s.\n' "$repo" >&2
  exit 1
fi

source_commit=$(git rev-parse --verify "${source_ref}^{commit}")
if git show-ref --verify --quiet "$branch_ref" || git show-ref --verify --quiet "$tag_ref"; then
  printf 'Release branch or tag already exists locally for %s.\n' "$version" >&2
  exit 1
fi
remote_refs=$(git ls-remote --refs origin "$branch_ref" "$tag_ref")
if [[ -n $remote_refs ]]; then
  printf 'Release branch or tag already exists on GitHub for %s.\n' "$version" >&2
  exit 1
fi

checkout_dir=$(mktemp -d)
trap 'git worktree remove --force "$checkout_dir"' EXIT
git worktree add --detach "$checkout_dir" "$source_commit"

(
  cd "$checkout_dir"
  npm version "$version" --no-git-tag-version --ignore-scripts
  if [[ $version == *-beta.* ]] && ! grep -q '^[[:space:]]*prerelease:' .github/workflows/release.yml; then
    git apply <<'PATCH'
diff --git a/.github/workflows/release.yml b/.github/workflows/release.yml
--- a/.github/workflows/release.yml
+++ b/.github/workflows/release.yml
@@ -39,6 +39,7 @@ jobs:
       - name: Create GitHub Release
         uses: softprops/action-gh-release@v2
         with:
           files: dist/schematic-flow-card.js
+          prerelease: ${{ contains(github.ref_name, '-beta.') }}
           generate_release_notes: true
           fail_on_unmatched_files: true
PATCH
  fi
  mkdir -p scripts
  install -m 755 "$script_path" scripts/release.sh
  git add -- package.json package-lock.json .github/workflows/release.yml scripts/release.sh
  git commit -m "Release $tag"
  git branch "$branch"
  git tag -a "$tag" -m "Release $tag"
)

git push --atomic origin "$branch_ref" "$tag_ref"

commit=$(git rev-parse "${tag}^{commit}")
run_id=
for ((attempt = 0; attempt < 30; attempt++)); do
  run_id=$(gh run list --repo "$repo" --workflow release.yml --commit "$commit" \
    --event push --limit 1 --json databaseId --jq '.[0].databaseId // empty')
  if [[ -n $run_id ]]; then
    break
  fi
  sleep 4
done
if [[ -z $run_id ]]; then
  printf 'GitHub has not started the release workflow for %s.\n' "$tag" >&2
  exit 1
fi

gh run watch "$run_id" --repo "$repo" --exit-status
gh release view "$tag" --repo "$repo" --json url,isPrerelease,assets \
  --jq 'if any(.assets[]; .name == "schematic-flow-card.js") then {url, isPrerelease} else error("Release bundle is missing") end'
