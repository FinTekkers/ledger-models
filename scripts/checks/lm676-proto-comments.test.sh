#!/usr/bin/env bash
# LM-678: the comment and ADR wording checks are gone; only the CUSIP scan
# is kept, in lm676-no-cusip.test.sh. This name stays only because the farm runs
# main's copy of test.sh, which still calls it, until LM-678 merges. Delete
# it in the first change after that.
exec "$(dirname "$0")/lm676-no-cusip.test.sh" "$@"
