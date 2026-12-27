"""Recognize literal non-target media; require first-party title, pitch and deduplicated route."""
import csv
from collections import Counter, defaultdict
from datetime import datetime, timezone
import gzip
import io
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import urlsplit
import zipfile


RULES = (
    ("film_screen_production", {"Film & Video","Photography","Journalism","Art"},
     r"documentary|short film|feature film|cortometraje|court.m.tra|短編映画|短編映像|ドキュメンタリー|ドキュメント映画|長編映画|映画製作|紀錄片|纪录片|短電影|短电影|電影短片|電視紀錄片|документальн\w+ фильм|короткометражн\w+ фильм|короткометражка|короткометражн\w+ к\w+|محاولة وثائقية|فيلم وثائقي"),
    ("printed_reading", {"Publishing","Comics","Art","Photography"},
     r"children's (?:picture )?book|poem collection|photobook|photo book|photographic book|cookbook|poetry book|biography|写[真眞]集|絵本|児童書|料理本|詩集|画集|紀實攝影|攝影集|攝影書|攝影作品集|詩歌集|兒童繪本|亲子绘本|親子繪本|繪本書|фотокниг\w*|фотоальбом\w*|сборник стих\w*|книг\w+ перевод\w*|книгу стихов|изда\w* книг\w*|مجلة للأطفال"),
    ("recorded_music_or_performance", {"Music","Dance","Theater","Film & Video","Art"},
     r"music (?:video|album|concert|single)|(?:studio|new|debut) album|シングル制作|シングルを制作|アルバム制作|アルバムを制作|アルバムレコーディング|音楽フェス|音楽の演奏|音楽ライブ|音楽作品|單曲錄製|音樂專輯|原創專輯|音樂會|音乐会|視頻演出|音樂演出|музыкальн\w* альбом|录制唱片|студийн\w+ альбом|сольн\w+ концерт|ألبوم موسيقي"),
    ("physical_household_or_clothing_offer", {"Design","Fashion","Crafts","Technology","Art","Food"},
     r"leather handbag|reusable bag|ワイヤレスイヤホン|折りたたみ式 (?:iPhone|スマートフォン) ケース|折りたたみ式スマホケース|加湿器|電気歯ブラシ|空気清浄機|化粧ポーチ|ファッションブランド|靴下ブランド|アウトドア用チェア|書道用紙|刺繍作品|ラーメンセット|カップラーメン|手作り石鹸|手機保護殼|手機支架|太陽眼鏡|运动太阳眼镜|藍牙耳機|手工皂|手工藝品|環保購物袋|手工皮包|карманн\w* фонар\w*|кожан\w* кошел\w*"),
    ("explicit_video_game_release", {"Games","Technology"},
     r"(?:Steam|PlayStation|Xbox|Nintendo eShop) (?:release|distribution|version|edition|対応)|(?:for|on) (?:Steam|PlayStation [345]|Xbox One|Xbox Live|Nintendo Switch|Game Boy Advance|Windows PC)|PC向け(?:ゲーム|アクション)|Steamで(?:配信|発売|リリース)|Nintendo Switchで(?:配信|発売|リリース)|(?:PC|Steam)平台(?:發售|发行|發行)|(?:PC|Steam)版(?:發售|发行|發行)|(?:電腦版|电脑版)遊戲|(?:電腦版|电脑版)游戏|видеоигр\w+ для (?:Windows|ПК|PlayStation|Xbox)"),
)
RULES = tuple((name, cats, re.compile(p, re.I)) for name,cats,p in RULES)
HOLD = re.compile(r"\b(?:hex\w*|table.?top|jdr|ttrpg|d&d|dnd|board.?game|card game|miniatures?|print.and.play|map (?:tool|editor|generator)|terrain generator|relaunch|rerun|kickstart(?:er)? again|new campaign|former campaign|pack with|rulebook|reprint|second edition|crossover|expansion|standalone module)\b|(?:ヘクス|ヘックス|ボードゲーム|テーブルトーク|テーブルトップ|テーブルゲーム|ダイス|マップ生成|紙のRPG|ルールブック|拡張セット|重版|再販|桌遊|桌游|六角格|跑團|跑团|骰子|地圖編輯|地图编辑|擴充|扩充|重印|再版|重启|重新發起|гекс|настольн\w+|переиздан\w+|перезапуск\w+|生成器|地図作成)",re.I)


def normalized(text):
    return unicodedata.normalize("NFKC",text).casefold().strip()


def identity(url):
    path=urlsplit(url).path.strip("/").casefold().split("/")
    return "/".join(path[:3]) if path and path[0]=="projects" and len(path)>=3 else ""


def main():
    archive, raw_candidates, guard = map(Path,sys.argv[1:4])
    blocked={int(line.rstrip().split("\t")[1]) for line in guard.open() if line.startswith("Kickstarter\t")}
    for path in map(Path,sys.argv[4:]):
        blocked.update(int(json.loads(line)["native_id"]) for line in path.open())
    viable={}
    for line in raw_candidates.open():
        row=json.loads(line)
        number=int(row["id"])
        title,pitch=(unicodedata.normalize("NFKC",row[k]) for k in ("name","blurb"))
        pair=title+" "+pitch
        if number in blocked or HOLD.search(pair) or len(title)<4 or len(pitch)<17:
            continue
        category=row["category_parent_name"] or row["category_name"]
        well_scoped=[(group, found.group()) for group,categories,pattern in RULES
                     if category in categories and (found:=pattern.search(pitch))]
        if len(well_scoped)!=1:
            continue
        group, evidence=well_scoped[0]
        if not re.search(r"[\u3040-\u30ff\u3400-\u9fff\u0400-\u04ff\u0600-\u06ff]|[a-z]{6}",title,re.I):
            continue
        stamp=row["launched_at"]
        if stamp.isdigit():
            day=datetime.fromtimestamp(int(stamp),timezone.utc).isoformat()
        elif stamp.endswith(" UTC"):
            day=stamp.replace(" UTC","+00:00").replace(" ","T")
        else:
            continue
        url=row["project_url"]
        if not "2010-01-01"<=day<"2026-12-04" or not identity(url):
            continue
        title=normalized(re.sub(r"\s*\((?:canceled|cancelled|suspended)\)\s*$","",title,flags=re.I))
        pitch=normalized(pitch)
        viable[number] = (title,pitch,identity(url),
             {"platform":"Kickstarter","native_id":number,"canonical_url":url,"launch_utc":day,
              "archive_member":"Kickstarter Full Campaigns_694062_25_April_2026.csv","source_csv_line":row["row"],
              "title":row["name"],"pitch":row["blurb"],"category":category,"script":row["script"],
              "rule":group,"explicit_source_phrase":evidence,"status":"candidate"})
    keys=[{v[i] for v in viable.values()} for i in range(3)]
    witnesses=[defaultdict(set),defaultdict(set),defaultdict(set)]
    with zipfile.ZipFile(archive) as az, az.open(az.namelist()[0]) as raw:
        for row in csv.DictReader(io.TextIOWrapper(raw,encoding="utf-8-sig")):
            if not row["id"].isdigit():
                continue
            native=int(row["id"])
            t=normalized(re.sub(r"\s*\((?:canceled|cancelled|suspended)\)\s*$","",row["name"],flags=re.I))
            p=normalized(row["blurb"])
            r=identity(row["project_url"])
            for index,value in enumerate((t,p,r)):
                if value in keys[index]:
                    witnesses[index][value].add(native)
    seen=Counter()
    for native,(t,p,r,record) in sorted(viable.items()):
        if any(group[value]!={native} for group,value in zip(witnesses,(t,p,r),strict=True)):
            record["status"]="withheld"
            record["hold_reason"]="Exact title, pitch or original route found on multiple archived IDs."
        seen[(record["script"],record["rule"],record["status"])]+=1
        print(json.dumps(record,ensure_ascii=False))
    print(dict(seen),file=sys.stderr)


if __name__=="__main__":
    main()
