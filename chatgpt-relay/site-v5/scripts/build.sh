#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
dist_root="$project_root/dist"

rm -rf "$dist_root"
mkdir -p "$dist_root/server" "$dist_root/.openai"
{
 echo 'const {validateRich,validateProposal,richTools,richRead,readTools}=(()=>{'
 sed -E 's/^export (function|const) /\1 /' "$project_root/worker/rich.js"
 echo 'return {validateRich,validateProposal,richTools,richRead,readTools};})();'
 sed '1{/^import .*rich.js/d;}' "$project_root/worker/index.js"
} > "$dist_root/server/index.js"
cp "$project_root/.openai/hosting.json" "$dist_root/.openai/hosting.json"

cp -R "$project_root/drizzle" "$dist_root/drizzle"

echo "Built $dist_root"
