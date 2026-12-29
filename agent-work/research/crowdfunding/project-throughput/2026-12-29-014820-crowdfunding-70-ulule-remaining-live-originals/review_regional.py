"""Preserve original IDs and scenario scope for cases reviewed separately."""
import json
from pathlib import Path
import sys
p=Path(sys.argv[1])
c={r['native_id']:r for r in map(json.loads,(p/'captures.ndjson').read_text().splitlines()) if not r.get('failure')}
cases={
40369:('hold_regional_rule','Game published, first edition sea travel and adventure generation; full exploration geometry unverified.','https://grog-web.lutindemer.fr/jeux/mantoid-universe/mantoid-universe-fr'),
41398:('hold_regional_rule','Creator documents a fortress creation questionnaire. This is a local headquarters design operation. Scope of terrain outside the fortress remains to be checked.','https://vivienfeasson.com/librete/'),
47593:('hold_regional_rule','Single French Ulule launch with two campaigns for Call of Cthulhu 7e. Chaosium distinguishes confirmed Ulule sponsorships from subsequent presales and only confirms the right to fulfil. Multi-country nodes and tourist handouts do not establish hex procedures for this edition.','https://www.chaosium.com/blogupdate-about-ditions-sansdtour-regarding-preorder-customers/'),
51182:('hold_regional_rule','A released core rulebook with an archipelago setting and island-level content. Author verifies travel and a scenario on Libreterre, with exact hex geometry open.','https://folandes.blogspot.com/p/friponnes-rpg.html'),
56227:('excluded_artbook','The creator and the associated Dragons publisher identify the 2017 funded book as a dragon illustration bestiary artbook. Do not attribute its gross pledges to a later Draconis 5e book.','https://dragons-jdr.blogspot.com/2017/10/un-artbook-pour-chane-et-des-news-sur.html'),
65907:('hold_regional_rule','Mini-RPG about sailing and comic pirate challenges; inspect the matching released kit for regional hex procedures.','https://www.ulule.com/nemesis_collection/'),
78635:('hold_regional_rule','Single 2018 mixed funding campaign including Melwan, gamebooks, comics, and an album. The publisher separately documents a Tri-Kazel map and core reprint as pledge stretch rewards. Regional map of the valley and RPG content are attested, hex geometry in the funded rewards remains unverified.','https://ombresdesteren.blogspot.com/2018/11/melwan-autres-contes-gothiques.html'),
79931:('hold_alias','Ulule 2018 is a separate chronology from the 2017 campaign, while Okpal is the expressly identified late pledge for Ulule 2018. It contributes no independent launch or backings. Mixed gamebook collection needs scope proof per title offered.','https://www.okpal.com/livres-jeux-posidonia-late-pledge/'),
88695:('hold_regional_rule','Alternate setting for Libreté with giant walker pilots. Books of prior campaigns were optional rewards. Scope of released regional procedures to verify.','https://rayonalternatif.fr/qui-sommes-nous/'),
94725:('hold_regional_rule','Separate French release for seventh supplement to the 7e Mer 2e line, containing five Ifri nations. Do not merge campaign scope or counts with Khitai. Inspect the released map and supplement travel rules to assess hex use.','https://agate-rpg.blogspot.com/2019/11/7e-mer-les-terres-dor-et-de-feu.html'),
}
out=[]
for k,(d,s,url) in cases.items():
 r=c.get(k)
 if r:
  out.append({'native_id':k,'platform':'Ulule','title':r['title'],'canonical_url':r['canonical_url'],
              'source_url':r['source_url'],'launch_utc':r['launch_utc'],'source_sha256':r['body_sha256'],
              'gross_sponsorships':r['supporters_count'],'source_count_field':'supporters_count',
              'disposition':d,'scope_evidence':s,'publisher_url':url})
(p/'regional-evidence.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
