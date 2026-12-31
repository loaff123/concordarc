# Intersecting an uncertain family of concordia ellipses

## Scope and evidence

The [IsoplotR methods paper](https://www.homepages.ucl.ac.uk/~ucfbpve/papers/VermeeschGSF2018/) describes Wetherill diagrams and the geological reasons for discordance. The narrower question here is what an analyst can say about **each candidate age** if the error correlation is only bounded. We do not infer a population age, a discordia line or the missing covariance. Request the laboratory covariance before drawing geological conclusions. Other ratios and information about their propagation may constrain it more tightly.

The observations are four numerical facts per spot from CNP13F 30.1, 12.1 and 34.1, in H. Masquelin, T. Aïfa, F. Scaglia and M. A. S. Basei, [Petrography descriptions and U-Pb zircon datasets from the Archean Pavas Block, Precambrian of Uruguay](https://doi.org/10.1016/j.dib.2021.107179), Data in Brief 37 (2021), [Table I](https://pmc.ncbi.nlm.nih.gov/articles/PMC8203724/). The table lists absolute 1σ errors and no explicit correlation column. Our choices of ρ are hypothetical. Comparison uses six individual printed ratio ages, not the authors' combined dates. No article text, tables, figures or third-party implementation are distributed.

[Core results](evidence/core.json) compare each inverted age with the corresponding printed age. At spot 34.1, ratio 0.649 gives 3224.297 Ma against 3226 Ma in print. All six differences are within a bound of 0.5 Ma plus the largest slope of log(1+r)/λ over r ± 0.0005 times 0.0005. Rounding can account for the differences. We cannot identify their exact source.

## Geometry

For age t in Ma, X(t) = exp(At) − 1 and Y(t) = exp(Bt) − 1. Use A = 0.00098485 and B = 0.000155125 per Ma, following the convention documented in [Utah Geological Survey OFR-635, p. 6](https://ugspub.nr.utah.gov/publications/open_file_reports/ofr-635.pdf). With standardized residuals u = (X−x)/sx and v = (Y−y)/sy, the squared Mahalanobis distance is

    Q(r) = u² + (v−ru)²/(1−r²)
         = (u+v)²/[2(1+r)] + (u−v)²/[2(1−r)].

For a specified correlation r the two-dimensional Gaussian probability contour uses k = −2 log(1−level/100). Compatibility means Q ≤ k. Confidence here describes the joint measurement ellipse with known covariance. Searching over r does not produce a calibrated confidence statement for unknown covariance. No distribution is assigned to r.

Q is convex in r, so its maximum is at an endpoint. Its minimum occurs at the ratio of the smaller to larger absolute residual, retaining the sign of their product, clipped to the correlation range. If both vanish every correlation works. At an unconstrained interior minimum Q equals max(u²,v²). At fixed t the admissible correlations solve a quadratic. Within the marginal bounds |u|, |v| ≤ √k they form the input range intersected with

    [uv − √((k−u²)(k−v²)), uv + √((k−u²)(k−v²))] / k.

At 3278 Ma in the first example this gives [0.142024, 0.806723]. Neither correlation endpoint fits. The best pointwise correlation is a witness for that age only.

## Finding all components

1. Invert both monotone marginal bounds with log1p and intersect with 0–4600 Ma. A boundary of the union over correlation can only be a marginal edge or a root of Q=k at a limiting correlation. At a change of optimizer the formulas coincide. For the intersection only limiting correlations matter. Add the selected correlation to compute the fixed set.
2. For each of these at most three correlations, Q′(t) is a linear combination of exponentials with rates B, 2B, A, A+B, 2A. To locate its zeros, divide by the slowest exponential and differentiate. This removes one term. Repeat, then use the zeros of each derivative to partition its parent into monotone pieces after positive rescaling. Bisect sign changes and retain contacts. This finite recursion avoids choosing an age step.
3. Use the stationary ages to isolate the threshold crossings. Evaluate every cut and every intervening open cell, joining adjacent accepted pieces. Keep isolated contacts as equal endpoints. The solver works in binary64. The algorithm in real arithmetic follows from monotonicity, but its implementation is not a certified interval bound. Near a repeated root, a very small perturbation can change the number of components.
4. The top derivative and Q use unexpanded residuals to reduce cancellation. An earlier global tolerance admitted a false contact around 4512 Ma at ρ=0.999 and tiny sigma. The revised check scales with the local gradient and a second-order allowance, tested with that [counterexample](evidence/core.json). Contacts inside this allowance are numerically unresolved. Gaps and widths up to 1e−11 Ma are coalesced. Do not interpret the final digits as measurement precision.

The solver in engine.mjs is shared by the CLI and browser. There are a bounded number of cuts per spot. Drawing uses sampled SVG paths independently of interval calculation. The JSON verifier checks sorted in-domain components and recomputes values, with absolute tolerances of 1e−7 on ages and correlation, 1e−12 on the threshold, and 1e−8 times max(1,Q) on distances. Results exactly on a boundary can vary across math libraries. Batch mode accepts up to 5000 spots with at most 512 probe ages each, subject to the input byte limit. Keep large batches small enough to hold their JSON output in memory.

## Independent checks and baselines

The [Python oracle](tests/reference.py) uses angles a=acos(u/√k), b=acos(v/√k). The allowable range before clipping is [cos(a+b), cos(a−b)]. Both angles decrease with age. Bound their sum by inversion, and bound the difference by subdividing with slope enclosures. For probes a separate search minimizes the rotated-axis expression for Q. The independent method also uses floating point. It is a cross-check, not a proof of exact arithmetic.

- [Seed 476821](evidence/oracle.json) covers 272 cases including 32 split unions, 64 narrow cases, 31 clipped and 37 empty, with 24 near contacts on each side. Classes overlap. All 1,550 endpoints matched within 8.75e−10 Ma against a 1e−5 Ma gate. There were 2,929 probe checks. The test caught a deleted component, a shifted endpoint and a changed distance. Core tests include analytical tangencies, invalid inputs and 18 corrupted CLI reports.
- [Timing and failure examples](evidence/bench.json) use five presets and 995 generated inputs with seed 734913, including deliberately small standard errors. [All 1,000 panels](evidence/panel-check.json) were also checked independently. The three sets per panel give 3,000 comparisons. In the examples, modes 0, 1 and 2 denote possible, fixed and guaranteed.
- Each method ran the same inputs on a single Node 24.22.3 process under Linux on an AMD EPYC 9V74. Each warmed up on 50 cases and ran 12 times in rotating order. Nearest-rank p95 is the slowest batch. Wall times depend on host load. The continuous method's p95 was 367.8 ms against 2,000 ms, with peak process RSS 125.25 MiB across methods against 300 MiB.

| Method | Median ms per 1,000 | Incorrect component counts | Max endpoint error in Ma when counts agree, relative to continuous |
|---|---:|---:|---:|
| Precomputed 1 Ma global grid | 169.07 | 1759 | 0.9999 |
| 257 samples within marginal box | 25.60 | 1 | 11.56 |
| Same local samples, then bisect detected edges | 38.07 | 1 | 4.44e−12 |
| Continuous | 90.13 | 0 vs independent oracle | 0 by definition |

The refined local grid was faster in this run. It still missed [304.8996220553, 304.8996569156] Ma for the every-correlation set because neither neighboring grid point was inside. Testing only the two limiting correlations lost more than 1e−7 Ma of the possible set in 722 of 1,000 panels. The other 278 matched within that length tolerance. These results describe the generated inputs, not a miss rate for geological studies.

## Reproduction and rights

```sh
sh tests/run.sh
npm ci --ignore-scripts --no-audit --no-fund
CHROMIUM=/usr/bin/chromium BENCH=1 BROWSER=1 sh tests/run.sh
```

Core tests use Node 24 and Python 3.12 standard libraries. The full run writes raw generated panels and results to dist/. [Chromium checks](evidence/browser.txt) exercise /concordarc/ at 1280, 390 and 320 CSS pixels, English and Chinese, keyboard navigation, input rejection, refresh, response bytes, 12 axe scans and 18 replayed downloads. They do not cover other browser engines, physical phones or a usability study.

Original code and interface use MIT. Published measurements retain their provenance. Development packages only include Playwright and playwright-core (Apache-2.0), axe-core (MPL-2.0) and optional macOS fsevents (MIT). The site serves the application and license without external fonts, tracking or data uploads.
