"""Stamp the built pages in dist/ with this month's revision and date.

The revision letter advances one per month from Rev C in November 2026, so a
deploy in December 2026 ships Rev D. Only dist/ is touched; the sources keep
their placeholder stamp for local previews.
"""
import datetime
import pathlib
import re

today = datetime.date.today()
months = (today.year - 2026) * 12 + (today.month - 11)
n = 2 + max(months, 0)  # 0 = A, so Rev C is 2
rev = ""
while True:
    rev = chr(ord("A") + n % 26) + rev
    n = n // 26 - 1
    if n < 0:
        break
short = today.strftime("%b %Y")   # Dec 2026
full = today.strftime("%B %Y")    # December 2026

for page in pathlib.Path("dist").glob("*.html"):
    s = page.read_text(encoding="utf-8")
    s = re.sub(r'<dd class="rev">[^<]*</dd>', f'<dd class="rev">{rev}</dd>', s)
    s = re.sub(r"(<dt>Date</dt><dd>)[^<]*(</dd>)", rf"\g<1>{short}\g<2>", s)
    s = re.sub(r"Datasheet, Rev [A-Z]+, [A-Za-z]+ \d{4}", f"Datasheet, Rev {rev}, {full}", s)
    page.write_text(s, encoding="utf-8", newline="\n")
print(f"stamped Rev {rev}, {full}")
