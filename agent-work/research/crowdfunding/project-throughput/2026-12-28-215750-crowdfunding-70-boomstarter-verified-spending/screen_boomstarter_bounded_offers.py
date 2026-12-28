"""Resolve a named, bounded offer against independent exact author evidence."""
import argparse
from collections import Counter, defaultdict
from hashlib import file_digest
import gzip
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from boomstarter_creator_budget import norm, rx

GUARD = rx(r"ролев\w* настольн\w*|настольн\w* ролев\w*|гекскро\w*|гексагон\w*|"
           r"гекс\w* карт\w*|hexcrawl\w*|ttrpg|d&d|dnd|донжон\w* и дракон\w*|"
           r"аналогичн\w* сбор\w*|перезапуск\w* проекта|дублиру\w* кампани\w*|"
           r"тот же проект на|переносим сбор|relaunch")
DIGITAL_RISK = rx(r"настольн\w* иг\w*|карточн\w* иг\w*|настолк\w*|книг\w*[ -]игр\w*|"
                  r"виртуальн\w* стол\w*|лицензи\w* на ролев\w* правил\w*|"
                  r"печатн\w* (?:руководств\w*|регламент\w*|модул\w*|сценари\w*)")
RULES = [
    ("digital_game", r"игра для (?:пк|pc|android|ios|windows|steam)|"
     r"компьютерн\w* игр\w*|видеоигр\w*|мобильн\w* игр\w*|"
     r"игр\w* (?:жанра|в жанре) (?:шутер\w*|платформер\w*|квест\w*|"
     r"визуальн\w* новелл\w*|action\w*|survival\w*|симулятор\w*)|"
     r"платформер\w*|игра по мотивам 8.битн\w*|видеоигр\w* для|браузерн\w* игр\w*",
     r"steam|android|ios|для пк|windows|playstation|xbox|google play|app store|"
     r"steam greenlight|доб\w* в steam|сборк\w* для|игр\w* движ\w*|unity\s?3d|unreal engine"),
    ("linear_screen", r"короткометражн\w* фильм\w*|полнометражн\w* фильм\w*|"
     r"документальн\w* фильм\w*|съемки фильм\w*|съемки сериала|мультсериал\w*|"
     r"веб.сериал\w*|документальн\w* кино\w*|киноальманах\w*",
     r"гонорар\w* актер\w*|съемочная группа|монтаж фильма|аренда съемочн\w*|"
     r"камер\w* на съемк\w*|оператор.постановщик\w*|съемки фильма|показ фильм\w*|кинофестивал\w*"),
    ("local_sports", r"чемпионат\w* (?:россии|мира|европы) по|"
     r"международн\w* соревнован\w* по|гимнастическ\w* секци\w*|"
     r"футбольн\w* турнир\w*|школ\w* бокса|пейнтбольн\w* клуб\w*|"
     r"спортивн\w* секци\w* по",
     r"стартов\w* взнос\w*|спортивн\w* инвентар\w*|форм\w* для команд\w*|"
     r"покупк\w* билет\w*|авиабилет\w*|аренд\w* зал\w*|проживани\w* команд\w*"),
    ("bounded_physical_space", r"откры\w* (?:кофейн\w*|кондитерск\w*|"
     r"пекарн\w*|салон\w* красоты|квест.комнат\w*)|"
     r"столярн\w* мастерск\w*|гончарн\w* мастерск\w*|"
     r"ремонт\w* (?:крыши|кровли|колокольни)|открыти\w* приют\w* для собак",
     r"аренд\w* помещени\w*|ремонт\w* помещени\w*|"
     r"строительн\w* материал\w*|купить стан\w*|оборудовани\w* для мастерской|"
     r"оборудовани\w* для кухни|гончарн\w* круг\w*|купить печь|кофемашин\w*|"
     r"утеплени\w*|утепли\w*|вентиляци\w*"),
    ("physical_delivery", r"социальн\w* столов\w*|выставк\w* фотограф\w*|"
     r"фотовыставк\w*|съемк\w* музыкальн\w* клип\w*|"
     r"буклет\w* с фотограф\w*|производств\w* (?:посуд\w*|керамическ\w* изделий)",
     r"аренд\w* выставочн\w*|печат\w* фотограф\w*|съемочн\w* площадк\w*|"
     r"упаковк\w* изделий|керамическая печь|типограф\w*|"
     r"обед\w* для бездомн\w*|приготовлени\w* горяч\w* обед\w*"),
    ("printed_authored_work", r"книг\w* (?:стихов|воспоминаний|живых историй|с кулинарными рецептами)|"
     r"лирическ\w* сборник\w*|сборник\w* стихотворени\w*|рукопис\w* роман\w*|"
     r"книг\w* (?:для родителей|об архитектуре|о художник\w*)|книг\w* в стихах",
     r"литературн\w* редактур\w*|сда\w* в типографи\w*|"
     r"напечатать тираж\w*|макет книг\w*|бумажн\w* тираж\w*|издани\w* тираж\w*|"
     r"расход\w* на издани\w*|верстк\w* книг\w*|тверды\w* переплет\w*"),
    ("studio_music", r"студийн\w* альбом\w*|запис\w* (?:нов\w* |перв\w* |дебютн\w* )?альбом\w*|"
     r"дебютн\w* мини.альбом\w*|выпуск\w* музыкальн\w* альбом\w*|перв\w* сольн\w* альбом\w*|"
     r"запис\w* аудиоальбом\w*|запис\w* вокальн\w* парт\w*",
     r"сведени\w* (?:и мастеринг\w*|трек\w*|пес\w*)|"
     r"работ\w* звукорежиссер\w*|мастеринг\w* альбом\w*|"
     r"аренд\w* студи\w* звукозапис\w*|запис\w* в студи\w*|"
     r"производств\w* компакт.диск\w*|печать дисков|тираж компакт.диск\w*"),
    ("bought_animal_care", r"приют\w* для (?:бездомн\w* |брошенн\w* )?(?:собак\w*|кош\w*|животн\w*)|"
     r"вылечить (?:наш\w* )?(?:собак\w*|кошк\w*|щенк\w*|котенк\w*)|"
     r"ветеринарн\w* помощь бездомн\w*",
     r"ветеринарн\w* клиник\w*|покупк\w* корм\w*|оплат\w* лечен\w*|"
     r"оплат\w* операц\w*|содержани\w* животн\w*|обустройств\w* вольер\w*"),
    ("finished_educational_site", r"сайт для репетитор\w*|мобильн\w* приложени\w* для "
     r"(?:изучени\w* английск\w*|расписани\w*|изучени\w* языков)|"
     r"электронн\w* дневник\w* для школьник\w*|электронн\w* журнал\w* успева\w*",
     r"мобильн\w* верси\w*|личн\w* кабинет\w*|выбор\w* преподавател\w*|"
     r"упражнени\w* по грамматик\w*|провер\w* домашних задани\w*|оплат\w* урок\w*"),
    ("travel_tangible_site", r"кругосветн\w* путешестви\w* на|велопоход\w* по|"
     r"восхождени\w* на (?:эльбрус\w*|эверест\w*|казбек\w*)|"
     r"экспедици\w* на байкал\w*|благотворительн\w* велопробег\w*",
     r"аренд\w* автомобил\w*|купить авиабилет\w*|стоимост\w* перелет\w*|"
     r"покупк\w* снаряжени\w*|страховк\w* на время|проживани\w* участник\w*|"
     r"транспортн\w* расход\w*|спальн\w* мешк\w*|перевозк\w* багаж\w*"),
    ("tangible_prototype", r"чехол\w* для (?:смартфон\w*|телефон\w*|планшет\w*)|"
     r"ортопедическ\w* подушк\w*|сумк\w* для (?:инструмент\w*|велосипед\w*)|"
     r"гамаки? для турист\w*|обув\w* для детей|рюкзак\w* для фототехник\w*|"
     r"производств\w* (?:школьн\w* форм\w*|свеч\w* ручн\w* работ\w*)",
     r"перв\w* парти\w*|пошив\w* опытн\w*|сери\w* издели\w*|"
     r"стоимост\w* производств\w*|закупк\w* ткан\w*|сырь\w* и материал\w*|"
     r"форм\w* для отливк\w*|готов\w* образец\w*|издели\w* ручн\w* работ\w*"),

]
COMPILED = [(name, rx(offer), rx(proof)) for name,offer,proof in RULES]

def evidence(row):
    title,pitch,story = (norm(row.get(key)) for key in ("title","pitch","story"))
    if GUARD.search(" ".join((title,pitch,story))):
        return "potential_target_or_relaunch", []
    matches=[]
    for rule, offer, proof in COMPILED:
        lead = " ".join((title,pitch,story[:550]))
        target=offer.search(lead)
        if not target:
            continue
        if rule in {"digital_game","printed_authored_work","linear_screen","studio_music"} and DIGITAL_RISK.search(story):
            continue
        for work in proof.finditer(story):
            if work.group() not in target.group():
                matches.append((rule,target.group(),work.group(),
                                story[max(0,work.start()-32):work.end()+45]))
                break
    return "scanned", matches

def run(root, inputs, final):
    cache=json.load(gzip.open(root/"prior-replay-cache.json.gz","rt"))
    legacy=json.load(gzip.open(root/"legacy-other-credited-native.json.gz","rt"))
    used={str(n) for p,n in cache["native_keys"] if p=="Boomstarter"} | set(map(str,legacy.get("Boomstarter",[])))
    manual=json.loads((root/"boomstarter-manual-judgments.json").read_text())
    veto=json.loads((root/"boomstarter-scope-veto.json").read_text())
    boundaries=json.loads((root/"boomstarter-tabletop-boundaries.json").read_text())["publisher_verified_scope"]
    captures=defaultdict(dict)
    stats={}
    for path in inputs:
        with path.open("rb") as stream:
            sha=file_digest(stream,"sha256").hexdigest()
        count=0
        for i,row in enumerate(map(json.loads,path.open()),1):
            k=str(row.get("native_id") or "")
            if (not k.isdigit() or k in used or not row.get("source_sha256") or
                    not row.get("canonical_url") or not row.get("archive_url") or not row.get("positive_launch_witness")):
                continue
            if len(norm(row.get("story")))<155:
                continue
            count+=1
            captures[k][row["archive_url"],row["source_sha256"]]=(path,i,row)
        stats[str(path)]={"sha256":sha,"eligible_original_rows":count}
    ready,held,review=[],[],[]
    priority=0
    for native,copies in sorted(captures.items(),key=lambda x:int(x[0])):
        versions=list(copies.values())
        priority += any(len(r.get("story") or "")>=500 and
                        ((r.get("pledged_rub") or 0)>0 or (r.get("supporters") or 0)>0) for _,_,r in versions)
        identity={urlsplit(r["canonical_url"]).path.rstrip("/") for _,_,r in versions}
        samples=[evidence(r) for _,_,r in versions]
        path,pos,row=versions[0]
        record={k:row.get(k) for k in ("native_id","title","canonical_url","archive_url","source_sha256","outcome_evidence","positive_launch_witness")}
        record.update(platform="Boomstarter",source_url=row["archive_url"],frame=str(path),frame_row=pos,
                      checked_source_versions=len(versions))
        reason=None
        aliases=boundaries.get(native,{}).get("verified_route_aliases",[])
        alias_verified=identity==set(aliases) and len(identity)>1 and len({
            (norm(r["title"]),norm(r["pitch"]),r.get("supporters"),r.get("pledged_rub"),
             r.get("goal_rub"),tuple(r.get("timer_text",[])))
            for _,_,r in versions
        })==1
        if alias_verified:
            record["verified_routes"]=sorted(identity)
            record["alias_evidence_ref"]="boomstarter-tabletop-boundaries.json"
        if len(identity)!=1 and not alias_verified:
            reason="unresolved_native_route_alias"
        elif native not in veto and native in manual and all(
            all(norm(cue).casefold() in norm(" ".join((src.get("title") or "",src.get("pitch") or "",src.get("story") or ""))).casefold()
                for cue in manual[native]["cues"]) for _,_,src in versions
        ):
            case=manual[native]
            review.append({**record,"rule":"boomstarter_bounded_manual_scope","locators":case["cues"],
                           "scope_evidence":case["evidence"],"verdict":"excluded"})
        elif native in veto:
            reason=veto[native]
        elif not all(status=="scanned" for status,_ in samples):
            reason="potential_target_or_relaunch"
        elif not all(len(offers)==1 for _,offers in samples) or len({o[0][0] for _,o in samples})!=1:
            reason="independent_bounded_scope_evidence_insufficient"
        else:
            label,offer,proof,excerpt=samples[0][1][0]
            review.append({**record,"rule":"boomstarter_exact_original_"+label,"explicit_offer":offer,"second_witness":proof,
                           "source_excerpt":excerpt,"verdict":"excluded"})
        if reason:
            held.append({**record,"reason":reason})
    jsonl=lambda rows:"".join(json.dumps(row,ensure_ascii=False)+"\n" for row in rows)
    (root/"boomstarter-scope-local.ndjson").write_text(jsonl(review))
    if final:
        ready=review
        (root/"original-boomstarter-creator-decisions.ndjson").write_text(jsonl(ready))
        text=jsonl(held).splitlines(keepends=True)
        for offset in range(0,len(text),2200):
            (root/f"boomstarter-original-holds-{offset:05d}.ndjson.gz").write_bytes(
                gzip.compress("".join(text[offset:offset+2200]).encode(),mtime=0))
    audit={"sources":stats,"eligible_native_ids":len(captures),"long_funded_priority":priority,
           "candidate_count":len(review),"accepted":dict(Counter(r["rule"] for r in ready)),
           "open_candidates":len(held),"reasons":dict(Counter(r["reason"] for r in held))}
    print(audit)
    (root/"original-boomstarter-creator-audit.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2)+"\n")

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("root",type=Path)
    cli.add_argument("sources",nargs="+",type=Path)
    cli.add_argument("--final",action="store_true")
    args=cli.parse_args()
    run(args.root,args.sources,args.final)
