"""Use original evidence of executing the funded offer as a digital program."""
import re
from review_csv import MIXED_BUNDLE
from review_genre_specific_deliverables import clean


def rx(expression):
    return re.compile(expression,re.I)


HOLD=rx(r"\b(?:hex(?:es|crawl|agonal|[ -](?:crawl|based|tiles?|maps?|grid))|"
        r"table[ -]top|board[ -]?games?|card[ -]?games?|miniatur\w*|dungeons? and dragons|"
        r"shadowdark|D&D|d20|roll20|printing|print[ -](?:and[ -]|to[ -])play|"
        r"map[ -]?editor|map[ -]?generat\w*|campaign (?:setting|book)|adventure module|"
        r"worldbuilding toolkit|dice|virtual[ -]?tabletop|Foundry VTT|map pack|"
        r"accompan\w+ (?:a|the|our) (?:book|tabletop)|and a book|gamebook|"
        r"inspired by (?:the |our )?(?:RPG Maker|Unity)|"
        r"based on (?:the|our) (?:board game|card game|video game)|"
        r"adapt(?:s|ed|ing) (?:our|my|the)|"
        r"playing cards|starter sets?|pencil and paper|pen and paper|physical game)\b")
GAME=rx(r"\b(?:video[ -]?games?|computer games?|mobile games?|RPGs?|role[ -]?playing games?|"
        r"platformers?|multiplayer|single[ -]player|shooters?|videojuegos?|jeux? vid[ée]o|"
        r"videospiel\w*|visual novels?|MMORPG|gameplay|game|shmup|"
        r"shoot[ -]em[ -]up|beat[ -]em[ -]up|pixel[- ]art adventure)\b")
ENGINE=rx(r"\b(?:RPG Maker(?: VX Ace| XP| MV| MVZ| MZ| 2003)?|"
          r"Unity(?:3D| 3D| game engine)?|Unreal Engine(?: [2345])?|"
          r"GameMaker(?: Studio)?|Godot(?: Engine)?|Ren['’]?Py|"
          r"Construct [23]|Adventure Game Studio|GameSalad)\b")
BUILD=rx(r"\b(?:made|written|built|programmed|build(?:ing)?|mak(?:e|ing)|"
         r"develop(?:ed|ing)?|creat(?:e|ed|ing)|"
         r"prototyp(?:e|ed|ing)|run(?:s|ning)?|us(?:e|ing)|"
         r"powered|produced|réalisé|desarrollado|desarrollar|"
         r"creado|realizado|programm\w*)\b"
         r"[^.!?\n]{0,55}\b(?:in|with|on|using|by|via|avec|"
         r"en|con|sur|mit|por)\s+(?:the |a |el |le )?$")
TARGET=rx(r"\b(?:for|on|to|sur|para|per|für|über|release[sd]? on|play(?:able)? on|"
          r"play (?:it|the game) on|download it (?:on|for)|ported to)\s+"
          r"(?:the\s+)?(?:Steam|PCs?|Mac(?:s|OS)?|Windows|iPhone|iPad|Android|iOS|"
          r"Linux|Nintendo (?:DS|Switch|Wii(?: U)?|3DS)|"
          r"Xbox(?: One| 360)?|PlayStation(?: [345V]| Vita)?|"
          r"mobile (?:phones?|devices?|platforms?)|smartphones?|"
          r"Google Play|App Store|web browsers?|your phone)\b"
          r"|\b(?:PC|Windows|Android|iOS|OSX|Mac|Linux)\s*[,/&+]\s*"
          r"(?:PC|Windows|Android|iOS|OSX|Mac|Linux)\b")
DRIVER=rx(r"\b(?:keyboard (?:controls|and mouse)|mouse and keyboard|"
          r"gamepad (?:controls|support)|WASD (?:keys|movement|controls)|"
          r"touchscreen controls|touch controls|phone accelerometer|"
          r"tap the screen|click to (?:shoot|jump|steer)|"
          r"runs? in (?:a |your |the )?(?:web )?browser|"
          r"HTML5 (?:game|platformer)|[2836][024]-bit (?:pixel art|graphics)|"
          r"available in (?:the )?App Store)\b")


def rule(title,pitch,category):
    title,pitch=clean(title),clean(pitch)
    combined=title+" "+pitch
    if len(pitch)<28 or HOLD.search(combined) or MIXED_BUNDLE.search(combined):
        return None,None
    if category not in {"games/video games","games/mobile games","technology/apps","technology/software","games/"}:
        return None,None
    game=GAME.search(pitch)
    if not game:
        return None,None
    if match:=next((m for m in ENGINE.finditer(pitch) if BUILD.search(pitch[:m.start()])),None):
        return "E:creator_digital_game_explicit_engine",f"{game.group()} | {match.group()}"
    if match:=TARGET.search(pitch):
        return "E:creator_digital_game_explicit_execution_target",f"{game.group()} | {match.group()}"
    if match:=DRIVER.search(pitch):
        return "E:creator_digital_game_explicit_controls",f"{game.group()} | {match.group()}"
    if (engine:=ENGINE.search(title)) and re.search(r"\b(?:a|an) (?:[\w-]+ ){0,3}(?:RPG Maker|GameMaker)\b",title,re.I):
        return "E:creator_digital_game_positive_named_engine",f"{engine.group()} (title) | {game.group()} (author pitch)"
    return None,None
