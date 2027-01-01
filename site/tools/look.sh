#!/bin/bash
# looks at the mockup on a scratch branch that is never merged
set -e
W=/home/user/try; mkdir -p $W; cd $W
[ -d .git ] || { git init -q -b claude/winners-look; git remote add origin https://github.com/tekleabkidus-commits/kemerui; }
find . -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +; mkdir -p .github/workflows; cp -r /mnt/project-files/winners-widget site; cp /home/user/cam/shots.mjs .
cat > .github/workflows/shots.yml <<Y
name: Shots
on: push
permissions:
  contents: read
jobs:
  shots:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '24'
      - run: npm i --no-save --ignore-scripts playwright@1.66.1 && npx playwright install ${1:-chromium}
      - run: node shots.mjs
Y
git add -A; git commit -qm "Look at the winners mockup

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"; git push -qf origin claude/winners-look; git rev-parse HEAD
