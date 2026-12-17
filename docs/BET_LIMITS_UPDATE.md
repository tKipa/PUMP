# PUMP demo — betting limits update

- USD stakes: $0.10 minimum, $100.00 maximum, two decimal places.
- Both sides use the same stake validation. +/- stake buttons adjust by $0.10; existing quick-add buttons remain.
- Maximum round multiplier and auto-cash-out input ceiling: 10,000x.
- The independent existing $50,000 gross payout cap per bet (stake included) is unchanged.
- The original market curve is retained for the first 45 seconds; rare longer rounds can grow farther to reach the higher multiplier ceiling. Existing crash-before-cashout behavior is unchanged; the ceiling is not a guaranteed payout.
- Currency settlement is rounded to cents. Demo bot amounts respect the new maximum.
- The original configured 3% round generator house-edge constant is unchanged, but the effective RTP has not been verified. This is a client-side play-money demo only.

Verification: `node tests/limits.test.mjs` checks stake boundaries, cents, payout bounds, reproducibility and cap outcomes on both sides. Modified JS/JSX syntax was parsed successfully. No full browser or Vite build was run because installed project dependencies are unavailable in this environment.
