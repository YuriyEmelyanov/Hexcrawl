"""Allocate anonymous C04 slots without exposing version identities to participants."""
import csv
import random
from pathlib import Path

criteria = tuple(f"C04.{number}" for number in range(1, 6))
comparators = ("hex-before-palette", "hexer-3.8.0")
devices = ("desktop", "phone")
rng = random.Random("HX-BL-225-2026-12-15-baseline")
blind = []
key = []

for comparator_n, comparator in enumerate(comparators):
    for device_n, device in enumerate(devices):
        for criterion_n, criterion in enumerate(criteria):
            first_count = 8 if (criterion_n + device_n + comparator_n) % 2 == 0 else 7
            order = ["candidate"] * first_count + [comparator] * (15 - first_count)
            rng.shuffle(order)
            for slot_n, first in enumerate(order, 1):
                slot = f"P{comparator_n + 1}{device_n + 1}-{slot_n:02d}"
                label = f"{slot}-{criterion}"
                second = comparator if first == "candidate" else "candidate"
                blind.append((label, slot, device, criterion, "", "", ""))
                key.append((label, first, second))

output = Path(__file__).parent
for filename, columns, records in (
    ("c04-slots.csv", ("pair_id","slot","device","criterion","first_answer","seconds","note"), blind),
    ("c04-private-key.csv", ("pair_id","first_source","second_source"), key),
):
    with (output / filename).open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(columns)
        writer.writerows(records)
for comparator_n, comparator in enumerate(comparators, 1):
    for criterion in criteria:
        pair_orders = [first for label, first, _ in key if label.startswith(f"P{comparator_n}") and label.endswith(criterion)]
        assert pair_orders.count("candidate") == 15
        assert pair_orders.count(comparator) == 15
assert len(blind) == 300
