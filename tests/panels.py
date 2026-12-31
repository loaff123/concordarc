"""Cross-check every timed panel with the independent angular oracle."""
import json
from reference import oracle, check, EPS

with open("dist/panels.json", encoding="utf8") as handle:
    rows = json.load(handle)
check(len(rows) == 1000, "missing panels")
errors = []
for j, row in enumerate(rows):
    for mode, arcs in zip(("possible", "fixed", "guaranteed"), row["arcs"], strict=True):
        expected = oracle(row["input"], mode)
        check(len(expected) == len(arcs), f"{j} {mode} {expected} {arcs}")
        for pair, ref in zip(arcs, expected):
            errors.extend(abs(a-b) for a, b in zip(pair, ref, strict=True))
check(max(errors) < EPS, "endpoint mismatch")
print(json.dumps(dict(panels=len(rows), endpoints=len(errors), max_error=max(errors))))
