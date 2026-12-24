// Original compact mechanical data; Crows public playtest 3, October 2026. Not final rules.
export default [
  {
    "id": "angel-a",
    "name": {
      "en": "Angel A",
      "ru": "Ангел A"
    },
    "category": "monster",
    "family": "angel",
    "source": {
      "book": "ref",
      "page": 41
    },
    "size": "tiny",
    "power": 1,
    "stamina": 5,
    "speed": {
      "walk": 6,
      "fly": 6
    },
    "stats": {
      "agility": 2,
      "mind": 0,
      "strength": -1
    },
    "artDirection": "A hard core of light with an irregular halo, at most skull-sized.",
    "actions": [
      {
        "id": "burn",
        "name": {
          "en": "Burn",
          "ru": "Ожог"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 3
        },
        "effect": {
          "en": "On a hit may latch on; follows the target and its light becomes 2/2.",
          "ru": "При попадании может прицепиться: движется с целью, свет становится 2/2."
        },
        "rollFormula": "2d10+2"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Inherit Radiance",
          "ru": "Унаследованное сияние"
        },
        "effect": {
          "en": "Light 1/1; other angels in bright light get +1 to tests.",
          "ru": "Свет 1/1; другие ангелы в ярком свете получают +1 к проверкам."
        }
      },
      {
        "name": {
          "en": "Hide in Plain Light",
          "ru": "Скрыться в свете"
        },
        "effect": {
          "en": "Invisible within 1 square of an object that emits light.",
          "ru": "Невидим в пределах 1 клетки от предмета-источника света."
        }
      }
    ]
  },
  {
    "id": "angel-b",
    "name": {
      "en": "Angel B",
      "ru": "Ангел B"
    },
    "category": "monster",
    "family": "angel",
    "source": {
      "book": "ref",
      "page": 41
    },
    "size": "medium",
    "power": 5,
    "stamina": 25,
    "speed": {
      "walk": 5
    },
    "stats": {
      "agility": 2,
      "mind": -2,
      "strength": 2
    },
    "artDirection": "Warped puma with a humanoid stance and radiant seams.",
    "actions": [
      {
        "id": "claw",
        "name": {
          "en": "Claw",
          "ru": "Коготь"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 6,
          "text": {
            "en": "Grab; 2 damage at the start of each angel turn while held.",
            "ru": "Захват; 2 урона в начале хода ангела, пока цель удерживается."
          }
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "light-leap",
        "name": {
          "en": "Light Leap",
          "ru": "Световой прыжок"
        },
        "kind": "fixed",
        "effect": {
          "en": "Jump up to speed; no opportunity attacks.",
          "ru": "Прыжок на расстояние до скорости без провоцирования атак."
        },
        "timing": "maneuver"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Hesitating Beauty",
          "ru": "Ослепительная красота"
        },
        "effect": {
          "en": "Mind 1 or less: bane on melee attacks against it.",
          "ru": "Разум ≤ 1: помеха к ближним атакам по ангелу."
        }
      },
      {
        "name": {
          "en": "Radiance",
          "ru": "Сияние"
        },
        "effect": {
          "en": "Light 2/2.",
          "ru": "Свет 2/2."
        }
      }
    ]
  },
  {
    "id": "angel-c",
    "name": {
      "en": "Angel C",
      "ru": "Ангел C"
    },
    "category": "monster",
    "family": "angel",
    "source": {
      "book": "ref",
      "page": 42
    },
    "size": "medium",
    "power": 7,
    "stamina": 35,
    "speed": {
      "walk": 8
    },
    "stats": {
      "agility": 2,
      "mind": 1,
      "strength": 1
    },
    "artDirection": "Gaunt, hunched tall figure; flowing luminous hair, lanky arms and bony claws.",
    "actions": [
      {
        "id": "claw",
        "name": {
          "en": "Claw",
          "ru": "Коготь"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 7
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "fire-beam",
        "name": {
          "en": "Fire Beam",
          "ru": "Луч огня"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "ranged 5",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 6
        },
        "rollFormula": "2d10+2"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Light Trail",
          "ru": "Световой след"
        },
        "effect": {
          "en": "Optional trail on vacated squares until end of next turn; non-angels take 2 damage upon entering or starting a turn there; angels get an edge on tests there.",
          "ru": "При движении может оставить свет до конца следующего хода; прочим существам 2 урона при входе или начале хода в клетке, ангелам преимущество на проверки в ней."
        }
      },
      {
        "name": {
          "en": "Strange Attraction",
          "ru": "Странная притягательность"
        },
        "effect": {
          "en": "At fewer than 5 squares appears human and attractive to the observer.",
          "ru": "Ближе 5 клеток выглядит привлекательным для наблюдателя человеком."
        }
      },
      {
        "name": {
          "en": "Radiance",
          "ru": "Сияние"
        },
        "effect": {
          "en": "Light 2/2.",
          "ru": "Свет 2/2."
        }
      }
    ]
  },
  {
    "id": "angel-d",
    "name": {
      "en": "Angel D",
      "ru": "Ангел D"
    },
    "category": "monster",
    "family": "angel",
    "source": {
      "book": "ref",
      "page": 42
    },
    "size": "large",
    "power": 11,
    "stamina": 55,
    "speed": {
      "walk": 4
    },
    "stats": {
      "agility": 2,
      "mind": 3,
      "strength": 3
    },
    "reactions": 2,
    "artDirection": "Radiant human-serpent hybrid, distinct gaping mouth.",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 1",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 10
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "voice",
        "name": {
          "en": "Voice",
          "ru": "Голос"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "ranged 5",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 8
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "harmonic-trance",
        "name": {
          "en": "Harmonic Trance",
          "ru": "Гармонический транс"
        },
        "kind": "resist",
        "effect": {
          "en": "Non-angels within 5: Mind RR. I: full control through the target’s second combat turn after the scream; II: through its next combat turn; III: none.",
          "ru": "Все не-ангелы в радиусе 5: спасбросок Разума. I: полный контроль по конец второго хода цели после крика; II: по конец следующего хода цели; III: без эффекта."
        },
        "timing": "action",
        "resources": {
          "perDay": 3
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Radiance",
          "ru": "Сияние"
        },
        "effect": {
          "en": "Light 3/3.",
          "ru": "Свет 3/3."
        }
      }
    ]
  },
  {
    "id": "angel-e",
    "name": {
      "en": "Angel E",
      "ru": "Ангел E"
    },
    "category": "monster",
    "family": "angel",
    "source": {
      "book": "ref",
      "page": 43
    },
    "size": "large",
    "power": 15,
    "stamina": 75,
    "speed": {
      "walk": 5,
      "fly": 5
    },
    "stats": {
      "agility": 4,
      "mind": 2,
      "strength": 2
    },
    "reactions": 3,
    "artDirection": "Human head atop a feathered body with two large claws and beam-like wings.",
    "actions": [
      {
        "id": "claw",
        "name": {
          "en": "Claw",
          "ru": "Коготь"
        },
        "kind": "attack",
        "modifier": 4,
        "range": "melee 1",
        "tier2": {
          "amount": 7
        },
        "tier3": {
          "amount": 12
        },
        "rollFormula": "2d10+4"
      },
      {
        "id": "melt-beam",
        "name": {
          "en": "Melt Beam",
          "ru": "Плавящий луч"
        },
        "kind": "attack",
        "modifier": 4,
        "range": "ranged unlimited",
        "tier2": {
          "amount": 6
        },
        "tier3": {
          "amount": 11
        },
        "rollFormula": "2d10+4"
      },
      {
        "id": "hypnotic-shimmer",
        "name": {
          "en": "Hypnotic Shimmer",
          "ru": "Гипнотическое мерцание"
        },
        "kind": "resist",
        "effect": {
          "en": "Non-angels within 4: Mind RR; I: slide 4; II: slide 2; III: none.",
          "ru": "Не-ангелы в радиусе 4: спасбросок Разума. I: сдвиг 4; II: сдвиг 2; III: без эффекта."
        },
        "timing": "maneuver"
      },
      {
        "id": "flash-beam",
        "name": {
          "en": "Flash Beam",
          "ru": "Луч-вспышка"
        },
        "kind": "resist",
        "effect": {
          "en": "Non-angels in line: Agility RR; I: 15 damage; II: 7 damage; III: none. Line size is unspecified.",
          "ru": "Не-ангелы на линии: спасбросок Ловкости. I: 15 урона; II: 7 урона; III: без эффекта. Размер линии не указан."
        },
        "timing": "action",
        "resources": {
          "perDay": 2
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Radiance",
          "ru": "Сияние"
        },
        "effect": {
          "en": "Light 4/4.",
          "ru": "Свет 4/4."
        }
      }
    ]
  },
  {
    "id": "angel-f",
    "name": {
      "en": "Angel F",
      "ru": "Ангел F"
    },
    "category": "monster",
    "family": "angel",
    "source": {
      "book": "ref",
      "page": 43
    },
    "size": "large",
    "power": 17,
    "stamina": 85,
    "speed": {
      "walk": 4
    },
    "stats": {
      "agility": 1,
      "mind": 1,
      "strength": 4
    },
    "reactions": 3,
    "artDirection": "Luminous gorilla-like brute, oversized arms and broad silhouette.",
    "actions": [
      {
        "id": "bash",
        "name": {
          "en": "Bash",
          "ru": "Удар"
        },
        "kind": "attack",
        "modifier": 4,
        "range": "melee 2",
        "tier2": {
          "amount": 7
        },
        "tier3": {
          "amount": 14
        },
        "effect": {
          "en": "On hit, if Mind ≤ 3, may slide the target 2.",
          "ru": "При попадании может сдвинуть цель на 2, если её Разум ≤ 3."
        },
        "rollFormula": "2d10+4"
      },
      {
        "id": "light-well",
        "name": {
          "en": "Light Well",
          "ru": "Колодец света"
        },
        "kind": "fixed",
        "effect": {
          "en": "Create a 1-square well on empty ground within 2 through end of next turn. Angels gain edge within 1, double edge inside; others suffer corresponding banes.",
          "ru": "Свободная клетка в радиусе 2, до конца следующего хода. Ангелам преимущество рядом (≤1), двойное внутри; остальным соответствующие помехи."
        },
        "timing": "maneuver"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Radiance",
          "ru": "Сияние"
        },
        "effect": {
          "en": "Light 4/4.",
          "ru": "Свет 4/4."
        }
      }
    ]
  },
  {
    "id": "angel-g",
    "name": {
      "en": "Angel G",
      "ru": "Ангел G"
    },
    "category": "monster",
    "family": "angel",
    "source": {
      "book": "ref",
      "page": 44
    },
    "size": "large",
    "power": 10,
    "stamina": 100,
    "speed": {
      "walk": 0
    },
    "stats": {
      "agility": 0,
      "mind": 3,
      "strength": 0
    },
    "reactions": 2,
    "artDirection": "Living radiant gate with twin silhouettes worked into the frame.",
    "actions": [
      {
        "id": "burn",
        "name": {
          "en": "Burn",
          "ru": "Ожог"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 1",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 9
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "summon",
        "name": {
          "en": "Summon Angels",
          "ru": "Призвать ангелов"
        },
        "kind": "fixed",
        "effect": {
          "en": "Roll 1d10: 1–5 two A; 6–8 one A and one B; 9–10 two A and two B. Empty squares within 1. Two tier III hits in one round disable it through the end of its next turn.",
          "ru": "1d10: 1–5 два А; 6–8 по одному А и B; 9–10 по два А и B. Свободные клетки в радиусе 1. Два попадания III за раунд блокируют призыв до конца следующего хода."
        },
        "timing": "action",
        "rollFormula": "1d10"
      },
      {
        "id": "split",
        "name": {
          "en": "Join and Separate",
          "ru": "Разделение и слияние"
        },
        "kind": "fixed",
        "effect": {
          "en": "Split into H and I in former spaces, each with half G's current Stamina and inherited effects, both may act this round. Adjacent H and I may spend one action to merge into G with combined Stamina and effects.",
          "ru": "Разделяется на H и I в прежних клетках: каждому половина текущей Выносливости G и его эффекты, оба могут ходить в этом раунде. Соседние H и I могут за одно действие слиться в G, сложив Выносливость и объединив эффекты."
        },
        "timing": "action"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Radiance",
          "ru": "Сияние"
        },
        "effect": {
          "en": "Light 5/5.",
          "ru": "Свет 5/5."
        }
      }
    ]
  },
  {
    "id": "angel-h",
    "name": {
      "en": "Angel H",
      "ru": "Ангел H"
    },
    "category": "monster",
    "family": "angel",
    "source": {
      "book": "ref",
      "page": 44
    },
    "size": "medium",
    "power": 10,
    "stamina": 50,
    "speed": {
      "walk": 6
    },
    "stats": {
      "agility": 2,
      "mind": 3,
      "strength": 1
    },
    "reactions": 2,
    "artDirection": "Long figure of steady shimmer, eye and fingers traced in light; one gate twin.",
    "actions": [
      {
        "id": "burn",
        "name": {
          "en": "Burn",
          "ru": "Ожог"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 1",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 9
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "sear",
        "name": {
          "en": "Sear",
          "ru": "Палящий луч"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "ranged 10",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 8
        },
        "effect": {
          "en": "Hit outlines until end of next angel turn or damage: no hiding or invisibility; if an angel damages it, +5 damage.",
          "ru": "Попадание подсвечивает до конца следующего хода ангела или получения урона: нельзя скрыться или стать невидимым; при уроне от ангела +5 урона."
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "misdirect",
        "name": {
          "en": "Misdirect the Mind",
          "ru": "Запутать разум"
        },
        "kind": "fixed",
        "effect": {
          "en": "On a tier II attack hit, redirect to another target in range; if none, the attack misses.",
          "ru": "При попадании II перенаправляет атаку на другую цель в радиусе; если её нет, промах."
        },
        "timing": "reaction"
      },
      {
        "id": "merge",
        "name": {
          "en": "Merge with Angel I",
          "ru": "Слиться с ангелом I"
        },
        "kind": "fixed",
        "effect": {
          "en": "Adjacent H and I merge into G with combined Stamina and effects.",
          "ru": "Соседние H и I сливаются в G, складывая Выносливость и объединяя эффекты."
        },
        "timing": "action"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Radiance",
          "ru": "Сияние"
        },
        "effect": {
          "en": "Light 3/3.",
          "ru": "Свет 3/3."
        }
      }
    ]
  },
  {
    "id": "angel-i",
    "name": {
      "en": "Angel I",
      "ru": "Ангел I"
    },
    "category": "monster",
    "family": "angel",
    "source": {
      "book": "ref",
      "page": 45
    },
    "size": "medium",
    "power": 10,
    "stamina": 50,
    "speed": {
      "walk": 6
    },
    "stats": {
      "agility": 2,
      "mind": 1,
      "strength": 3
    },
    "reactions": 2,
    "artDirection": "Gate twin with sharp, strobing silhouette; blades of light and grasping hand.",
    "actions": [
      {
        "id": "stab",
        "name": {
          "en": "Stab",
          "ru": "Укол"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 1",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 9,
          "text": {
            "en": "Grab; cannot attack another target while held. May use a maneuver to deal 3 damage.",
            "ru": "Захват; пока цель удерживается, нельзя атаковать другую. Может нанести 3 урона манёвром."
          }
        },
        "effect": {
          "en": "Hit sets target on fire: 3 damage at start of each angel turn. An action can extinguish it.",
          "ru": "Попадание поджигает цель: 3 урона в начале каждого хода ангела. Тушение требует действия."
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "sear",
        "name": {
          "en": "Sear",
          "ru": "Палящий луч"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "ranged 10",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 8
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "grapple-damage",
        "name": {
          "en": "Burning Grapple",
          "ru": "Горящий захват"
        },
        "kind": "fixed",
        "effect": {
          "en": "3 damage to the target held by Stab.",
          "ru": "3 урона цели, удерживаемой после укола."
        },
        "timing": "maneuver"
      },
      {
        "id": "merge",
        "name": {
          "en": "Merge with Angel H",
          "ru": "Слиться с ангелом H"
        },
        "kind": "fixed",
        "effect": {
          "en": "Adjacent H and I merge into G with combined Stamina and effects.",
          "ru": "Соседние H и I сливаются в G, складывая Выносливость и объединяя эффекты."
        },
        "timing": "action"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Radiance",
          "ru": "Сияние"
        },
        "effect": {
          "en": "Light 3/3.",
          "ru": "Свет 3/3."
        }
      }
    ]
  },
  {
    "id": "angel-j",
    "name": {
      "en": "Angel J",
      "ru": "Ангел J"
    },
    "category": "monster",
    "family": "angel",
    "source": {
      "book": "ref",
      "page": 45
    },
    "size": "large",
    "power": 25,
    "stamina": 125,
    "speed": {
      "walk": 7,
      "fly": 7
    },
    "stats": {
      "agility": 1,
      "mind": 5,
      "strength": 3
    },
    "reactions": 4,
    "artDirection": "One giant eye in a white-hot halo ringed by multiple radial arms.",
    "actions": [
      {
        "id": "slam",
        "name": {
          "en": "Slam",
          "ru": "Удар"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 1",
        "tier2": {
          "amount": 10
        },
        "tier3": {
          "amount": 19
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "stare",
        "name": {
          "en": "Stare",
          "ru": "Взгляд"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "ranged 10",
        "tier2": {
          "amount": 9
        },
        "tier3": {
          "amount": 17
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "hands",
        "name": {
          "en": "Hands of a Demigod",
          "ru": "Руки полубога"
        },
        "kind": "fixed",
        "effect": {
          "en": "1d10: 1–2 E Flash Beam; 3–4 two F Light Wells; 5–6 H Sear with Glimmering Pain; 7–8 G Summon Angels; 9 D Harmonic Trance; 10 extinguish lights and devour A, B and wells within 20, +1d10 AD per thing consumed.",
          "ru": "1d10: 1–2 луч-вспышка E; 3–4 два колодца света F; 5–6 палящий луч H с подсветкой цели; 7–8 призыв ангелов G; 9 транс D; 10 погасить источники света и поглотить A, B и колодцы в радиусе 20, +1d10 защиты за каждый."
        },
        "timing": "action",
        "rollFormula": "1d10"
      },
      {
        "id": "attraction",
        "name": {
          "en": "Attraction",
          "ru": "Притяжение"
        },
        "kind": "resist",
        "effect": {
          "en": "One creature within 25: Mind RR. I: slide 10; II: slide 5; III: none.",
          "ru": "Одна цель в радиусе 25: спасбросок Разума. I: сдвиг 10; II: сдвиг 5; III: без эффекта."
        },
        "timing": "maneuver"
      },
      {
        "id": "blinding-light",
        "name": {
          "en": "Blinding Light",
          "ru": "Слепящий свет"
        },
        "kind": "resist",
        "effect": {
          "en": "First sight each day, non-angels: Mind RR. I: angel (not its light) invisible for the day; II: angel invisible through dungeon turn; III: none.",
          "ru": "Первый взгляд за день, не-ангелы: спасбросок Разума. I: ангел (но не свет) невидим до конца дня; II: невидим до конца хода подземелья; III: без эффекта."
        },
        "timing": "trigger"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Burning Radiance",
          "ru": "Обжигающее сияние"
        },
        "effect": {
          "en": "Light 20/20; non-angels with exposed skin starting turns in bright light take 1d6 piercing damage.",
          "ru": "Свет 20/20; не-ангелы с открытой кожей при начале хода в ярком свете получают 1d6 пробивающего урона."
        }
      },
      {
        "name": {
          "en": "Extra Action",
          "ru": "Дополнительное действие"
        },
        "effect": {
          "en": "One extra action or maneuver per combat turn.",
          "ru": "Дополнительное действие или манёвр за боевой ход."
        }
      }
    ]
  },
  {
    "id": "blood-creature-a",
    "name": {
      "en": "Blood Creature A",
      "ru": "Кровяное существо A"
    },
    "category": "monster",
    "family": "blood creature",
    "source": {
      "book": "ref",
      "page": 47
    },
    "size": "small",
    "power": 1,
    "stamina": 5,
    "speed": {
      "walk": 6,
      "climb": 6
    },
    "stats": {
      "agility": 2,
      "mind": -2,
      "strength": 0
    },
    "artDirection": "Low crouching sinewy climber, narrow limbs, red drool.",
    "actions": [
      {
        "id": "claws",
        "name": {
          "en": "Claws",
          "ru": "Когти"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 3
        },
        "rollFormula": "2d10+2"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Drop Attack",
          "ru": "Атака сверху"
        },
        "effect": {
          "en": "Treats falls as 10 squares shorter. A fall without damage gives an edge on attacks and damage through end of turn.",
          "ru": "Для урона считает падение на 10 клеток короче. Если урона от падения нет, преимущество к атакам и урону до конца хода."
        }
      }
    ]
  },
  {
    "id": "blood-creature-b",
    "name": {
      "en": "Blood Creature B",
      "ru": "Кровяное существо B"
    },
    "category": "monster",
    "family": "blood creature",
    "source": {
      "book": "ref",
      "page": 47
    },
    "size": "small",
    "power": 3,
    "stamina": 15,
    "speed": {
      "walk": 6,
      "climb": 6,
      "climbUnrestricted": true
    },
    "stats": {
      "agility": 2,
      "mind": -1,
      "strength": 1
    },
    "artDirection": "Orb of sinewy tendrils, toothy central seam framing ember eyes.",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 4
        },
        "effect": {
          "en": "Deals +2 damage to a target held by Tendril.",
          "ru": "+2 урона цели, удерживаемой щупальцем."
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "tendril",
        "name": {
          "en": "Tendril",
          "ru": "Щупальце"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 4,
          "text": {
            "en": "Grab if target is Medium or smaller.",
            "ru": "Захват средней или меньшей цели."
          }
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "squeeze",
        "name": {
          "en": "Tendril Snare",
          "ru": "Сжать щупальце"
        },
        "kind": "fixed",
        "effect": {
          "en": "Deal 2 damage to the target held by Tendril.",
          "ru": "2 урона цели, удерживаемой щупальцем."
        },
        "timing": "maneuver"
      }
    ],
    "traits": []
  },
  {
    "id": "blood-creature-c",
    "name": {
      "en": "Blood Creature C",
      "ru": "Кровяное существо C"
    },
    "category": "monster",
    "family": "blood creature",
    "source": {
      "book": "ref",
      "page": 47
    },
    "size": "medium",
    "power": 5,
    "stamina": 25,
    "speed": {
      "walk": 6
    },
    "stats": {
      "agility": 0,
      "mind": -2,
      "strength": 2
    },
    "artDirection": "Three-legged skinless giant rat with a furred face and fleshy spear tendrils.",
    "actions": [
      {
        "id": "tendrils",
        "name": {
          "en": "Tendrils",
          "ru": "Щупальца"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1 (2 targets)",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 3
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 6
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "steaming-blood",
        "name": {
          "en": "Spit Steaming Blood",
          "ru": "Плевок кипящей кровью"
        },
        "kind": "resist",
        "effect": {
          "en": "Line 5×1 within 1; each creature rolls Agility RR. I: 5 damage; II: 2; III: none.",
          "ru": "Линия 5×1 в пределах 1 клетки; все в зоне делают спасбросок Ловкости. I: 5 урона; II: 2; III: без эффекта."
        },
        "timing": "action",
        "resources": {
          "perDay": 1
        }
      }
    ],
    "traits": []
  },
  {
    "id": "blood-creature-d",
    "name": {
      "en": "Blood Creature D",
      "ru": "Кровяное существо D"
    },
    "category": "monster",
    "family": "blood creature",
    "source": {
      "book": "ref",
      "page": 48
    },
    "size": "large",
    "power": 7,
    "stamina": 35,
    "speed": {
      "walk": 5
    },
    "stats": {
      "agility": 1,
      "mind": -1,
      "strength": 2
    },
    "artDirection": "Round flesh mass on slender legs bristling with blood-colored needles.",
    "actions": [
      {
        "id": "needles",
        "name": {
          "en": "Needles",
          "ru": "Иглы"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 8
        },
        "effect": {
          "en": "A hit allows a maneuver to regain Stamina equal to damage dealt.",
          "ru": "После попадания может манёвром восстановить Выносливость на величину нанесённого урона."
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "acid-spit",
        "name": {
          "en": "Acid Spit",
          "ru": "Плевок кислотой"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "ranged 5",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 7
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "ball-of-death",
        "name": {
          "en": "Ball of Death",
          "ru": "Катящийся ком смерти"
        },
        "kind": "fixed",
        "effect": {
          "en": "Move up to speed; no opportunity attacks or penalty crossing occupied squares. One Needles attack against each creature within 1 at any point in the move.",
          "ru": "Движение на скорость: не провоцирует атаки, занятые клетки не замедляют. Одна атака иглами по каждому существу, побывавшему в радиусе 1."
        },
        "timing": "action",
        "resources": {
          "perDay": 1
        }
      }
    ],
    "traits": []
  },
  {
    "id": "blood-creature-e",
    "name": {
      "en": "Blood Creature E",
      "ru": "Кровяное существо E"
    },
    "category": "monster",
    "family": "blood creature",
    "source": {
      "book": "ref",
      "page": 48
    },
    "size": "large",
    "power": 8,
    "stamina": 40,
    "speed": {
      "walk": 5
    },
    "stats": {
      "agility": 0,
      "mind": 0,
      "strength": 2
    },
    "artDirection": "Flowing blood clot in broad humanoid form with tiny arms.",
    "actions": [
      {
        "id": "punch",
        "name": {
          "en": "Punch",
          "ru": "Кулак"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 8
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "hurl-clot",
        "name": {
          "en": "Hurl Clot",
          "ru": "Бросить сгусток"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "ranged 10",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 7
        },
        "rollFormula": "2d10+2"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Pop!",
          "ru": "Всплеск"
        },
        "effect": {
          "en": "At 20 and again at 0 Stamina, each creature within 3 takes 1d6 damage.",
          "ru": "При падении Выносливости до 20 и до 0 все существа в радиусе 3 получают 1d6 урона."
        }
      },
      {
        "name": {
          "en": "Malleable",
          "ru": "Текучесть"
        },
        "effect": {
          "en": "Fits through 1-inch gaps with no squeezing; immune to grab and prone.",
          "ru": "Проходит через щели от 1 дюйма без протискивания; нельзя схватить или сбить с ног."
        }
      }
    ]
  },
  {
    "id": "blood-creature-f",
    "name": {
      "en": "Blood Creature F",
      "ru": "Кровяное существо F"
    },
    "category": "monster",
    "family": "blood creature",
    "source": {
      "book": "ref",
      "page": 49
    },
    "size": "large",
    "power": 11,
    "stamina": 55,
    "speed": {
      "walk": 7
    },
    "stats": {
      "agility": 3,
      "mind": 0,
      "strength": 2
    },
    "reactions": 2,
    "artDirection": "Spidery tall form, five thin limbs and jagged exposed teeth.",
    "actions": [
      {
        "id": "claws",
        "name": {
          "en": "Claws",
          "ru": "Когти"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 2 (up to 3 targets)",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 5,
          "text": {
            "en": "If only one target was chosen: knock prone and may immediately Bite it.",
            "ru": "Если выбрана только одна цель: сбить с ног и сразу укусить её."
          }
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 7
        },
        "effect": {
          "en": "If it inflicts wounds, add one wound and regain 1d6 Stamina.",
          "ru": "Если наносит раны, ещё одна рана цели и восстановление 1d6 Выносливости."
        },
        "rollFormula": "2d10+3"
      }
    ],
    "traits": []
  },
  {
    "id": "blood-creature-g",
    "name": {
      "en": "Blood Creature G",
      "ru": "Кровяное существо G"
    },
    "category": "monster",
    "family": "blood creature",
    "source": {
      "book": "ref",
      "page": 49
    },
    "size": "medium",
    "power": 14,
    "stamina": 70,
    "speed": {
      "walk": 6,
      "swim": 6
    },
    "stats": {
      "agility": 3,
      "mind": 2,
      "strength": 2
    },
    "reactions": 2,
    "artDirection": "Humanoid surge of liquid blood, forming blades from its arms.",
    "actions": [
      {
        "id": "blade",
        "name": {
          "en": "Blade",
          "ru": "Лезвие"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 2",
        "tier2": {
          "amount": 6
        },
        "tier3": {
          "amount": 12
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "stab-stab",
        "name": {
          "en": "Stab Stab",
          "ru": "Двойной укол"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 2 (2 targets)",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 6
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "compel",
        "name": {
          "en": "Compel",
          "ru": "Подчинить"
        },
        "kind": "resist",
        "effect": {
          "en": "Human or animal within 2: Mind RR. I: enter and force one action and one maneuver, then exit to free space within 2; II: maneuver only; III: none.",
          "ru": "Человек или животное в радиусе 2: спасбросок Разума. I: вселяется, вынуждает потратить действие и манёвр и выходит в свободную клетку в радиусе 2; II: только манёвр; III: без эффекта."
        },
        "timing": "maneuver",
        "resources": {
          "perTurn": 1
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Extra Action",
          "ru": "Дополнительное действие"
        },
        "effect": {
          "en": "One extra action or maneuver per combat turn.",
          "ru": "Дополнительное действие или манёвр за боевой ход."
        }
      },
      {
        "name": {
          "en": "Malleable",
          "ru": "Текучесть"
        },
        "effect": {
          "en": "Fits through 1-inch gaps with no squeezing; immune to grab and prone.",
          "ru": "Проходит через щели от 1 дюйма без протискивания; нельзя схватить или сбить с ног."
        }
      }
    ]
  },
  {
    "id": "blood-creature-h",
    "name": {
      "en": "Blood Creature H",
      "ru": "Кровяное существо H"
    },
    "category": "monster",
    "family": "blood creature",
    "source": {
      "book": "ref",
      "page": 50
    },
    "size": "holy-shit",
    "power": 24,
    "stamina": 120,
    "speed": {
      "walk": 2
    },
    "stats": {
      "agility": -5,
      "mind": 5,
      "strength": 5
    },
    "reactions": 4,
    "artDirection": "Huge half-submerged skull with trailing threads of flesh spread as a web.",
    "actions": [
      {
        "id": "flesh-web",
        "name": {
          "en": "Flesh Web",
          "ru": "Паутина из плоти"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 10 (3 targets)",
        "tier2": {
          "amount": 4,
          "piercing": true
        },
        "tier3": {
          "amount": 6,
          "piercing": true,
          "text": {
            "en": "Grab (no limit); each grabbed creature takes 1d6 piercing damage at the start of this monster’s turn.",
            "ru": "Захват без лимита целей; каждая получает 1d6 пробивающего урона в начале хода существа."
          }
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "compel",
        "name": {
          "en": "Compel",
          "ru": "Подчинить"
        },
        "kind": "resist",
        "effect": {
          "en": "One creature within 20: Mind RR. I: vertical slide 10; II: slide 5; III: none.",
          "ru": "Одна цель в радиусе 20: спасбросок Разума. I: вертикальный сдвиг 10; II: сдвиг 5; III: без эффекта."
        },
        "timing": "maneuver"
      },
      {
        "id": "blood-spout",
        "name": {
          "en": "Blood Spout",
          "ru": "Фонтан крови"
        },
        "kind": "resist",
        "effect": {
          "en": "Enemies within 10: Strength RR, bane if grabbed. I: weakened and vulnerable; II: weakened; III: none.",
          "ru": "Враги в радиусе 10: спасбросок Силы, с помехой у захваченных. I: ослабление и уязвимость; II: ослабление; III: без эффекта."
        },
        "timing": "action",
        "resources": {
          "perDay": 3,
          "perTurn": 1
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Extra Action",
          "ru": "Дополнительное действие"
        },
        "effect": {
          "en": "One extra action or maneuver per combat turn.",
          "ru": "Дополнительное действие или манёвр за боевой ход."
        }
      },
      {
        "name": {
          "en": "Flesh Web",
          "ru": "Паутина из плоти"
        },
        "effect": {
          "en": "Web covers radius 10; moving more than 3 squares into it on a turn permits an opportunity attack.",
          "ru": "Паутина в радиусе 10; движение вглубь более чем на 3 клетки за ход провоцирует атаку."
        }
      }
    ],
    "descriptionPage": 49
  },
  {
    "id": "demon-a",
    "name": {
      "en": "Demon A",
      "ru": "Демон A"
    },
    "category": "monster",
    "family": "demon",
    "source": {
      "book": "ref",
      "page": 52
    },
    "size": "tiny",
    "power": 2,
    "stamina": 10,
    "speed": {
      "walk": 5,
      "fly": 5
    },
    "stats": {
      "agility": 2,
      "mind": -4,
      "strength": -5
    },
    "artDirection": "Small amorphous dark smoke with isolated ember eyes.",
    "actions": [
      {
        "id": "choke",
        "name": {
          "en": "Choke",
          "ru": "Удушение"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 2,
          "piercing": true
        },
        "tier3": {
          "amount": 4,
          "piercing": true
        },
        "rollFormula": "2d10+2"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Demonic Gaze",
          "ru": "Демонический взгляд"
        },
        "effect": {
          "en": "While in dim light or darkness, enemies within 3 suffer a bane on attacks.",
          "ru": "В сумерках и темноте враги в радиусе 3 получают помеху к атакам."
        }
      },
      {
        "name": {
          "en": "No Prone",
          "ru": "Нельзя сбить с ног"
        },
        "effect": {
          "en": "Immune to prone.",
          "ru": "Иммунитет к сбиванию с ног."
        }
      },
      {
        "name": {
          "en": "Shadow Corruption",
          "ru": "Порча тени"
        },
        "effect": {
          "en": "An enemy sharing its space suffers bane on all tests and 1 piercing damage at each start of its turns.",
          "ru": "Враг в его клетке получает помеху на все проверки и 1 пробивающего урона в начале каждого своего хода."
        }
      }
    ]
  },
  {
    "id": "demon-b",
    "name": {
      "en": "Demon B",
      "ru": "Демон B"
    },
    "category": "monster",
    "family": "demon",
    "source": {
      "book": "ref",
      "page": 52
    },
    "size": "medium",
    "power": 4,
    "stamina": 20,
    "speed": {
      "walk": 6,
      "climb": 6
    },
    "stats": {
      "agility": 1,
      "mind": 2,
      "strength": 2
    },
    "artDirection": "Upright stretched human shadow with empty silhouette and glaring eyes.",
    "actions": [
      {
        "id": "claw",
        "name": {
          "en": "Claw",
          "ru": "Коготь"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "pure-terror",
        "name": {
          "en": "Pure Terror",
          "ru": "Чистый ужас"
        },
        "kind": "resist",
        "effect": {
          "en": "One creature within 3: Mind RR. I: use reaction for immediate Flee along demon’s path; II: fall prone or drop both held items (demon chooses); III: none.",
          "ru": "Цель в радиусе 3: спасбросок Разума. I: реакцией немедленно отступает по выбранному демоном пути; II: падает или роняет предметы из обеих рук (решает демон); III: без эффекта."
        },
        "timing": "action"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Demonic Gaze",
          "ru": "Демонический взгляд"
        },
        "effect": {
          "en": "While in dim light or darkness, enemies within 3 suffer a bane on attacks.",
          "ru": "В сумерках и темноте враги в радиусе 3 получают помеху к атакам."
        }
      }
    ]
  },
  {
    "id": "demon-c",
    "name": {
      "en": "Demon C",
      "ru": "Демон C"
    },
    "category": "monster",
    "family": "demon",
    "source": {
      "book": "ref",
      "page": 53
    },
    "size": "medium",
    "power": 6,
    "stamina": 30,
    "speed": {
      "walk": 6,
      "fly": 6
    },
    "stats": {
      "agility": 2,
      "mind": -3,
      "strength": 0
    },
    "artDirection": "Bat-shaped plume of darkness, eyes dotting the wings and body.",
    "actions": [
      {
        "id": "claw",
        "name": {
          "en": "Claw",
          "ru": "Коготь"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 6
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "necrospit",
        "name": {
          "en": "Necrospit",
          "ru": "Мёртвый плевок"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "ranged 10",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "dark-dread",
        "name": {
          "en": "Dark Dread",
          "ru": "Мрак ужаса"
        },
        "kind": "fixed",
        "effect": {
          "en": "Magical darkness in cube 10 within 1 until end of dungeon turn; only magical light penetrates.",
          "ru": "Магическая тьма в кубе 10 в пределах 1 клетки до конца хода подземелья; пробивается только магическим светом."
        },
        "timing": "maneuver",
        "resources": {
          "perDay": 1
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Demonic Gaze",
          "ru": "Демонический взгляд"
        },
        "effect": {
          "en": "While in dim light or darkness, enemies within 3 suffer a bane on attacks.",
          "ru": "В сумерках и темноте враги в радиусе 3 получают помеху к атакам."
        }
      },
      {
        "name": {
          "en": "Wounding Shadow",
          "ru": "Ранящая тень"
        },
        "effect": {
          "en": "When dealing damage to a target in darkness, +2 damage.",
          "ru": "+2 урона по цели в темноте."
        }
      }
    ]
  },
  {
    "id": "demon-d",
    "name": {
      "en": "Demon D",
      "ru": "Демон D"
    },
    "category": "monster",
    "family": "demon",
    "source": {
      "book": "ref",
      "page": 53
    },
    "size": "large",
    "power": 8,
    "stamina": 40,
    "speed": {
      "walk": 4
    },
    "stats": {
      "agility": 1,
      "mind": 2,
      "strength": 1
    },
    "artDirection": "Flat ground-level void with peering eyes and curling rim tentacles.",
    "actions": [
      {
        "id": "tentacle",
        "name": {
          "en": "Tentacle",
          "ru": "Щупальце"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 2",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 8,
          "text": {
            "en": "May pull target into its body and grab.",
            "ru": "Может втянуть цель в себя и захватить."
          }
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "hurl-dark",
        "name": {
          "en": "Hurl Dark",
          "ru": "Бросить тьму"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "ranged 10",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 7
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "move-under",
        "name": {
          "en": "Move Under Prey",
          "ru": "Подползти под добычу"
        },
        "kind": "resist",
        "effect": {
          "en": "May share any creature's space. Creature starting turn there rolls Agility RR: I: grabbed as by Hole Pull; II: may shift 1 and takes 2 piercing damage; III: none.",
          "ru": "Может делить клетку с любым существом. Начинающий ход в ней делает спасбросок Ловкости: I: втянут и схвачен как щупальцем; II: может шагнуть на 1 и получает 2 пробивающего урона; III: без эффекта."
        },
        "timing": "trigger"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Demonic Gaze",
          "ru": "Демонический взгляд"
        },
        "effect": {
          "en": "While in dim light or darkness, enemies within 3 suffer a bane on attacks.",
          "ru": "В сумерках и темноте враги в радиусе 3 получают помеху к атакам."
        }
      },
      {
        "name": {
          "en": "Hole Pull",
          "ru": "Затягивание в пустоту"
        },
        "effect": {
          "en": "Unlimited grabbed creatures; 1d10 piercing damage at start of demon's turns; no targeting except demon, cannot be targeted. Escape Grab uses Mind.",
          "ru": "Неограниченный захват; 1d10 пробивающего урона в начале хода демона. Цель может целиться только в демона, по ней целиться нельзя. Выход из захвата проверяется Разумом."
        }
      }
    ]
  },
  {
    "id": "demon-e",
    "name": {
      "en": "Demon E",
      "ru": "Демон E"
    },
    "category": "monster",
    "family": "demon",
    "source": {
      "book": "ref",
      "page": 54
    },
    "size": "huge",
    "power": 12,
    "stamina": 60,
    "speed": {
      "walk": 7
    },
    "stats": {
      "agility": 3,
      "mind": 1,
      "strength": 1
    },
    "reactions": 2,
    "artDirection": "Segmented shadow worm with opposed grasping jaws and curved tail.",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 1",
        "tier2": {
          "amount": 6
        },
        "tier3": {
          "amount": 10
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "tail",
        "name": {
          "en": "Tail",
          "ru": "Хвост"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 2 (2 targets)",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 6
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "shadow-form",
        "name": {
          "en": "Shadow Form",
          "ru": "Теневая форма"
        },
        "kind": "resist",
        "effect": {
          "en": "Pass through and occupy anything. Enemy starting its turn inside or first entering its space that turn rolls Strength RR: I: 6 piercing damage; II: 3 piercing; III: none.",
          "ru": "Проходит через любые существа, предметы и преграды. Враг при начале хода или первом входе в его клетку за ход делает спасбросок Силы: I: 6 пробивающего урона; II: 3; III: без эффекта."
        },
        "timing": "trigger"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Demonic Gaze",
          "ru": "Демонический взгляд"
        },
        "effect": {
          "en": "While in dim light or darkness, enemies within 3 suffer a bane on attacks.",
          "ru": "В сумерках и темноте враги в радиусе 3 получают помеху к атакам."
        }
      }
    ]
  },
  {
    "id": "demon-f",
    "name": {
      "en": "Demon F",
      "ru": "Демон F"
    },
    "category": "monster",
    "family": "demon",
    "source": {
      "book": "ref",
      "page": 54
    },
    "size": "medium",
    "power": 18,
    "stamina": 90,
    "speed": {
      "walk": 5,
      "climb": 5
    },
    "stats": {
      "agility": 2,
      "mind": 4,
      "strength": 2
    },
    "reactions": 3,
    "artDirection": "Hooded four-armed humanoid, shadow portal in chest.",
    "actions": [
      {
        "id": "slam",
        "name": {
          "en": "Slam",
          "ru": "Удар"
        },
        "kind": "attack",
        "modifier": 4,
        "range": "melee 1",
        "tier2": {
          "amount": 8
        },
        "tier3": {
          "amount": 14,
          "text": {
            "en": "Target emits magical darkness in aura 3 through dungeon turn; only magical light penetrates.",
            "ru": "Цель испускает магическую тьму в ауре 3 до конца хода подземелья; пробивается только магическим светом."
          }
        },
        "rollFormula": "2d10+4"
      },
      {
        "id": "hurl-dark",
        "name": {
          "en": "Hurl Dark",
          "ru": "Бросить тьму"
        },
        "kind": "attack",
        "modifier": 4,
        "range": "ranged 10",
        "tier2": {
          "amount": 7
        },
        "tier3": {
          "amount": 13,
          "text": {
            "en": "Target emits magical darkness in aura 3 through dungeon turn; only magical light penetrates.",
            "ru": "Цель испускает магическую тьму в ауре 3 до конца хода подземелья; пробивается только магическим светом."
          }
        },
        "rollFormula": "2d10+4"
      },
      {
        "id": "summon",
        "name": {
          "en": "Summon Demon",
          "ru": "Призвать демонов"
        },
        "kind": "fixed",
        "effect": {
          "en": "Summon 1d6 Demon A within 3.",
          "ru": "Призывает 1d6 демонов A в радиусе 3."
        },
        "timing": "action",
        "resources": {
          "perDay": 1
        },
        "rollFormula": "1d6"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Demonic Gaze",
          "ru": "Демонический взгляд"
        },
        "effect": {
          "en": "While in dim light or darkness, enemies within 3 suffer a bane on attacks.",
          "ru": "В сумерках и темноте враги в радиусе 3 получают помеху к атакам."
        }
      }
    ]
  },
  {
    "id": "demon-g",
    "name": {
      "en": "Demon G",
      "ru": "Демон G"
    },
    "category": "monster",
    "family": "demon",
    "source": {
      "book": "ref",
      "page": 55
    },
    "size": "large",
    "power": 21,
    "stamina": 105,
    "speed": {
      "walk": 5,
      "climb": 5
    },
    "stats": {
      "agility": 2,
      "mind": 5,
      "strength": 5
    },
    "reactions": 4,
    "artDirection": "Octopus-like shadow with tentacles hardening into long black blades.",
    "actions": [
      {
        "id": "blade",
        "name": {
          "en": "Blade",
          "ru": "Лезвие"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 3",
        "tier2": {
          "amount": 9
        },
        "tier3": {
          "amount": 16,
          "text": {
            "en": "Grab if Medium or smaller; no cap on targets.",
            "ru": "Захват средней или меньшей цели, без лимита целей."
          }
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "double-blade",
        "name": {
          "en": "Double Blade",
          "ru": "Двойное лезвие"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 3 (2 targets)",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 10,
          "text": {
            "en": "Grab if Medium or smaller; no cap on targets.",
            "ru": "Захват средней или меньшей цели, без лимита целей."
          }
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "blade-grip",
        "name": {
          "en": "Blade Grip",
          "ru": "Захват лезвием"
        },
        "kind": "fixed",
        "effect": {
          "en": "5 piercing damage to all creatures grabbed by the blades.",
          "ru": "5 пробивающего урона всем целям, захваченным лезвиями."
        },
        "timing": "maneuver"
      },
      {
        "id": "summon",
        "name": {
          "en": "Summon Demon",
          "ru": "Призвать демона"
        },
        "kind": "fixed",
        "effect": {
          "en": "If within 3 squares of ground, summon Demon D on ground within 3.",
          "ru": "В пределах 3 клеток от земли призывает демона D на землю в радиусе 3."
        },
        "timing": "action",
        "resources": {
          "perDay": 1
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Demonic Gaze",
          "ru": "Демонический взгляд"
        },
        "effect": {
          "en": "While in dim light or darkness, enemies within 3 suffer a bane on attacks.",
          "ru": "В сумерках и темноте враги в радиусе 3 получают помеху к атакам."
        }
      },
      {
        "name": {
          "en": "Extra Action",
          "ru": "Дополнительное действие"
        },
        "effect": {
          "en": "One extra action or maneuver per combat turn.",
          "ru": "Дополнительное действие или манёвр за боевой ход."
        }
      }
    ]
  },
  {
    "id": "demon-h",
    "name": {
      "en": "Demon H",
      "ru": "Демон H"
    },
    "category": "monster",
    "family": "demon",
    "source": {
      "book": "ref",
      "page": 55
    },
    "size": "holy-shit",
    "power": 26,
    "stamina": 130,
    "speed": {
      "walk": 7,
      "fly": 7
    },
    "stats": {
      "agility": 4,
      "mind": 5,
      "strength": 2
    },
    "reactions": 4,
    "artDirection": "Immense shapeless black vapor, suggestion of an emerging duplicate figure.",
    "actions": [
      {
        "id": "choke",
        "name": {
          "en": "Choke",
          "ru": "Удушение"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 1",
        "tier2": {
          "amount": 10,
          "piercing": true
        },
        "tier3": {
          "amount": 20,
          "piercing": true
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "hurl-dark",
        "name": {
          "en": "Hurl Dark",
          "ru": "Бросить тьму"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "ranged 10",
        "tier2": {
          "amount": 10
        },
        "tier3": {
          "amount": 18
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "shadow-echo",
        "name": {
          "en": "Shadow Echo",
          "ru": "Эхо тени"
        },
        "kind": "resist",
        "effect": {
          "en": "Non-demon within 1: Strength RR. I: clone with same stats, demon type, this action, unarmed strikes 5/10 damage; II: 1d10 piercing; III: none. Kill original and all copies to end it.",
          "ru": "Не-демон в радиусе 1: спасбросок Силы. I: клон с теми же параметрами, типом демон, этим действием и безоружным уроном 5/10; II: 1d10 пробивающего урона; III: без эффекта. Для окончательной гибели уничтожить оригинал и все копии."
        },
        "timing": "action",
        "resources": {
          "perTurn": 1
        }
      },
      {
        "id": "shadow-form",
        "name": {
          "en": "Shadow Form",
          "ru": "Теневая форма"
        },
        "kind": "resist",
        "effect": {
          "en": "Pass through and occupy anything. Enemy starting a turn inside or first entering that turn: Strength RR. I: 10 piercing; II: 5 piercing; III: none.",
          "ru": "Проходит через любые существа, предметы и преграды. Враг при начале хода внутри или первом входе за ход делает спасбросок Силы: I: 10 пробивающего урона; II: 5; III: без эффекта."
        },
        "timing": "trigger"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Demonic Gaze",
          "ru": "Демонический взгляд"
        },
        "effect": {
          "en": "While in dim light or darkness, enemies within 3 suffer a bane on attacks.",
          "ru": "В сумерках и темноте враги в радиусе 3 получают помеху к атакам."
        }
      },
      {
        "name": {
          "en": "Extra Action",
          "ru": "Дополнительное действие"
        },
        "effect": {
          "en": "One extra action or maneuver per combat turn.",
          "ru": "Дополнительное действие или манёвр за боевой ход."
        }
      },
      {
        "name": {
          "en": "No Prone",
          "ru": "Нельзя сбить с ног"
        },
        "effect": {
          "en": "Immune to prone.",
          "ru": "Иммунитет к сбиванию с ног."
        }
      },
      {
        "name": {
          "en": "Unkillable",
          "ru": "Неубиваемый"
        },
        "effect": {
          "en": "If any clone survives its death, reforms at full Stamina within 1 mile (Ref decides).",
          "ru": "Если после его гибели жив хотя бы один клон, восстанавливается с полной Выносливостью в пределах мили (место выбирает мастер)."
        }
      }
    ]
  },
  {
    "id": "plant-a",
    "name": {
      "en": "Plant A",
      "ru": "Растение A"
    },
    "category": "monster",
    "family": "plant",
    "source": {
      "book": "ref",
      "page": 59
    },
    "size": "small",
    "power": 1,
    "stamina": 5,
    "speed": {
      "walk": 4,
      "burrow": 6
    },
    "stats": {
      "agility": 2,
      "mind": -5,
      "strength": -3
    },
    "artDirection": "Walking tuber with looping blood-sucking roots.",
    "actions": [
      {
        "id": "root",
        "name": {
          "en": "Root",
          "ru": "Корень"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 3
        },
        "effect": {
          "en": "Damage to a target with 0 AD: +1.",
          "ru": "При уроне по цели с защитой 0: +1 урона."
        },
        "rollFormula": "2d10+2"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Surprise Attack",
          "ru": "Внезапная атака"
        },
        "effect": {
          "en": "Against surprised creatures or while hidden from target, attacks have double edge and deal +2 damage.",
          "ru": "По застигнутой врасплох цели или из укрытия: двойное преимущество и +2 урона."
        }
      }
    ]
  },
  {
    "id": "plant-b",
    "name": {
      "en": "Plant B",
      "ru": "Растение B"
    },
    "category": "monster",
    "family": "plant",
    "source": {
      "book": "ref",
      "page": 59
    },
    "size": "medium",
    "power": 4,
    "stamina": 20,
    "speed": {
      "walk": 5,
      "climb": 6,
      "climbUnrestricted": true
    },
    "stats": {
      "agility": 2,
      "mind": -3,
      "strength": -2
    },
    "artDirection": "Coiled thorny vine tangle with bulbous toxic berries.",
    "actions": [
      {
        "id": "vine",
        "name": {
          "en": "Vine",
          "ru": "Лоза"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 2",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "berry-bomb",
        "name": {
          "en": "Berry Bomb",
          "ru": "Ягодная бомба"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "ranged 5",
        "tier2": {
          "amount": 2,
          "piercing": true
        },
        "tier3": {
          "amount": 4,
          "piercing": true
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "big-berry-bomb",
        "name": {
          "en": "Big Berry Bomb",
          "ru": "Большая ягодная бомба"
        },
        "kind": "resist",
        "effect": {
          "en": "Hurl within 5, cube 2; non-plants roll Strength RR: I: 4 piercing damage; II: 2 piercing; III: none.",
          "ru": "Бросок в пределах 5, куб 2; не-растения делают спасбросок Силы: I: 4 пробивающего урона; II: 2; III: без эффекта."
        },
        "timing": "action",
        "resources": {
          "perDay": 1
        }
      }
    ],
    "traits": []
  },
  {
    "id": "plant-c",
    "name": {
      "en": "Plant C",
      "ru": "Растение C"
    },
    "category": "monster",
    "family": "plant",
    "source": {
      "book": "ref",
      "page": 59
    },
    "size": "medium",
    "power": 6,
    "stamina": 30,
    "speed": {
      "walk": 5
    },
    "stats": {
      "agility": 2,
      "mind": -1,
      "strength": 0
    },
    "artDirection": "Rotting spiny fruit in fungal pustules and a ring of spores.",
    "actions": [
      {
        "id": "spike",
        "name": {
          "en": "Spike",
          "ru": "Шип"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1 / ranged 10",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "fruit-slam",
        "name": {
          "en": "Fruit Slam",
          "ru": "Удар плодом"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 6
        },
        "effect": {
          "en": "On hit may take 2 damage to trigger Poison Bloom.",
          "ru": "При попадании может получить 2 урона, чтобы вызвать выброс яда."
        },
        "rollFormula": "2d10+2"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Poison Bloom",
          "ru": "Выброс яда"
        },
        "effect": {
          "en": "When damaged, non-plants within 1 take 2 piercing damage.",
          "ru": "Получив урон, наносит всем не-растениям в радиусе 1 по 2 пробивающего урона."
        }
      }
    ]
  },
  {
    "id": "plant-d",
    "name": {
      "en": "Plant D",
      "ru": "Растение D"
    },
    "category": "monster",
    "family": "plant",
    "source": {
      "book": "ref",
      "page": 59
    },
    "size": "large",
    "power": 9,
    "stamina": 45,
    "speed": {
      "walk": 5
    },
    "stats": {
      "agility": -1,
      "mind": -1,
      "strength": 2
    },
    "artDirection": "Huge spider-shaped mound of pond scum with heavy legs and acid holes.",
    "actions": [
      {
        "id": "leg",
        "name": {
          "en": "Leg",
          "ru": "Лапа"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 8,
          "text": {
            "en": "Prone until plant dies or is no longer adjacent.",
            "ru": "Сбит с ног, пока растение не погибнет или не перестанет быть рядом."
          }
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "acid",
        "name": {
          "en": "Acid",
          "ru": "Кислота"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "ranged 5",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 7
        },
        "effect": {
          "en": "Against a target pinned by Leg: +3 damage, no adjacent-target bane.",
          "ru": "По цели, прижатой лапой: +3 урона, без помехи за соседство."
        },
        "rollFormula": "2d10+2"
      }
    ],
    "traits": []
  },
  {
    "id": "plant-e",
    "name": {
      "en": "Plant E",
      "ru": "Растение E"
    },
    "category": "monster",
    "family": "plant",
    "source": {
      "book": "ref",
      "page": 60
    },
    "size": "large",
    "power": 13,
    "stamina": 65,
    "speed": {
      "walk": 3,
      "fly": 6
    },
    "stats": {
      "agility": 3,
      "mind": 0,
      "strength": 2
    },
    "reactions": 2,
    "artDirection": "Airborne giant bloom with cutting petal wings and thorn vines hanging below.",
    "actions": [
      {
        "id": "wings",
        "name": {
          "en": "Wings",
          "ru": "Крылья"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 1 (2 targets)",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 6
        },
        "crit": {
          "text": {
            "en": "Critical hit removes a limb; roll on the Characters Dismember table.",
            "ru": "При критическом попадании отрывает конечность: бросок по таблице увечий из книги персонажей."
          },
          "minimumRaw": 19
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "vines",
        "name": {
          "en": "Vines",
          "ru": "Лозы"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 3",
        "tier2": {
          "amount": 6
        },
        "tier3": {
          "amount": 11
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "vine-bombing",
        "name": {
          "en": "Vine Bombing",
          "ru": "Налёт с лозами"
        },
        "kind": "fixed",
        "effect": {
          "en": "Fly up to fly speed with no opportunity attacks. One Vines attack against each creature within 3 at any point in the move.",
          "ru": "Пролетает до скорости полёта без провоцирования атак. Атака лозами по каждому существу, побывавшему в радиусе 3."
        },
        "timing": "action",
        "resources": {
          "perDay": 2
        }
      }
    ],
    "traits": []
  },
  {
    "id": "plant-f",
    "name": {
      "en": "Plant F",
      "ru": "Растение F"
    },
    "category": "monster",
    "family": "plant",
    "source": {
      "book": "ref",
      "page": 60
    },
    "size": "huge",
    "power": 16,
    "stamina": 80,
    "speed": {
      "walk": 4
    },
    "stats": {
      "agility": -1,
      "mind": 3,
      "strength": 4
    },
    "reactions": 3,
    "artDirection": "Gnarled animated tree with broken branches, jagged ends and tangled roots.",
    "actions": [
      {
        "id": "branch",
        "name": {
          "en": "Branch",
          "ru": "Ветка"
        },
        "kind": "attack",
        "modifier": 4,
        "range": "melee 1",
        "tier2": {
          "amount": 7
        },
        "tier3": {
          "amount": 13,
          "text": {
            "en": "Grab (no limit); target moves with it if force-moved and takes 1d6 piercing at start of plant turns.",
            "ru": "Захват без лимита целей. Цель перемещается вместе с ним при принудительном движении и получает 1d6 пробивающего урона в начале хода растения."
          }
        },
        "rollFormula": "2d10+4"
      },
      {
        "id": "corpse",
        "name": {
          "en": "Corpse",
          "ru": "Бросить тело"
        },
        "kind": "attack",
        "modifier": 4,
        "range": "ranged 10",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 10
        },
        "effect": {
          "en": "May throw a grabbed creature; both that creature and the target take the attack damage, then the grab ends.",
          "ru": "Может бросить захваченное существо вместо тела: урон получают и оно, и цель; захват прекращается."
        },
        "rollFormula": "2d10+4"
      },
      {
        "id": "grow-over-here",
        "name": {
          "en": "Grow-ver Here",
          "ru": "Прорасти в другом месте"
        },
        "kind": "fixed",
        "effect": {
          "en": "Vanish underground and reappear in an unoccupied space within 10, carrying grabbed creatures.",
          "ru": "Уходит под землю и появляется в свободной клетке в радиусе 10 вместе с захваченными целями."
        },
        "timing": "maneuver",
        "resources": {
          "perDay": 3
        }
      }
    ],
    "traits": [],
    "sourceCaveat": "Impale body omits tier number; 17+ damage cell alone bears the Impale marker."
  },
  {
    "id": "plant-g",
    "name": {
      "en": "Plant G",
      "ru": "Растение G"
    },
    "category": "monster",
    "family": "plant",
    "source": {
      "book": "ref",
      "page": 61
    },
    "size": "huge",
    "power": 22,
    "stamina": 110,
    "speed": {
      "walk": 3
    },
    "stats": {
      "agility": -2,
      "mind": 3,
      "strength": 5
    },
    "reactions": 4,
    "artDirection": "Elephant-sized multiheaded flytrap with long curling vine arms and an acid sack.",
    "actions": [
      {
        "id": "vine",
        "name": {
          "en": "Vine",
          "ru": "Лоза"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 8",
        "tier2": {
          "amount": 9,
          "text": {
            "en": "May slide target up to 4.",
            "ru": "Может сдвинуть цель до 4 клеток."
          }
        },
        "tier3": {
          "amount": 17,
          "text": {
            "en": "May slide target up to 8.",
            "ru": "Может сдвинуть цель до 8 клеток."
          }
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 0",
        "tier2": {
          "amount": 9
        },
        "tier3": {
          "amount": 17,
          "text": {
            "en": "Swallowed: speed 0, bane on all tests, 1d10 damage at start of plant turns, no line of effect to or from outside. On plant's death target chooses free square within 1.",
            "ru": "Проглочен: скорость 0, помеха к проверкам, 1d10 урона в начале хода растения, нет линии воздействия наружу и обратно. При гибели растения цель выбирает свободную клетку в радиусе 1."
          }
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "weakening-belch",
        "name": {
          "en": "Weakening Belch",
          "ru": "Ослабляющие споры"
        },
        "kind": "resist",
        "effect": {
          "en": "Non-plants within 5: Strength RR. I: 20 piercing damage and weakened; II: 10 piercing; III: none.",
          "ru": "Не-растения в радиусе 5: спасбросок Силы. I: 20 пробивающего урона и ослабление; II: 10 пробивающего урона; III: без эффекта."
        },
        "timing": "action",
        "resources": {
          "perDay": 1
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Extra Action",
          "ru": "Дополнительное действие"
        },
        "effect": {
          "en": "One extra action or maneuver per combat turn.",
          "ru": "Дополнительное действие или манёвр за боевой ход."
        }
      }
    ]
  },
  {
    "id": "plant-h",
    "name": {
      "en": "Plant H",
      "ru": "Растение H"
    },
    "category": "monster",
    "family": "plant",
    "source": {
      "book": "ref",
      "page": 61
    },
    "size": "holy-shit",
    "power": 27,
    "stamina": 135,
    "speed": {
      "walk": 7,
      "burrow": 7
    },
    "stats": {
      "agility": 0,
      "mind": 3,
      "strength": 5
    },
    "reactions": 4,
    "artDirection": "Enormous burrowing worm whose mouth opens like a corpse lily.",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 1",
        "tier2": {
          "amount": 11
        },
        "tier3": {
          "amount": 20
        },
        "effect": {
          "en": "Killed target and mundane gear destroyed; magic gear recoverable inside.",
          "ru": "Убитая цель и немагические вещи уничтожаются; магические можно достать изнутри."
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "tail",
        "name": {
          "en": "Tail",
          "ru": "Хвост"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 5 (2 targets)",
        "tier2": {
          "amount": 6
        },
        "tier3": {
          "amount": 10,
          "text": {
            "en": "Knocked prone.",
            "ru": "Сбиты с ног."
          }
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "poison-bloom",
        "name": {
          "en": "Poison Bloom",
          "ru": "Выброс яда"
        },
        "kind": "fixed",
        "effect": {
          "en": "When an attacker within 5 misses this plant, it may weaken that creature.",
          "ru": "Когда нападающий в радиусе 5 промахивается по растению, оно может ослабить его."
        },
        "timing": "reaction"
      },
      {
        "id": "vomit-bones",
        "name": {
          "en": "Vomit Bones",
          "ru": "Выплюнуть кости"
        },
        "kind": "resist",
        "effect": {
          "en": "Cube 5 within 1: Agility RR. I: 27 damage; II: 13; III: none.",
          "ru": "Куб 5 в пределах 1 клетки: спасбросок Ловкости. I: 27 урона; II: 13; III: без эффекта."
        },
        "timing": "action",
        "resources": {
          "perDay": 3
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Extra Action",
          "ru": "Дополнительное действие"
        },
        "effect": {
          "en": "One extra action or maneuver per combat turn.",
          "ru": "Дополнительное действие или манёвр за боевой ход."
        }
      }
    ]
  },
  {
    "id": "undead-a",
    "name": {
      "en": "Undead A",
      "ru": "Нежить A"
    },
    "category": "monster",
    "family": "undead",
    "source": {
      "book": "ref",
      "page": 64
    },
    "size": "medium",
    "power": 2,
    "stamina": 10,
    "speed": {
      "walk": 5
    },
    "stats": {
      "agility": 1,
      "mind": -3,
      "strength": 2
    },
    "artDirection": "Feral doglike former human with bony spines along a low back.",
    "actions": [
      {
        "id": "claws",
        "name": {
          "en": "Claws",
          "ru": "Когти"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 4,
          "text": {
            "en": "If it damages Stamina or inflicts a wound, add a laceration until Stamina is regained. Taking both maneuver and action on a turn deals 1 piercing damage per laceration.",
            "ru": "При уроне по Выносливости или ранении оставляет рассечение до восстановления Выносливости. Действие и манёвр в один ход наносят 1 пробивающего урона за каждое рассечение."
          }
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "spine",
        "name": {
          "en": "Spine",
          "ru": "Костяной шип"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "ranged 5",
        "tier2": {
          "amount": 1
        },
        "tier3": {
          "amount": 3
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "leap",
        "name": {
          "en": "Leap",
          "ru": "Прыжок"
        },
        "kind": "fixed",
        "effect": {
          "en": "Jump a distance equal to speed.",
          "ru": "Прыжок на расстояние, равное скорости."
        },
        "timing": "maneuver"
      }
    ],
    "traits": []
  },
  {
    "id": "undead-b",
    "name": {
      "en": "Undead B",
      "ru": "Нежить B"
    },
    "category": "monster",
    "family": "undead",
    "source": {
      "book": "ref",
      "page": 64
    },
    "size": "medium",
    "power": 4,
    "stamina": 20,
    "speed": {
      "walk": 6
    },
    "stats": {
      "agility": 2,
      "mind": -2,
      "strength": 2
    },
    "artDirection": "Later, longer-spined version of undead A with large claws and decayed limbs.",
    "actions": [
      {
        "id": "claws",
        "name": {
          "en": "Claws",
          "ru": "Когти"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5
        },
        "effect": {
          "en": "If it damages Stamina or inflicts a wound, add a laceration until Stamina is regained. Taking both maneuver and action on a turn deals 1 piercing damage per laceration.",
          "ru": "При уроне по Выносливости или ранении оставляет рассечение до восстановления Выносливости. Действие и манёвр в один ход наносят 1 пробивающего урона за каждое рассечение."
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "spine",
        "name": {
          "en": "Spine",
          "ru": "Костяной шип"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "ranged 10",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 4
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "leap",
        "name": {
          "en": "Leap",
          "ru": "Прыжок"
        },
        "kind": "fixed",
        "effect": {
          "en": "Jump a distance equal to speed.",
          "ru": "Прыжок на расстояние, равное скорости."
        },
        "timing": "maneuver"
      },
      {
        "id": "spiked-counter",
        "name": {
          "en": "Spiked Counter",
          "ru": "Контрудар шипами"
        },
        "kind": "fixed",
        "effect": {
          "en": "When countering, deals 5 damage.",
          "ru": "При контратаке наносит 5 урона."
        },
        "timing": "reaction"
      }
    ],
    "traits": []
  },
  {
    "id": "undead-c",
    "name": {
      "en": "Undead C",
      "ru": "Нежить C"
    },
    "category": "monster",
    "family": "undead",
    "source": {
      "book": "ref",
      "page": 65
    },
    "size": "large",
    "power": 6,
    "stamina": 30,
    "speed": {
      "walk": 6,
      "climb": 6,
      "climbUnrestricted": true
    },
    "stats": {
      "agility": 2,
      "mind": 0,
      "strength": 2
    },
    "artDirection": "Horse-sized gray rot monster with a cluster of powerful climbing limbs.",
    "actions": [
      {
        "id": "crush",
        "name": {
          "en": "Crush",
          "ru": "Схватить"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 2",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 6,
          "text": {
            "en": "Grab if Medium or smaller; no cap on targets.",
            "ru": "Захват средней или меньшей цели, без лимита целей."
          }
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "melee 1",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 6
        },
        "effect": {
          "en": "+2 damage against a target it holds.",
          "ru": "+2 урона по удерживаемой цели."
        },
        "rollFormula": "2d10+2"
      },
      {
        "id": "squeeze",
        "name": {
          "en": "Squeeze",
          "ru": "Сдавить"
        },
        "kind": "fixed",
        "effect": {
          "en": "All creatures the undead holds take 2 piercing damage.",
          "ru": "Все удерживаемые цели получают 2 пробивающего урона."
        },
        "timing": "maneuver"
      }
    ],
    "traits": []
  },
  {
    "id": "undead-d",
    "name": {
      "en": "Undead D",
      "ru": "Нежить D"
    },
    "category": "monster",
    "family": "undead",
    "source": {
      "book": "ref",
      "page": 65
    },
    "size": "huge",
    "power": 10,
    "stamina": 50,
    "speed": {
      "walk": 5
    },
    "stats": {
      "agility": -2,
      "mind": 0,
      "strength": 3
    },
    "reactions": 2,
    "artDirection": "Mountain of skulls on gelatinous flesh with a literal flame burning inside.",
    "actions": [
      {
        "id": "claws",
        "name": {
          "en": "Claws",
          "ru": "Когти"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 2 (2 targets)",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "rend",
        "name": {
          "en": "Rend",
          "ru": "Разорвать"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 2",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 9
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "fire-beam",
        "name": {
          "en": "Fire Beam",
          "ru": "Луч огня"
        },
        "kind": "resist",
        "effect": {
          "en": "Line 10×2 within 1: Agility RR. I: 10 damage; II: 5; III: none.",
          "ru": "Линия 10×2 в пределах 1 клетки: спасбросок Ловкости. I: 10 урона; II: 5; III: без эффекта."
        },
        "timing": "action",
        "resources": {
          "perDay": 1
        }
      },
      {
        "id": "absorb",
        "name": {
          "en": "Absorb",
          "ru": "Поглотить"
        },
        "kind": "fixed",
        "effect": {
          "en": "Consume a human corpse within 2 dead within last 24 hours, destroying mundane gear; regain 10 Stamina.",
          "ru": "Поглощает тело человека, умершего за последние 24 часа, в радиусе 2. Немагические вещи уничтожаются; восстанавливает 10 Выносливости."
        },
        "timing": "maneuver"
      }
    ],
    "traits": []
  },
  {
    "id": "undead-e",
    "name": {
      "en": "Undead E",
      "ru": "Нежить E"
    },
    "category": "monster",
    "family": "undead",
    "source": {
      "book": "ref",
      "page": 66
    },
    "size": "large",
    "power": 12,
    "stamina": 60,
    "speed": {
      "walk": 4
    },
    "stats": {
      "agility": -2,
      "mind": 0,
      "strength": 3
    },
    "reactions": 2,
    "artDirection": "Lumbering broad giant with two smaller torsos fused to its back, three biting heads.",
    "actions": [
      {
        "id": "fist",
        "name": {
          "en": "Fist",
          "ru": "Кулак"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 1 (2 targets)",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5,
          "text": {
            "en": "Grab a Medium or smaller target, maximum two held; +3 damage on melee attacks against held targets.",
            "ru": "Захват средней или меньшей цели, максимум две; +3 урона ближними атаками по удерживаемым."
          }
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "melee 1",
        "tier2": {
          "amount": 6
        },
        "tier3": {
          "amount": 10
        },
        "rollFormula": "2d10+3"
      },
      {
        "id": "bite-frenzy",
        "name": {
          "en": "Bite Frenzy",
          "ru": "Шквал укусов"
        },
        "kind": "fixed",
        "effect": {
          "en": "One Bite attack targeting every enemy within 1.",
          "ru": "Атака укусом по каждому врагу в радиусе 1."
        },
        "timing": "action",
        "resources": {
          "perDay": 1
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Horrid Gnashing",
          "ru": "Жуткий скрежет"
        },
        "effect": {
          "en": "Non-undead with Mind ≤ 1 starting a turn within 1 take a bane on tests until start of their next turn.",
          "ru": "Не-нежить с Разумом ≤ 1 при начале хода в радиусе 1 получает помеху ко всем проверкам до начала своего следующего хода."
        }
      }
    ]
  },
  {
    "id": "undead-f",
    "name": {
      "en": "Undead F",
      "ru": "Нежить F"
    },
    "category": "monster",
    "family": "undead",
    "source": {
      "book": "ref",
      "page": 66
    },
    "size": "large",
    "power": 15,
    "stamina": 75,
    "speed": {
      "walk": 4,
      "climb": 4
    },
    "stats": {
      "agility": -2,
      "mind": 1,
      "strength": 4
    },
    "reactions": 3,
    "artDirection": "Heap of ropy sinew and jagged bones, a bone shard hardening into a hand weapon.",
    "actions": [
      {
        "id": "boneshard",
        "name": {
          "en": "Boneshard",
          "ru": "Костяной осколок"
        },
        "kind": "attack",
        "modifier": 4,
        "range": "melee 2 / ranged 5",
        "tier2": {
          "amount": 7
        },
        "tier3": {
          "amount": 12
        },
        "rollFormula": "2d10+4"
      },
      {
        "id": "exploding-mote",
        "name": {
          "en": "Exploding Mote",
          "ru": "Взрывной ошмёток"
        },
        "kind": "resist",
        "effect": {
          "en": "Non-undead in cube 4 within 10: Strength RR. I: 15 damage; II: 7; III: none.",
          "ru": "Не-нежить в кубе 4 в радиусе 10: спасбросок Силы. I: 15 урона; II: 7; III: без эффекта."
        },
        "timing": "action",
        "resources": {
          "perDay": 2
        }
      },
      {
        "id": "glorp-through",
        "name": {
          "en": "Glorp Through",
          "ru": "Хлюпающий проход"
        },
        "kind": "fixed",
        "effect": {
          "en": "Move its speed without opportunity attacks or occupied-space penalty. Deals 1d6 damage to creatures crossed; if ending in an occupied space, slide its creature to a nearest free space.",
          "ru": "Движение на скорость: не провоцирует атаки, занятые клетки не замедляют. Пересечённым целям 1d6 урона; если остановился в занятой клетке, сдвинуть цель в ближайшую свободную."
        },
        "timing": "maneuver",
        "resources": {
          "perDay": 3
        },
        "rollFormula": "1d6"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Liquid Death",
          "ru": "Жидкая гибель"
        },
        "effect": {
          "en": "At 0 Stamina, explodes for 1d10 damage to each creature within 2.",
          "ru": "При Выносливости 0 взрывается, нанося 1d10 урона всем существам в радиусе 2."
        }
      }
    ]
  },
  {
    "id": "undead-g",
    "name": {
      "en": "Undead G",
      "ru": "Нежить G"
    },
    "category": "monster",
    "family": "undead",
    "source": {
      "book": "ref",
      "page": 67
    },
    "size": "medium",
    "power": 20,
    "stamina": 100,
    "speed": {
      "walk": 6,
      "fly": 6
    },
    "stats": {
      "agility": 2,
      "mind": 5,
      "strength": 5
    },
    "reactions": 4,
    "artDirection": "One floating rusted armored corpse, broken swords and a suggestion of fused souls.",
    "actions": [
      {
        "id": "rustswords",
        "name": {
          "en": "Rustswords",
          "ru": "Ржавые мечи"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 1",
        "tier2": {
          "amount": 8
        },
        "tier3": {
          "amount": 16
        },
        "effect": {
          "en": "If the target takes damage, metal armor, wielded swords and shields each lose 5 AD.",
          "ru": "Если цель понесла урон, её металлическая броня, мечи и щиты в руках теряют по 5 защиты."
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "begone",
        "name": {
          "en": "Begone",
          "ru": "Прочь"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "ranged 10",
        "tier2": {
          "amount": 8,
          "text": {
            "en": "May slide vertically 3.",
            "ru": "Может сдвинуть вертикально на 3."
          }
        },
        "tier3": {
          "amount": 14,
          "text": {
            "en": "May slide vertically 5.",
            "ru": "Может сдвинуть вертикально на 5."
          }
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "insect-breath",
        "name": {
          "en": "Insect Breath",
          "ru": "Дыхание роя"
        },
        "kind": "resist",
        "effect": {
          "en": "Enemies in cube 5 within 1: Agility RR. I: 20 damage; II: 10; III: none.",
          "ru": "Враги в кубе 5 в пределах 1 клетки: спасбросок Ловкости. I: 20 урона; II: 10; III: без эффекта."
        },
        "timing": "action",
        "resources": {
          "perDay": 3,
          "perTurn": 1
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Extra Action",
          "ru": "Дополнительное действие"
        },
        "effect": {
          "en": "One extra action or maneuver per combat turn.",
          "ru": "Дополнительное действие или манёвр за боевой ход."
        }
      },
      {
        "name": {
          "en": "Rise!",
          "ru": "Восстань!"
        },
        "effect": {
          "en": "Humans it kills rise as Undead A after 1d6 rounds.",
          "ru": "Убитые им люди через 1d6 раундов восстают как Нежить A."
        }
      }
    ]
  },
  {
    "id": "undead-h",
    "name": {
      "en": "Undead H",
      "ru": "Нежить H"
    },
    "category": "monster",
    "family": "undead",
    "source": {
      "book": "ref",
      "page": 67
    },
    "size": "huge",
    "power": 25,
    "stamina": 120,
    "speed": {
      "walk": 7
    },
    "stats": {
      "agility": 3,
      "mind": 4,
      "strength": 5
    },
    "reactions": 4,
    "artDirection": "Tower of bones, sinew, stretched skin and many mouths; spine swords emerge from hands.",
    "actions": [
      {
        "id": "spineswords",
        "name": {
          "en": "Spineswords",
          "ru": "Мечи из позвонков"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 2 / ranged 5",
        "tier2": {
          "amount": 10
        },
        "tier3": {
          "amount": 19
        },
        "effect": {
          "en": "If it damages the target, weaken it.",
          "ru": "Получившая урон цель ослабевает."
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "bites",
        "name": {
          "en": "Bites",
          "ru": "Укусы"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 1 (2 targets)",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 10
        },
        "crit": {
          "text": {
            "en": "Critical hit decapitates a Large or smaller target.",
            "ru": "Критическое попадание обезглавливает крупную или меньшую цель."
          },
          "minimumRaw": 19
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "whirlwind",
        "name": {
          "en": "Whirlwind",
          "ru": "Вихрь"
        },
        "kind": "fixed",
        "effect": {
          "en": "Move up to speed with no opportunity attacks. Every enemy passed within 2 at any point takes 1d10 damage.",
          "ru": "Движение на скорость без провоцирования атак. Каждый враг, побывавший в радиусе 2 при этом движении, получает 1d10 урона."
        },
        "timing": "action",
        "resources": {
          "perDay": 3,
          "perTurn": 1
        },
        "rollFormula": "1d10"
      },
      {
        "id": "damned-shriek",
        "name": {
          "en": "Damned Shriek",
          "ru": "Крик проклятых"
        },
        "kind": "resist",
        "effect": {
          "en": "Enemies within 5: Mind RR. I: prone and vulnerable; II: prone; III: none.",
          "ru": "Враги в радиусе 5: спасбросок Разума. I: сбиты с ног и уязвимы; II: сбиты с ног; III: без эффекта."
        },
        "timing": "maneuver",
        "resources": {
          "perDay": 2,
          "perTurn": 1
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Extra Action",
          "ru": "Дополнительное действие"
        },
        "effect": {
          "en": "One extra action or maneuver per combat turn.",
          "ru": "Дополнительное действие или манёвр за боевой ход."
        }
      }
    ],
    "sourceCaveat": "Display 120 Stamina, not 125: printed Stamina 120 and Power 25 are both retained."
  },
  {
    "id": "elemental-of-regret",
    "name": {
      "en": "Elemental of Regret",
      "ru": "Элементаль сожаления"
    },
    "category": "monster",
    "family": "elemental",
    "source": {
      "book": "ref",
      "page": 56
    },
    "size": "holy-shit",
    "power": 30,
    "stamina": 150,
    "speed": {
      "walk": 8,
      "fly": 8
    },
    "stats": {
      "agility": 4,
      "mind": 5,
      "strength": 5
    },
    "reactions": 4,
    "artDirection": "Floating constellation of huge hard-edged teardrop crystals with a hazy interior.",
    "actions": [
      {
        "id": "pierce",
        "name": {
          "en": "Pierce",
          "ru": "Пронзить"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 3 / ranged 20",
        "tier2": {
          "amount": 12
        },
        "tier3": {
          "amount": 22
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "cry",
        "name": {
          "en": "Cry",
          "ru": "Плач"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "ranged 20 (2 targets)",
        "tier2": {
          "amount": 6,
          "piercing": true
        },
        "tier3": {
          "amount": 12,
          "piercing": true
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "rain-sorrow",
        "name": {
          "en": "Rain Sorrow",
          "ru": "Дождь печали"
        },
        "kind": "resist",
        "effect": {
          "en": "Creatures in cube 5 within 20: Mind RR. I: vulnerable, weakened and prone; II: weakened; III: none.",
          "ru": "Существа в кубе 5 в радиусе 20: спасбросок Разума. I: уязвимость, ослабление и сбиты с ног; II: ослабление; III: без эффекта."
        },
        "timing": "action",
        "resources": {
          "perTurn": 1
        }
      },
      {
        "id": "strange-brain",
        "name": {
          "en": "Strange Brain",
          "ru": "Чужие воспоминания"
        },
        "kind": "resist",
        "effect": {
          "en": "Move up to speed; each creature whose space it occupies rolls Mind RR. I: cannot wield items now held through dungeon turn; II: dumps backpack contents; III: none.",
          "ru": "Перемещается на расстояние до скорости; все, чьи клетки занял, делают спасбросок Разума. I: до конца хода подземелья нельзя использовать предметы, которые сейчас в руках; II: высыпает рюкзак; III: без эффекта."
        },
        "timing": "maneuver",
        "resources": {
          "perDay": 3
        }
      },
      {
        "id": "warp-world",
        "name": {
          "en": "Warp World",
          "ru": "Искажение мира"
        },
        "kind": "resist",
        "effect": {
          "en": "Creatures within 5: Strength RR. I: 10 piercing damage and uses lowest characteristic for all tests through dungeon turn; II: 5 piercing damage; III: none.",
          "ru": "Существа в радиусе 5: спасбросок Силы. I: 10 пробивающего урона, все проверки по низшей характеристике до конца хода подземелья; II: 5 пробивающего урона; III: без эффекта."
        },
        "timing": "maneuver",
        "resources": {
          "perDay": 3
        }
      },
      {
        "id": "sorrow",
        "name": {
          "en": "Sorrow",
          "ru": "Печаль"
        },
        "kind": "fixed",
        "effect": {
          "en": "When damaged by a creature within 20, deal piercing damage back equal to half the damage received.",
          "ru": "При получении урона от существа в радиусе 20 возвращает ему половину урона как пробивающий."
        },
        "timing": "reaction",
        "resources": {
          "perRound": 1
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Two Extra Actions",
          "ru": "Два дополнительных действия"
        },
        "effect": {
          "en": "Two additional actions, two maneuvers, or one of each on its combat turn.",
          "ru": "Два дополнительных действия, два манёвра или по одному за боевой ход."
        }
      },
      {
        "name": {
          "en": "No Prone",
          "ru": "Нельзя сбить с ног"
        },
        "effect": {
          "en": "Immune to prone.",
          "ru": "Иммунитет к сбиванию с ног."
        }
      }
    ],
    "unique": true
  },
  {
    "id": "laugh-eater",
    "name": {
      "en": "Laugh Eater",
      "ru": "Пожиратель смеха"
    },
    "category": "monster",
    "family": "unique",
    "source": {
      "book": "ref",
      "page": 57
    },
    "size": "medium",
    "power": 21,
    "stamina": 105,
    "speed": {
      "walk": 5,
      "climb": 5
    },
    "stats": {
      "agility": 5,
      "mind": 3,
      "strength": 5
    },
    "reactions": 4,
    "artDirection": "Twisted former adventurer with a body-length vertical mouth bisecting the silhouette.",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 1",
        "tier2": {
          "amount": 9
        },
        "tier3": {
          "amount": 16
        },
        "crit": {
          "minimumRaw": 18,
          "text": {
            "en": "Critical result removes a limb; roll on the Characters Dismember table.",
            "ru": "При критическом попадании отрывает конечность: бросок по таблице увечий из книги персонажей."
          }
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "bite-bite",
        "name": {
          "en": "Bite Bite",
          "ru": "Двойной укус"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "melee 1 (2 targets)",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 10
        },
        "crit": {
          "minimumRaw": 18,
          "text": {
            "en": "Critical result removes a limb; roll on the Characters Dismember table.",
            "ru": "При критическом попадании отрывает конечность: бросок по таблице увечий из книги персонажей."
          }
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "power-laugh",
        "name": {
          "en": "Power Laugh",
          "ru": "Мощный хохот"
        },
        "kind": "fixed",
        "effect": {
          "en": "Cube 3 within 1: push each Large or smaller creature up to 1d6 squares, damage equal to distance pushed.",
          "ru": "Куб 3 в пределах 1 клетки: толкает каждое крупное или меньшее существо до 1d6 клеток, урон равен фактическому расстоянию."
        },
        "timing": "maneuver",
        "resources": {
          "perTurn": 1
        },
        "rollFormula": "1d6"
      },
      {
        "id": "travel",
        "name": {
          "en": "Metaphysical Travel",
          "ru": "Метафизический переход"
        },
        "kind": "fixed",
        "effect": {
          "en": "Teleport anywhere in a dungeon in which its consciousness is projected.",
          "ru": "Телепортируется в любую точку подземелья, в котором находится его проекция."
        },
        "timing": "action",
        "resources": {
          "perRest": 1
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Extra Action",
          "ru": "Дополнительное действие"
        },
        "effect": {
          "en": "One extra action or maneuver per combat turn.",
          "ru": "Дополнительное действие или манёвр за боевой ход."
        }
      },
      {
        "name": {
          "en": "Metaphysical Projection",
          "ru": "Метафизическая проекция"
        },
        "effect": {
          "en": "Projects consciousness into any dungeon to observe it.",
          "ru": "Может наблюдать любое подземелье проекцией сознания."
        }
      }
    ],
    "unique": true
  },
  {
    "id": "ring-collector",
    "name": {
      "en": "Ring Collector",
      "ru": "Собиратель колец"
    },
    "category": "monster",
    "family": "unique",
    "source": {
      "book": "ref",
      "page": 62
    },
    "size": "medium",
    "power": 20,
    "stamina": 100,
    "speed": {
      "walk": 7
    },
    "stats": {
      "agility": 4,
      "mind": 5,
      "strength": 4
    },
    "reactions": 4,
    "artDirection": "Warped powerful former advisor and ring hunter; original token could emphasize distorted fingers and the outline of a crystal prison.",
    "actions": [
      {
        "id": "kneel",
        "name": {
          "en": "Kneel",
          "ru": "На колени"
        },
        "kind": "attack",
        "modifier": 5,
        "range": "ranged 10",
        "tier2": {
          "amount": 8
        },
        "tier3": {
          "amount": 14,
          "text": {
            "en": "Knocked prone.",
            "ru": "Сбит с ног."
          }
        },
        "rollFormula": "2d10+5"
      },
      {
        "id": "sword",
        "name": {
          "en": "Sword",
          "ru": "Меч"
        },
        "kind": "attack",
        "modifier": 4,
        "range": "melee 1",
        "tier2": {
          "amount": 7
        },
        "tier3": {
          "amount": 12
        },
        "effect": {
          "en": "A creature killed by the sword explodes, dealing 1d6 damage to each creature within 1 of it.",
          "ru": "Убитая мечом цель взрывается, нанося 1d6 урона всем существам в радиусе 1 от неё."
        },
        "rollFormula": "2d10+4"
      },
      {
        "id": "punches",
        "name": {
          "en": "Punches",
          "ru": "Кулаки"
        },
        "kind": "attack",
        "modifier": 4,
        "range": "melee 1 (2 targets)",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 8
        },
        "rollFormula": "2d10+4"
      },
      {
        "id": "vanish",
        "name": {
          "en": "Vanish",
          "ru": "Исчезнуть"
        },
        "kind": "fixed",
        "effect": {
          "en": "Teleport up to 50 miles to a previously visited place, ignoring line of effect.",
          "ru": "Телепортируется в знакомое место на расстояние до 50 миль без линии воздействия."
        },
        "timing": "unspecified",
        "resources": {
          "perRest": 1
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Extra Action",
          "ru": "Дополнительное действие"
        },
        "effect": {
          "en": "One extra action or maneuver per combat turn.",
          "ru": "Дополнительное действие или манёвр за боевой ход."
        }
      },
      {
        "name": {
          "en": "Ring Sense",
          "ru": "Чутьё на кольца"
        },
        "effect": {
          "en": "Knows exact position of magic rings within 20 without line of effect.",
          "ru": "Знает точное местоположение магических колец в радиусе 20 без линии воздействия."
        }
      }
    ],
    "unique": true,
    "sourceCaveat": "Punches tier III has a dangling *; the * rule's text explicitly applies only to Kneel. No Punches prone effect inferred."
  }
];

