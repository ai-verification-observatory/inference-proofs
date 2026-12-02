# The cards' test data

The data the hand-written app was checked against: the cards' data as `preview/build.py` wrote it on the SASH development sessions of 2026-11-26 (not results; the preview was retired when that release became v1.0). It is fixed so the unit tests (`npm run cards:unit`) and the parity suite (`app/e2e/`) draw the old app and the new one from the same figures and states, including checks not decided and a prover with no position, which v1.0's own data (`app/data/`) no longer holds. Nothing reads it to publish.
