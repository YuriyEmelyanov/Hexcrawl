"""Recognize narrow, explicit non-regional game products with affirmative play mechanisms."""
import json,re,hashlib
from collections import Counter,defaultdict
from pathlib import Path
from pending import pending_ids,source_rows
from review import KS,tidy,PROTECT
from more_products import PROTECTED

root=Path(__file__).parent
protected=re.compile(
 r"(?i)\b(?:hex\w*|point[\s-]*crawl\w*|crawl\w*|wilderness|territor\w*|regional|overland|world\s*build\w*|"
 r"map\w*|cartograph\w*|sandbox|adventure\w*|campaign\w*|explor\w*|travers\w*|expedition\w*|"
 r"navigation\w*|settlement\w*|modular|dungeon\w*|scenario\w*|sourcebook|quest\w*|realm\w*|"
 r"table[ -]top\s+rpg|ttrpg|rpg\w*|role[\s-]*play\w*|jeu[x]?\s+de\s+r[oô]le|rollenspiel\w*|"
 r"juego[s]?\s+de\s+rol|game\s+maste\w*|gm\s+guide|dnd|d20|pen[\s-]*(?:and|&)\s*paper|"
 r"editor|generator|rule\s*system|role[ -]playing|"
 r"terrain\w*|figurine\w*|miniature\w*|sci[\s-]*fi|fantasy|magic\s+(?:world|realm))\b|[гх]екс|ролев\w*")
cardshape=re.compile(r"(?i)\b(?:card[\s-]*games?|party[\s-]*games?|jeux?\s+de\s+cartes|kartenspiel\w*|juegos?\s+de\s+cartas|"
 r"deck\s+of\s+cards|(?:standard|poker|bridge)\s+(?:playing\s+)?cards|playing\s+cards|trump\s+cards)\b")
rules={
 "word-deduction-trivia":re.compile(r"(?i)\b(?:trivia|guess\w*\s+(?:the|which|your|their|a)\s+(?:exact\s+|secret\s+|correct\s+|hidden\s+)?(?:words?|answers?|pictures?|sayings?|movies?|celebrities|songs?|numbers?|song\s+titles?)|"
 r"answer\w*\s+(?:as\s+many\s+|the\s+|each\s+)?(?:questions|trivia)|"
 r"(?:write|draw)\s+(?:the|your)\s+(?:funniest|best|silliest|most\s+outrageous)\s+(?:sentence|phrase|caption|answer)s?|"
 r"charades|fill\s+in\s+the\s+blank\w*|escoge\w*\s+la\s+respuesta|adivin\w*\s+la\s+palabra|"
 r"abwechselnd\s+begriffe\s+erraten|mots?\s+à\s+deviner|devinez\s+le\s+mot)\b"),
 "traditional-prop":re.compile(r"(?i)\b(?:chess\s+(?:pieces|set|board)|checkers\s+set|backgammon\s+(?:set|board)|mah[\s-]*jongg?\s+(?:set|tiles)|"
 r"conventional\s+(?:52|54)[\s-]+card\s+deck|international\s+chess\s+(?:set|board)|standard\s+chess\s+(?:set|pieces))\b"),
 "competitive-card":re.compile(r"(?i)\b(?:trick[\s-]*taking|complete\s+sets?\s+of\s+(?:cards|colou?rs?|suits?)|"
 r"only\s+(?:player|person)\s+with\s+no\s+cards|first\s+(?:player\s+)?to\s+(?:get\s+rid\s+of\s+(?:all|their)|"
 r"discard\s+all|run\s+out\s+of)\s+(?:of\s+)?(?:their\s+)?cards|"
 r"choose\s+(?:the|a)\s+card\s+(?:as\s+)?(?:the\s+)?(?:funniest|best|winner)|"
 r"take\s+(?:the|a)\s+trick|winning\s+(?:the\s+most\s+)?tricks|jeu\s+de\s+pli\w*|stichspiel)\b"),
}
digital_platform=re.compile(r"(?i)\b(?:browser[ -]based|Steam\s+(?:key|Greenlight|Early\s+Access|wishlist)|PlayStation\s*[345]|Xbox\s+(?:One|360|Series)|"
 r"Nintendo\s+Switch\s+(?:version|port|release)|for\s+(?:the\s+)?(?:iOS|Android|PC|Windows|MacOS|Linux)|"
 r"PC,\s*Mac\s*(?:and|&)\s*Linux|computer\s+(?:game|simulator))\b")
digital_product=re.compile(r"(?i)\b(?:[23]D\s+platformer|side[- ]scroll\w*\s+platformer|platformer\s+with|video\s+game|console\s+game|"
 r"first[\s-]*person\s+shoot\w*|arcade\s+(?:racing|shoot\w*|game)|physics[- ]based\s+puzzle\s+(?:game|platformer)|"
 r"rail\s+s[hi]mulator|flight\s+simulator|visual\s+novel)\b")
other_format=re.compile(r'(?i)\b(?:table[\s-]*top|board[\s-]*game|card[\s-]*game|print\s*(?:and|&)\s*play|physical\s+(?:cards?|components?|edition|board)|'
 r'movement\s+rules|turn\s+(?:time|procedure)|interactive\s+(?:adventure|companion)|world\s+map|editor)\b')
explicit_board=re.compile(r"(?i)\b(?:board\s+games?|jeux?\s+de\s+soci[ée]t[ée]|brettspiel\w*|juegos?\s+de\s+mesa)\b")
extension=re.compile(r"(?i)\b(?:chess[- ]inspired|chess[- ]like|set\s+in|variants?|expansion|companion|world|collectible|boss|dungeon)\b")
def screen(c,t,b,u):
 t,b=tidy(t),tidy(b)
 if len(t)<3 or len(b)<20 or not KS.match(u):return
 all_text=t+' '+b
 if protected.search(all_text) or PROTECT.search(all_text) or PROTECTED.search(all_text):return
 if not other_format.search(all_text) and (d:=digital_product.search(b)) and (s:=digital_platform.search(all_text)):
  return 'digital-platform-deliverable',[d.group(),s.group()]
 if (m:=rules['traditional-prop'].search(b)) and not extension.search(all_text):
  return 'traditional-prop',[m.group()]
 anchor=cardshape.search(all_text) or explicit_board.search(all_text)
 if anchor:
  for code in ('word-deduction-trivia','competitive-card'):
   if m:=rules[code].search(b):
    return code,[anchor.group(),m.group()]
def main():
 by=Counter();out=[];sample=defaultdict(list)
 already={q[1] for q in json.loads((root/'explicit-matches.json').read_text())}
 already.update(q[1] for q in json.loads((root/'item-matches.json').read_text()) if q[1]!=153792758)
 for i,y,pos,c,t,b,u in source_rows(pending_ids()):
  if i in already:continue
  by[y]+=1
  if e:=screen(c,t,b,u):
   tag,loc=e
   out.append([y,i,tag,pos])
   sample[tag].append([hashlib.sha256(str(i).encode()).hexdigest()[:10],i,t,b,c,loc])
 out.sort()
 (root/'game-matches.json').write_text(json.dumps(out))
 (root/'game-audit.json').write_text(json.dumps({tag:sorted(s)[:22] for tag,s in sample.items()},ensure_ascii=False))
 (root/'game-summary.json').write_text(json.dumps({'scanned_by_year':by,'candidates_by_rule':Counter(a[2] for a in out)}))
 print(len(out),Counter(a[2] for a in out))
if __name__=='__main__':main()
