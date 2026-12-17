# PUMP directional RTP model

One shared market starts at a neutral pivot. Each ticket locks one side, stake and optional auto target before the run. A ticket can cash while its side is active and can wait through opposing excursions. A first touch on Pump can pay even when the round ends on Dump. Returning to the pivot closes the current quote immediately. The next move can open on either side. The final burn multiplier is descriptive and has a different distribution from a side's maximum payable quote.

## Transition law

Prices use integer hundredths. At the opening gate the market survives with probability 0.97. A failed gate offers neither side a payable quote. Write two continuation values for a live market. At the pivot both equal 1. On a Pump excursion at multiplier x their values are (x, 1/x), on Dump they are (1/x, x), and on burn both become zero. Only the active side may collect.

At the pivot set b = 1.01. Launch to b with probability 2b/(1+b²), choose the sign with a fair coin, and otherwise burn. Either side's conditional expected continuation value is exactly 1. Within an excursion, let y = x + 0.01. The next state is y, the pivot or burn. The respective probabilities are

    advance = (x - 1/x) / (y - 1/y)
    reset   = (1 - advance) * (x + y) / (1 + x*y)
    burn    = 1 - advance - reset

Substitution gives advance*y + reset = x and advance/y + reset = 1/x. The engine samples a whole run of advances in one draw because their probabilities telescope. The probability of advancing from b through m is (b - 1/b)/(m - 1/m). Draw U uniformly, set z = (b - 1/b)/U and take the integer hundredths at or below (z + sqrt(z²+4))/2, clipped to the cap. Quote times depend solely on the currently reached price and the start of the excursion. A short or long future excursion has the same observable clock up to the current quote.

At 10,000× the final cent is payable before another event. The next event resets with probability 1/10,000 and otherwise burns. The inactive side keeps its expected continuation value. The active side's value can only fall if the player declines that maximum offer.

## First-hit and manual returns

Fix a side and a target m above 1 on the cent grid. Until that side hits m or the market burns, its continuation value is a bounded martingale after the opening gate, including any visits to the opposite cap. There is positive burn probability per excursion and finitely many quotes per excursion, so a terminal event occurs almost surely. Stopping at first hit or burn leaves exactly m or zero. Thus P(first hit on the selected side) = 0.97/m. This proof includes every pivot recrossing. The two sides are symmetric and their hits are dependent.

Without advance information, any manual strategy based on public quotes has expected gross return at most 0.97 times its stake. At a voluntary cash-out it receives the active continuation value. Waiting past the cap or missing a quote can reduce its return. A strategy that never cashes has zero return. The 97% equality applies to an uncapped, precommitted first-touch order.

For stake s and target m, expected gross RTP is (0.97/m) × min(m, 50,000/s). Sub-cent gross returns use independent unbiased rounding. A 10-cent bet at 1.15× pays 11 or 12 cents, each with probability one half. The maximum gross payout includes the stake. The implementation uses finite uniform words and floating-point transition arithmetic. The mathematical identities describe the ideal model, subject to this numerical discretization.

## Paid Insider Leak

The call means that the named side touches the threshold at any time. Keeping the old literal hit rates would create an inverted signal. At 1.5× the two unconditional hit probabilities sum to 2 × 0.97/1.5. If the named side hits with probability 0.40, the other side must hit with probability 0.89333. A $100 opposite-side bet would then have expected net +$29 after the $5 fee. The corresponding 2× opposite-side strategy would net +$24 after the $10 fee.

The revised tiers retain the prices and thresholds. When exactly one side hits, the signal selects that side with probability 0.5 + d. When both or neither hit, it picks a side uniformly. By symmetry the probability of hitting either target first is 0.97 × 2m/(1+m²), obtained by stopping the sum of the two continuation values. After the first hit the probability of subsequently hitting the opposite target is 1/m². Thus the call succeeds with probability 0.97/m + d × 0.97 × 2m/(1+m²) × (1 - 1/m²).

| Tier | Price | Threshold | d | Call hit rate | Expected net at $25, betting the named threshold including fee |
| --- | ---: | ---: | ---: | ---: | ---: |
| Whisper | $5 | 1.50× | 0.005 | 64.9154% | −$5.66 |
| Desk Tip | $10 | 2.00× | 0.010 | 49.0820% | −$10.46 |

Each tier publishes one common signal to its buyers in a shared round. Additional buyers cannot draw repeated independent hints. Given any entire path, the probability of one specified signal is bounded by (1+2d)/2. For both tiers, independent conditional on the path, a signal pair has likelihood at most (1+2d1)(1+2d2)/4. Its unconditional probability is at least (1−4d1d2)/4 by sign symmetry. Consequently even conditioning on both shared signal directions bounds gross expected return by 0.97 × 1.01 × 1.02 / 0.9998 < 1, before fees, for a choice of side and public-history stopping strategy. Scenario text is sampled independently given the indicated side.

## Replay and verification

Run `npm test` and `node scripts/audit-rtp.mjs 10000000 20261218`. The audit runs both sides on the same generated paths, locks each target, and resolves the order after the burn to include all prior eligible touches. The $25 stake has exact-cent payouts at the audited targets. Each reported RTP is the gross paid divided by the stake sum. The audit draws a reproducible AES-CTR stream; the Node table uses fresh system-generated keys. Separate tests force both cap events and compare full clock-based settlement against independent leg scans on 30,000 seeds.

For a single series with N independent rounds, hit-count standard error is sqrt(Np(1−p)), p = 0.97/m. At 10,000× expect about 970 hits per side in ten million rounds, with standard deviation about 31. Comparisons between sides are paired. These are internal design and verification results for the play-money build.
