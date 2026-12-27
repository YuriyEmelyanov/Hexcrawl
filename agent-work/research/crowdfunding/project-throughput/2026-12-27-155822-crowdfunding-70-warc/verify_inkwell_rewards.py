"""Recover the campaign and qualifying reward counts from the pinned final-era source."""
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
from lxml import html

source, output = map(Path, sys.argv[1:3])
data=source.read_bytes()
page=html.fromstring(data)
campaign=page.xpath("string(//*[@id='project_backers_count'][1])")
if not campaign.strip():
    campaign=next(iter(re.findall(r"backers_count(?:&quot;|\x22)\s*:\s*(\d+)",data.decode("utf-8","replace"))),"")
campaign_total=int(re.sub(r"\D","",campaign))
entries=[]
for row in page.xpath("//li[contains(@class,'NS-projects-reward')]"):
    count=row.xpath("string(.//*[contains(@class,'num-backers')])")
    if not count:
        continue
    headline=" ".join(row.xpath("string(.//h5)").split())
    text=" ".join(" ".join(n.text_content().split()) for n in row.xpath(".//p[not(contains(@class,'backers'))]"))
    amount=int(re.search(r"\$(\d+)",headline).group(1))
    entries.append((amount,int(re.sub(r"\D","",count)),text))

assert campaign_total == 237
assert sum(count for _,count,_ in entries) == 232
assert any(amount==8 and count==5 and "Get a PDF of all the encounter cards" in text
           for amount,count,text in entries)
assert any(amount==15 and count==72 and "Get the encounter deck and all the monster decks" in text
           for amount,count,text in entries)
assert any(amount==77 and count==42 and "any seven decks" in text for amount,count,text in entries)
result={
    "archived_html_sha256":sha256(data).hexdigest(),
    "campaign_sponsorships":campaign_total,"reward_tier_selections_visible":232,
    "certified_minimum_encounter_reward_sponsorships":77,
    "confirmed_inclusive_tiers":[
        {"amount_usd":8,"tier":"FRUGAL GM","sponsorships":5,"entitlement":"all encounter cards PDF"},
        {"amount_usd":15,"tier":"PRINT-IT-YOURSELF GM","sponsorships":72,
         "entitlement":"encounter and monster deck PDFs"},
    ],
    "ambiguous_example":{"amount_usd":77,"tier":"ANY 7 DECKS","sponsorships":42,"reason":"Deck choice unavailable."},
    "limits":"The two tier counts are distinct selections within one campaign, not additional to the 237 campaign sponsorships. Other tiers and add-on choices may also yield encounter decks."
}
output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
