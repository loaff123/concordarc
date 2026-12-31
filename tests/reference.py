"""Independent angular oracle for the batch API. Uses only the standard library."""
import json
import math
import random
import subprocess
import sys
from collections import Counter

A, B = 0.00098485, 0.000155125
LIMIT, SEED, EPS = 4600.0, 476821, 1e-5
MODES = ("possible", "guaranteed", "fixed")


def xy(t):
    return math.expm1(A * t), math.expm1(B * t)


def radius(p):
    return math.sqrt(-2 * math.log1p(-p["level"] / 100))


def angle(z):
    return math.acos(max(-1., min(1., z)))


def window(p):
    """Every feasible ellipse projects onto these same two coordinate ranges."""
    k = radius(p)
    lo, hi = 0., LIMIT
    for v, s, rate in ((p["x"], p["sx"], A), (p["y"], p["sy"], B)):
        lo = max(lo, math.log1p(max(0., v - k * s)) / rate)
        hi = min(hi, math.log1p(v + k * s) / rate)
    return lo, hi


def oracle(p, mode):
    # Let cos(a), cos(b) be standardized residuals divided by the radius.
    # The Gram determinant gives cos(a+b) <= rho <= cos(a-b). Thus all
    # three modes reduce to a band on the sum and a bound on the difference.
    left, right = window(p)
    if left > right:
        return []
    r, s = p["low"], p["high"]
    if mode == "guaranteed":
        r, s = s, r
    elif mode == "fixed":
        r = s = p["rho"]
    cap, floor = angle(r), angle(s)
    k = radius(p)
    wx, wy = k * p["sx"], k * p["sy"]

    def point(t):
        x, y = xy(t)
        u, v = (x - p["x"]) / wx, (y - p["y"]) / wy
        a, b = angle(u), angle(v)
        return a + b, a - b, x, y, u, v

    def cross(l, h, axis, target, increasing):
        for _ in range(70):
            m = (l + h) / 2
            if m == l or m == h:
                break
            if (point(m)[axis] < target) == increasing:
                l = m
            else:
                h = m
        return (l + h) / 2

    ceiling = 2 * math.pi - floor
    if point(left)[0] < floor or point(right)[0] > ceiling:
        return []
    if point(left)[0] > ceiling:
        left = cross(left, right, 0, ceiling, False)
    if point(right)[0] < floor:
        right = cross(left, right, 0, floor, False)

    def slopes(rate, width, x0, x1, u0, u1):
        # Bounds on |d angle / dt|, including the singular projection edges.
        far = max(abs(u0), abs(u1))
        near = max(0., u0, -u1)
        lower = rate * (1 + x0) / width
        if near < 1:
            lower /= math.sqrt(1 - near * near)
        upper = (rate * (1 + x1) / width / math.sqrt(1 - far * far)
                 if far < 1 else math.inf)
        return lower, upper

    parts = []

    def add(l, h):
        if parts and l - parts[-1][1] <= 1e-9:
            parts[-1][1] = h
        else:
            parts.append([l, h])

    def visit(l, h, pl, ph):
        # Each angle decreases, so crossed endpoint values enclose a-b.
        delta = (pl[0] - ph[0]) / 2
        center = (pl[1] + ph[1]) / 2
        if abs(center) - delta > cap:
            return
        if abs(center) + delta <= cap:
            add(l, h)
            return
        ax, bx = slopes(A, wx, pl[2], ph[2], pl[4], ph[4])
        ay, by = slopes(B, wy, pl[3], ph[3], pl[5], ph[5])
        if ax > by or ay > bx:
            up = ay > bx
            f, g = (pl[1], ph[1]) if up else (-pl[1], -ph[1])
            if g < -cap or f > cap:
                return
            start = l if f >= -cap else cross(l, h, 1, -cap if up else cap, up)
            end = h if g <= cap else cross(l, h, 1, cap if up else -cap, up)
            add(start, end)
            return
        m = (l + h) / 2
        pm = point(m)
        if h - l < 1e-10:
            if abs(pm[1]) <= cap:
                add(l, h)
            return
        visit(l, m, pl, pm)
        visit(m, h, pm, ph)

    visit(left, right, point(left), point(right))
    return parts


def cases():
    rng = random.Random(SEED)
    draw = rng.uniform

    def make(x, sx, y, sy, low, high, level=95):
        return dict(x=x, sx=sx, y=y, sy=sy, low=low, high=high,
                    rho=draw(low, high), level=level)

    for i in range(192):
        t = draw(0., LIMIT)
        if i % 9 == 0:
            t = rng.choice([0., LIMIT])
        x, y = xy(t)
        narrow = i % 4 == 1
        sx = 10 ** draw(-7, -5 if narrow else 1)
        sy = 10 ** draw(-8, -6 if narrow else 0)
        if i % 8 == 3:
            sx, sy = draw(.1, 9.), draw(.01, .7)
        jitter = 4 if i % 5 == 0 else 1.15
        x = min(100., abs(x + sx * draw(-jitter, jitter)))
        y = min(2., abs(y + sy * draw(-jitter, jitter)))
        low, high = sorted(draw(-.999, .999) for _ in range(2))
        if i % 7 == 0:
            low, high = -.999, .999
        if i % 11 == 0:
            high = low = rng.choice([-.999, 0., .999])
        yield "random", make(x, sx, y, sy, low, high, (90, 95, 99)[i % 3])

    # Put two points of the curve on the major axis of a thin ellipse.
    for _ in range(32):
        x, y = xy(draw(100., 800.))
        z, w = xy(draw(2750., 3460.))
        scale = draw(3.4, 4.35)
        yield "split", make((x + z) / 2, (z - x) / scale,
                            (y + w) / 2, (w - y) / scale, draw(.975, .994), .999)

    # Move the center just short of or just beyond a normal offset of one
    # confidence radius. At rho=0 the standardized contour is a circle.
    for _ in range(24):
        x, y = xy(draw(500., 4100.))
        sx, sy = .009 * (1 + x), .002 * (1 + y)
        dx, dy = A * (1 + x) / sx, B * (1 + y) / sy
        for sign in (-1, 1):
            k = math.sqrt(-2 * math.log(.05)) * (1 + sign * 10 ** draw(-9, -5))
            d = k / math.hypot(dx, dy)
            yield ("near_in" if sign < 0 else "near_out"), make(
                x + d * dy * sx, sx, y - d * dx * sy, sy, 0., 0.)


def prepare(p):
    expected = {m: oracle(p, m) for m in MODES}
    times = {0., LIMIT, 1200.5, 3050.25}
    lo, hi = window(p)
    if lo < hi:
        times.update(lo + (hi - lo) * f for f in (.09, .37, .63, .91))
    for parts in expected.values():
        for i, (l, h) in enumerate(parts):
            times.add(.43 * l + .57 * h)
            if i:
                times.add((parts[i-1][1] + l) / 2)
    return expected, sorted(times)


def check(ok, message):
    if not ok:
        raise ValueError(message)


def check_case(p, expected, times, out):
    result = out["result"]
    check(result["input"] == p, "input echo")
    check(len(result["ages"]) == 2, "ratio age count")
    for age, ratio, rate in zip(result["ages"], (p["x"], p["y"]), (A, B)):
        check(abs(math.expm1(rate * age) - ratio) <= 1e-12, "ratio age inversion")
    worst = 0.
    for mode in MODES:
        seen = result[mode]
        want = expected[mode]
        check(len(want) == len(seen), f"{mode} expected {want}, got {seen}")
        for (a, b), (l, h) in zip(want, seen):
            check(0 <= l <= h <= LIMIT, f"{mode} invalid bounds")
            error = max(abs(a - l), abs(b - h))
            check(error <= EPS, f"{mode} error {error} Ma, expected {want}, got {seen}")
            worst = max(worst, error)
    k = radius(p)
    check(abs(result["threshold"] - k*k) < 1e-12, "threshold")
    check(len(out["probes"]) == len(times), "probe count")
    for t, probe in zip(times, out["probes"]):
        x, y = xy(t)
        u, v = (x - p["x"]) / p["sx"], (y - p["y"]) / p["sy"]
        lo, hi = p["low"], p["high"]

        def q(r):
            return .5 * ((u + v)**2 / (1 + r) + (u - v)**2 / (1 - r))

        def close(a, b):
            return math.isclose(a, b, rel_tol=3e-6, abs_tol=3e-6)

        # Convex one-dimensional minimization, without a formula for argmin.
        l, h = lo, hi
        for _ in range(90):
            a, b = (2*l + h) / 3, (l + 2*h) / 3
            if q(a) < q(b):
                h = b
            else:
                l = a
        qmin, qmax = q((l + h) / 2), max(q(lo), q(hi))
        for name, want in (("minQ", qmin), ("maxQ", qmax), ("q", q(p["rho"]))):
            check(close(probe[name], want), f"{name} at {t}: {probe[name]} vs {want}")
        best = probe["bestRho"]
        check(lo <= best <= hi and close(q(best), qmin), f"optimizer at {t}")
        allowed = None
        if max(abs(u), abs(v)) <= k:
            a, b = angle(u/k), angle(v/k)
            l, h = max(lo, math.cos(a+b)), min(hi, math.cos(a-b))
            if l <= h:
                allowed = [l, h]
        actual = probe["allowed"]
        check((allowed is None) == (actual is None), f"feasible rho at {t}")
        if allowed:
            check(len(actual) == 2 and all(close(a, b) for a, b in zip(allowed, actual)),
                  f"allowed at {t}: {actual} vs {allowed}")
        for mode, value in zip(MODES, (qmin, qmax, q(p["rho"]))):
            inside = any(l <= t <= h for l, h in result[mode])
            check(inside == (value <= k*k), f"{mode} membership at {t}")
    return worst


def main():
    jobs = [(kind, p, *prepare(p)) for kind, p in cases()]
    payload = [dict(input=p, times=times) for _, p, _, times in jobs]
    proc = subprocess.run(["node", "cli.mjs", "--batch"], input=json.dumps(payload),
                          text=True, capture_output=True, timeout=60)
    check(proc.returncode == 0, f"CLI exit {proc.returncode}")
    outputs = json.loads(proc.stdout)
    check(len(outputs) == len(jobs), "batch length")
    counts = Counter()
    worst = 0.
    for i, ((kind, p, expected, times), out) in enumerate(zip(jobs, outputs)):
        try:
            worst = max(worst, check_case(p, expected, times, out))
        except (ValueError, TypeError, KeyError) as error:
            raise ValueError(f"case {i} {kind}: {error}") from error
        counts[kind] += 1
        counts["probes"] += len(times)
        parts = expected["possible"]
        counts["disjoint"] += len(parts) > 1
        counts["empty"] += not parts
        counts["narrow"] += any(0 < h-l < .001 for l, h in parts)
        counts["clipped"] += any(l == 0 or h == LIMIT for l, h in parts)
        counts["endpoints"] += 2 * sum(map(len, expected.values()))
        if kind.startswith("near"):
            check(bool(parts) == (kind == "near_in"), "normal-offset construction")
    check(len(jobs) >= 200, "sample count")
    check(min(counts[k] for k in ("disjoint", "empty", "narrow", "clipped")) > 0, "coverage")

    # Ensure the comparison rejects a lost component, a shifted boundary,
    # and a corrupted pointwise statistic.
    i = next(i for i, job in enumerate(jobs) if len(job[2]["possible"]) == 2)
    for fault in ("missing", "shifted", "probe"):
        bad = json.loads(json.dumps(outputs[i]))
        if fault == "missing":
            bad["result"]["possible"].pop()
        elif fault == "shifted":
            bad["result"]["possible"][0][1] += 2 * EPS
        else:
            bad["probes"][0]["minQ"] = -1.
        try:
            check_case(*jobs[i][1:], bad)
        except ValueError:
            counts["negative_controls"] += 1
        else:
            raise ValueError(f"failed to detect {fault}")
    print(json.dumps(dict(ok=True, seed=SEED, cases=len(jobs),
                          max_endpoint_error_Ma=worst, **counts)))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, TypeError) as error:
        print(json.dumps({"ok": False, "error": str(error)}))
        sys.exit(1)
