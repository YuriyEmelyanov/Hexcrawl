"""Read the displayed funded reward-level counts for four confirmed original campaigns."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
from urllib.request import Request,urlopen
from lxml import html

root=Path(__file__).parent
before=root.parent/"batch128"
IDS=(4861,513,879,1121)
def fetch(ident):
    prev=json.loads((before/"project-pages"/f"{ident}.json").read_bytes())
    url=prev["source_url"]
    with urlopen(Request(url,headers={"User-Agent":"Mozilla/5.0"}),timeout=10) as response:
        body=response.read(5_000_000)
        assert response.status==200
    page=html.fromstring(body,parser=html.HTMLParser(encoding="UTF-8"))
    project=page.xpath('//*[@id="project-page" and @data-id=$i]',i=str(ident))[0]
    sections=project.xpath(".//*[@id='project-block-rewards']")
    assert len(sections)==1
    section=sections[0]
    assert project.xpath("normalize-space(string(.//*[@id='project-backers']))")==prev["gross_pledges"]
    levels=[]
    for reward in section.xpath(".//ul[contains(@class,'list-rewards')]/li"):
        label=reward.xpath("normalize-space(string(.//h4))")
        offer=reward.xpath("normalize-space(string(.//a/p[1]))")
        displayed=reward.xpath("normalize-space(string(.//*[contains(@class,'reward-header')]/span[2]/span))")
        quantity_text=displayed.split("/",1)[0].strip().replace(",","").replace(" ","")
        if label and quantity_text.isdecimal():
            levels.append(dict(label=label,offer=offer,displayed_allocations=int(quantity_text),
                               displayed_quantity=displayed))
    gross=int(prev["gross_pledges"].replace(",","").replace(" ",""))
    allocations=sum(x["displayed_allocations"] for x in levels)
    assert levels
    return dict(native_id=ident,source_url=url,body_sha256=sha256(body).hexdigest(),
      gross_sponsorships=gross,reward_level_allocations=allocations,
      difference_from_campaign_aggregate=allocations-gross,levels=levels,
      status="displayed_reward_level_counts_are_separate_from_campaign_aggregate")
with ThreadPoolExecutor(max_workers=2) as pool:
    values=list(pool.map(fetch,IDS))
(root/"tier-receipts.json").write_text(json.dumps(values,ensure_ascii=False)+"\n")
