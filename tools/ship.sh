#!/bin/bash
# Publish the game (from its folder): bash tools/ship.sh "what changed"
bash tools/build.sh || exit 1
git status --short 2>/dev/null | head -20
git commit -q -m "$1

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>" 2>&1 | grep -v "CRLF\|commit-graph"
git push -q origin HEAD:main 2>&1 | tail -3; git branch -f main HEAD 2>/dev/null
H=$(git rev-parse HEAD); echo $H
for i in $(seq 1 30); do R=$(gh run list -R zen2ns/moonstone-game -L 1 --json status,conclusion,headSha); case "$R" in *$H*completed*|*completed*$H*) break;; esac; sleep 3; done; echo "$R"
# every changed file on the website is the one just published
export H; git diff --name-only --diff-filter=d HEAD~1 HEAD 2>/dev/null | xargs -P 8 -I{} sh -c '[ "$(curl -s "https://zen2ns.github.io/moonstone-game/{}?$H" | git hash-object --stdin --no-filters)" = "$(git rev-parse "HEAD:{}")" ] && echo "{} live" || echo "{} NOT LIVE"' > /tmp/ship.txt
echo "$(grep -c ' live$' /tmp/ship.txt) files live"; grep "NOT LIVE" /tmp/ship.txt
