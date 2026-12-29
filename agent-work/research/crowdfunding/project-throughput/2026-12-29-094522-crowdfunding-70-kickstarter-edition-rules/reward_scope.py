"""Find high-confidence Kickstarter decisions from original identified rewards."""
from datetime import datetime
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

root = Path(__file__).parent
records = {r["native_id"]: r for l in (root / "queue.ndjson").open() if (r := json.loads(l))}
signal = re.compile(r"\b(?:relaunch\w*|reboot|second chance|previous campaign|late pledge|sequel|cross.platform|simultaneous)\b", re.I)
regional = re.compile(r"\b(?:hex(?:agons?|[ -]?crawl\w*| maps?)|regional|overland|wilderness|sandbox|tabletop (?:rpg|role.playing)|"
                      r"d&d|dnd|ttrpg|dungeon|campaign setting|adventure module|gamemaster|game master|OSR|pathfinder)\b", re.I)
definitions = {
    "funded_computer_game": (
        r"\b(?:video game|videogame|[0-9]d platformer|action platformer|point.and.click computer|windows and mac)\b",
        r"\b(?:steam key|steam copy|steam code|windows download|steam version|pc version|pc game download|game for pc|digital game key|"
        r"game on steam|digital download (?:for|on) (?:mac|pc|windows)|android apk|pc/mac|pc and mac)\b",
    ),
    "funded_recorded_film": (
        r"\b(?:short film|feature film|independent film|documentary film|student film|our ?(?:new|first)? ?documentary|film festival)\b",
        r"\b(?:film credits|a copy of the film|dvd of the film|name in the credits|blu.ray|screening of the film|film premiere|"
        r"download of the film|private screening)\b",
    ),
    "funded_recorded_music": (
        r"\b(?:music album|studio album|debut album|first album|new album|recording (?:our|my) album|vinyl pressing)\b",
        r"\b(?:digital (?:download|copy) of (?:our |the |my )?album|signed cd|signed vinyl|(the|our|my) album on (?:cd|vinyl)|"
        r"record on vinyl|vinyl record|album download)\b",
    ),
    "funded_printed_fiction": (
        r"\b(?:graphic novel|fantasy novel|fiction novel|sci.fi novel|science fiction novel|comic book|cotton softcover comic|"
        r"comic anthology|comic series|novel series)\b",
        r"\b(?:paperback|hardcover|softcover|signed (?:book|copy|comic)|physical issue|pdf comic|"
        r"electronic book|ebook|graphic novel)\b",
    ),
    "funded_physical_venue": (
        r"\b(?:open (?:a|our|the) (?:cafe|café|restaurant|bookstore|bakery|coffee shop)|opening (?:a |our |the )?(?:cafe|café|restaurant|"
        r"bookstore|coffee shop|bakery)|community bookstore|physical coffee shop)\b",
        r"\b(?:grand opening|coffee voucher|cafe voucher|in.store pickup|coffee and cake|dinner for two|meal for two|"
        r"cafe gift card|restaurant gift card)\b",
    ),
}
rules = {rule: (re.compile(title,re.I), re.compile(reward,re.I)) for rule, (title,reward) in definitions.items()}

def route(url):
    return urlsplit(url).path.lower().removesuffix("/").removesuffix("/description").partition("/projects/")[2]

def normalized(text):
    if any(character in text for character in "ÃÂâ"):
        try:
            text = text.encode("latin-1").decode("utf-8")
        except UnicodeError:
            pass
    return " ".join(re.findall(r"\w+",text.casefold()))

def lines(path):
    return [json.loads(l) for l in path.read_bytes().split(b"\n")[:-1] if l]

eligible = {}
candidates = []
for r in lines(root / "campaign-rewards.ndjson"):
    native = r["native_id"]
    archived = records[native]
    if r.get("page_native_id") != native or not r.get("rewards"):
        continue
    launch = int(datetime.fromisoformat(archived["launch_utc"]).timestamp())
    if not (abs((r.get("launched_at_unix") or 0) - launch) < 86400
            and normalized(r.get("page_name") or "") == normalized(archived["title"])
            and route(r["final_url"]) == route(archived["canonical_url"])):
        continue
    rewards = r["rewards"]
    head = archived["title"] + " " + archived["pitch"] + " " + (r.get("page_blurb") or "")
    original = " ".join([head, *r.get("paragraphs",[]), *(o["description"] for o in rewards)])
    eligible[native] = r
    if signal.search(original) or regional.search(original):
        continue
    hits = []
    for label, (lead, target) in rules.items():
        anchor = lead.search(head)
        if anchor is None:
            continue
        reward = next(((o,match) for o in rewards if (match:=target.search(o["description"]))), None)
        if reward:
            hits.append((label, anchor, reward))
    if len(hits)!=1:
        continue
    label, lead, (offer, match) = hits[0]
    excerpt = match.group()
    candidates.append({"native_id": native, "rule": label, "headline_match": lead.group(), "reward_id": offer["id"],
                       "reward_excerpt": excerpt, "source_url": r["source_url"], "source_sha256": r["source_sha256"]})
(root/"automatic-scope.json").write_text(json.dumps(candidates,ensure_ascii=False,indent=2)+"\n")
(root/"reward-identities.json").write_text(json.dumps(sorted(eligible))+"\n")
print(len(eligible), "native identities with rewards;", len(candidates), "strong format decisions")
