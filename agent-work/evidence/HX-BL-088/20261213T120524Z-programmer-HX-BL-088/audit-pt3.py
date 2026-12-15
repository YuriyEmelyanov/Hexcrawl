import hashlib
import itertools
import json
import re
import subprocess
import sys
from pathlib import Path

pdf = Path(sys.argv[1])
expected_sha = '4400d79d88581fb701c394a95d8207d6f59c5122a81c4c1121b4046e7a4f66c0'
with pdf.open('rb') as source:
    sha = hashlib.file_digest(source, 'sha256').hexdigest()
if sha != expected_sha:
    sys.exit('PDF SHA-256 differs from the PT3 registry')

def text(first, last, mode):
    return subprocess.check_output(
        ['pdftotext', mode, '-f', str(first), '-l', str(last), str(pdf), '-'],
        text=True,
    )

keys = {}
for line in text(1, 1, '-layout').splitlines():
    match = re.search(r'(?<!\S)([1-6])\s{2,}([1-6])\s{2,}(\D.*?)\s*$', line)
    if not match:
        continue
    first, second, name = match.groups()
    pair = (int(first), int(second))
    if pair in keys:
        sys.exit(f'Duplicate ordered pair: {pair}')
    keys[pair] = name
expected_pairs = set(itertools.product(range(1, 7), repeat=2))
if set(keys) != expected_pairs or len(set(keys.values())) != 36:
    sys.exit('Ordered table is incomplete or has indistinguishable entries')

pages = text(2, 6, '-raw').split('\f')
lines = [
    (number, line.strip())
    for number, page in enumerate(pages, 2)
    for line in page.splitlines()
    if line.strip()
]
headings = {name: index for index, (_, name) in enumerate(lines) if name in keys.values()}
if len(headings) != 36:
    sys.exit(f'{36 - len(headings)} table headings do not match entries')
fields = ('Characteristic at 2:', 'Stamina:', 'Trait:', 'Expertises:', 'Equipment:')
by_slot = {}
for (index, stop) in itertools.pairwise(sorted([*headings.values(), len(lines)])):
    number, name = lines[index]
    end = next((candidate for candidate in range(index + 1, stop) if lines[candidate][1] == 'Advancement'), stop)
    record = [line for _, line in lines[index + 1:end]]
    markers = [[pos for pos, line in enumerate(record) if line.startswith(field)] for field in fields]
    if any(len(group) != 1 for group in markers) or sorted(markers) != markers:
        sys.exit(f'Incomplete or ambiguous data for heading on PDF page {number}')
    values = {}
    starts = [group[0] for group in markers]
    for field, start, end in zip(fields, starts, [*starts[1:], len(record)], strict=True):
        values[field] = ' '.join([record[start][len(field):].strip(), *record[start + 1:end]])
    if not values['Stamina:'].isdigit() or any(not v for v in values.values()):
        sys.exit(f'Empty or nonnumeric data for heading on PDF page {number}')
    by_slot[name] = (number, values)
assert by_slot[keys[1, 2]][1]['Stamina:'] == '7'
assert by_slot[keys[2, 1]][1]['Stamina:'] == '5'
assert by_slot[keys[1, 2]][1]['Trait:'] != by_slot[keys[2, 1]][1]['Trait:']
assert by_slot[keys[1, 2]][1]['Equipment:'] != by_slot[keys[2, 1]][1]['Equipment:']
print(json.dumps({
    'source_sha256': sha, 'ordered_pair_count': len(keys), 'verified_records': len(by_slot),
    'field_counts': {field.rstrip(':'): len(by_slot) for field in fields},
    'record_pdf_pages': sorted({page for page, _ in by_slot.values()}),
    'transpose_control_passed': True,
}, indent=2))
