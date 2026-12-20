"""Use public, identity-matched creator comments to supplement dated campaign pitches."""

from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from urllib.parse import urlsplit
import gzip
import json
import sqlite3
import sys

from field_pass import before, root, reg, signal, regional, core_guard
from deliverable_pairs import exclude_inflight
from pending import pending_ids
from review import KS, tidy
from extended import RG, evaluate
from more_products import PROTECTED, classify_extra


OWN_PROJECT = reg(
    r"\b(?:our|this|my|the|your)\s+(?:(?:first|new|upcoming|original|final|finished|short|"
    r"second|feature.length|student|independent|debut|EP|full.length)\s+){0,4}"
    r"(?:album|record|vinyl|EP|documentary|feature film|indie film|short film|"
    r"movie|play|show|comic book|graphic novel|photo book|cookbook|poetry collection|"
    r"novel|picture book|children[’\x27]s book|enamel pins?|coffee (?:roaster|beans?)|"
    r"camera (?:rig|slider|stabilizer)|guitars?|earphones?|jewellery|jewelry|"
    r"(?:music|documentary|short film) DVD)\b"
)
CAMPAIGN_FACT = reg(
    r"\b(?:this (?:project|campaign|kickstarter)|you[’\x27](?:ve|ll) (?:pledged?|backed?|get|receive)|"
    r"(?:your|their|all) (?:pledges?|rewards?|physical copies|digital downloads)|"
    r"(?:your|all) (?:copies|records|albums|DVDs|vinyl|books)|"
    r"(?:ship\w*|deliver\w*|print\w*|send\w*|distribut\w*|finish\w*|record\w*|"
    r"film\w*|edit\w*|manufactur\w*) (?:it|them|the|our|my|your|these|all)\b|"
    r"(?:pledge|fund\w*|help\s+(?:me|us))\s+(?:for|cover|finish|create|make|put|print|"
    r"record|shoot|edit|produce|release)\b)"
)
OTHER_PROJECT = reg(
    r"\b(?:other (?:kickstarter|campaign|project)|(?:another|next|last|previous|prior) "
    r"(?:campaign|fundraiser|kickstarter)|(?:we|i) (?:plan|hope|want|may) to (?:start|launch) "
    r"(?:an? |the |our |my )?(?:new |separate )?(?:kickstarter|campaign|project)|new kickstarter)\b"
)
CORE_TOPICS = {
    "X:film", "X:comic-publication", "X:stage-performance", "X:music",
    "X:food", "X:express-book", "X:craft-product", "X:reporting",
    "X:photography", "L:ordinary-print", "L:for-film", "L:music-format",
}
SEPARATE_CAMPAIGN_TYPES = reg(
    r"\b(?:writer|design\w*|product|art|music|documentar\w*|filmmak\w*|cinema\w*|"
    r"rehears\w*|releas\w*|show\w*|screen\w*|book\w*|novel\w*|"
    r"print\w*|author\w*|album\w*|studio|song\w*|vinyl|cook\w*|comic\w*|"
    r"publish\w*|dvd|illustrat\w*|film\w*|movie\w*|brew\w*|beer|podcast\w*)\b"
)


def remaining():
    pending = pending_ids()
    exclude_inflight(pending)
    for kind in ("deliverable-pairs", "physical-game-accessories", "explicit-pitch",
                 "creator-pitch", "video-catalog", "snapshot-pitches"):
        for row in json.loads((before / (kind + "-matches.json")).read_text()):
            pending.pop(row[1], None)
    for kind in ("earlytail", "replay"):
        with gzip.open(before / (kind + "-plan.json.gz"), "rt") as stream:
            for row in json.load(stream)["jobs"]:
                pending.pop(row[0], None)
    for row in json.loads((root / "field-matches.json").read_text()):
        pending.pop(row[1], None)
    for row in json.loads((root / "publisher-verified.json").read_text()):
        pending.pop(row["native_id"], None)
    with gzip.open(root / "deliverable-ledger.json.gz", "rt") as stream:
        for row in json.load(stream):
            pending.pop(row[1], None)
    return pending


def identity_matches(comment_user_id, creator_id, creator_slug, creator_url):
    user = str(comment_user_id or "").strip().casefold()
    if not user:
        return False
    valid = {str(creator_id or "").casefold(), str(creator_slug or "").casefold()}
    if creator_url and urlsplit(creator_url).path.startswith("/profile/"):
        valid.add(urlsplit(creator_url).path.split("/")[2].casefold())
    return user in valid


def main(source):
    pending = remaining()
    by_year = defaultdict(Counter)
    candidates = []
    sample = defaultdict(list)
    with sqlite3.connect(f"file:{source}?mode=ro&immutable=1", uri=True) as db:
        categories = dict(db.execute("SELECT id, slug FROM category"))
        creators = dict((native, (slug, url)) for native, slug, url in db.execute(
            "SELECT id, slug, urls_web_user FROM creator"
        ))
        for ident, launch, deadline, creator, title, blurb, category, url in db.execute(
            "SELECT id, launched_at, deadline, creator_id, name, blurb, category_id, url_project "
            "FROM project WHERE comments_count > 0 AND launched_at > 0"
        ):
            if ident not in pending or not url or not KS.match(url):
                continue
            start = datetime.fromtimestamp(launch, timezone.utc)
            year = start.year
            if year != pending[ident] or not 2010 <= year <= 2018:
                continue
            facts = by_year[year]
            facts["pending_with_platform_comments"] += 1
            title, blurb = tidy(title), tidy(blurb)
            base = title + " " + blurb
            if len(blurb) < 15 or any(rule.search(base) for rule in (signal, regional, core_guard, RG, PROTECTED)):
                continue
            facts["eligible_for_creator_comment_screening"] += 1
            slug, creator_url = creators.get(creator, (None, None))
            end = min(start + timedelta(days=180), datetime.fromtimestamp(deadline or launch, timezone.utc)
                      + timedelta(days=100))
            matches = []
            strong_guard = False
            for comment_id, user, raw, day in db.execute(
                "SELECT id,user_id,body,post_date FROM comments WHERE projectid = ? "
                "AND post_date >= ? AND post_date <= ? AND length(body) >= 48 "
                "AND badge IN ('creator','repeat-creator')",
                (ident, start.date().isoformat(), end.date().isoformat())
            ):
                if not identity_matches(user, creator, slug, creator_url):
                    continue
                tx = tidy(raw)
                if any(rule.search(tx) for rule in (signal, regional, core_guard, RG, PROTECTED)):
                    strong_guard = True
                    continue
                if OTHER_PROJECT.search(tx):
                    continue
                if not (medium := OWN_PROJECT.search(tx)) or not (fact := CAMPAIGN_FACT.search(tx)):
                    continue
                combined = blurb + " " + tx
                cat = categories.get(category) or ""
                reason = evaluate(title, combined, cat, url) or classify_extra(title, combined, cat, url)
                if reason not in CORE_TOPICS and not (reason is None and SEPARATE_CAMPAIGN_TYPES.search(base)):
                    continue
                matches.append((comment_id, day, reason or "explicit-creator-deliverable",
                                medium.group(), fact.group(), tx))
            if strong_guard:
                facts["held_for_creator_map_or_rpg_signal"] += 1
                continue
            if not matches:
                continue
            comment_id, day, reason, term, context, tx = matches[0]
            facts["proposed_for_adjudication"] += 1
            candidates.append([year, ident, "exclude:" + reason, url, comment_id, day,
                               [term, context]])
            sample[reason].append([sha256(str(ident).encode()).hexdigest()[:10],
                                   ident, title, blurb, day, tx])
    (root / "creator-comment-candidates.json").write_text(json.dumps(candidates, ensure_ascii=False))
    (root / "creator-comment-audit.json").write_text(json.dumps(
        {key: sorted(rows) for key, rows in sample.items()}, ensure_ascii=False, indent=2))
    (root / "creator-comment-stats.json").write_text(json.dumps(by_year, indent=2))
    print(len(candidates), dict(Counter(x[2] for x in candidates)), flush=True)


if __name__ == "__main__":
    main(sys.argv[1])
