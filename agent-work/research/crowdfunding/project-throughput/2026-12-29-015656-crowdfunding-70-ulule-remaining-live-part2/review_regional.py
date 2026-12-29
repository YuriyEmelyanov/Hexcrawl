"""Preserve original evidence on regional scope, reuse and campaign type."""
import json
from pathlib import Path
import sys
p=Path(sys.argv[1])
c={r['native_id']:r for r in map(json.loads,(p/'captures.ndjson').open()) if not r.get('failure')}
cases={
101729:('hold_regional_rule','This Ulule fundraising was for Chroniques tomes 1 and 2, including one revised book and one new book, with core and map options. Earlier Wulin core and China map belong to a prior fundraiser. A conventional geographic map and travel encounters are on record; link the exact edition to a verified hex procedure before ranking.', 'https://lefix.di6dent.fr/archives/participafix-meme-pas-un-trimestre-de-passe-et-deja-la-foliiiiie/'),
102159:('hold_regional_rule','Original project description §§5–6 and 17–19 confirms four playable scenarios set in separate areas of Vaalm, custom d100 rules and an overland setting. The released artifact and hex map geometry were not established.', 'https://www.ulule.com/vaalm/'),
105054:('excluded_artbook','Creator description §6 identifies a science-fantasy manga; RPG designs are an inspiration only.', 'https://www.ulule.com/fortune-land/'),
111250:('hold_regional_rule','French second-edition Secret Societies supplement, a distinct launch. Main offer about clandestine factions and separately presented rewards. No verified hex procedure in the exact offer.', 'https://www.ulule.com/7e-mer-societes-secretes/'),
112677:('excluded_fiction','Creator description §§6–8 explicitly identifies a novel in the Folandes universe. Keep separate from the 2017 Friponnes RPG campaign.', 'https://folandes.blogspot.com/p/si-vous-avez-manque-le-debut.html'),
116669:('hold_regional_rule','This early campaign funded the introductory 27C guide and a first scenario, not the later complete game. Shared narrative procedures are documented; no verified regional hex geometry.', 'https://www.salon-imaginaire.com/partner/886032e5-2560-ef11-991a-6045bd954cb8/27c'),
118398:('hold_related_campaign','The creator explicitly describes this as a second fundraising round reoffering the original September campaign rewards and upgrades for earlier patrons. The 20 recorded platform sponsor events remain separate evidence until the launch relationship is classified. Do not combine with the earlier French or 2015 English campaign for ranking. English core is documented to support collaborative regional map annotation with prompted location details. Geometry of the financed French printing remains unverified.', 'https://magpiegames.com/blogs/classics/epyllion-a-dragon-epic-rpg-on-kickstarter-now'),
127310:('excluded_real_world_route','Creator update §§6–9 directly confirms IGN and satellite map inputs, locating real water, accommodations and rest sites for the long-distance hiking route across France.', 'https://www.ulule.com/hexatrek/')
}
out=[]
for k,(d,s,url) in cases.items():
 r=c.get(k)
 if r:
  out.append({'native_id':k,'platform':'Ulule','title':r['title'],'canonical_url':r['canonical_url'],
              'source_url':r['source_url'],'launch_utc':r['launch_utc'],'source_sha256':r['body_sha256'],
              'gross_sponsorships':r['supporters_count'],'source_count_field':'supporters_count',
              'disposition':d,'scope_evidence':s,'publisher_or_reference_url':url})
(p/'regional-evidence.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
