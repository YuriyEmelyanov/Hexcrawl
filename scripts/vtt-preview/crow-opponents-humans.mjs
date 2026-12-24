// Original compact mechanical data; Crows public playtest 3, October 2026. Not final rules.
export default [
  {
    "id": "alchemist",
    "name": {
      "en": "Alchemist",
      "ru": "Алхимик"
    },
    "category": "human",
    "family": "alchemist",
    "source": {
      "book": "ref",
      "page": 28
    },
    "size": "medium",
    "power": 3,
    "stamina": 5,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 2,
      "strength": -1
    },
    "visualBrief": "mask, goggles and flask",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 4
        }
      },
      {
        "id": "acid-vial",
        "name": {
          "en": "Acid vial",
          "ru": "Флакон кислоты"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Ranged 5",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 9
        },
        "usesInitial": 5
      },
      {
        "id": "fire-bomb",
        "name": {
          "en": "Fire bomb",
          "ru": "Огненная бомба"
        },
        "kind": "resist",
        "effect": {
          "en": "Throw up to 10 squares; 3-cube. Targets roll Agility resistance: I 10 damage; II 5; III 0.",
          "ru": "Бросок до 10 клеток; куб 3. Сопротивление Ловкостью: I 10 урона; II 5; III 0."
        },
        "resistanceStat": "agility",
        "resistanceDamage": [
          10,
          5,
          0
        ],
        "usesInitial": 1
      }
    ]
  },
  {
    "id": "archer-power-4",
    "name": {
      "en": "Archer (Power 4)",
      "ru": "Лучник (мощь 4)"
    },
    "category": "human",
    "family": "archer",
    "source": {
      "book": "ref",
      "page": 28
    },
    "size": "medium",
    "power": 4,
    "variantPower": 4,
    "stamina": 10,
    "ad": 2,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 1,
      "strength": 0
    },
    "visualBrief": "drawn bow and quiver; distinguish rank 4",
    "actions": [
      {
        "id": "shortbow",
        "name": {
          "en": "Shortbow",
          "ru": "Короткий лук"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Ranged 12",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5
        },
        "ammoInitial": 20,
        "ammoPerUse": 1
      }
    ]
  },
  {
    "id": "archer-power-7",
    "name": {
      "en": "Archer (Power 7)",
      "ru": "Лучник (мощь 7)"
    },
    "category": "human",
    "family": "archer",
    "source": {
      "book": "ref",
      "page": 28
    },
    "size": "medium",
    "power": 7,
    "variantPower": 7,
    "stamina": 25,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 1,
      "strength": 1
    },
    "visualBrief": "drawn bow and quiver; distinguish rank 7",
    "actions": [
      {
        "id": "longbow",
        "name": {
          "en": "Longbow",
          "ru": "Длинный лук"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Ranged 22",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 8
        },
        "ammoInitial": 20,
        "ammoPerUse": 1,
        "effect": {
          "en": "Ignores cover.",
          "ru": "Игнорирует укрытие."
        }
      }
    ]
  },
  {
    "id": "archer-power-10",
    "name": {
      "en": "Archer (Power 10)",
      "ru": "Лучник (мощь 10)"
    },
    "category": "human",
    "family": "archer",
    "source": {
      "book": "ref",
      "page": 29
    },
    "size": "medium",
    "power": 10,
    "variantPower": 10,
    "stamina": 40,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 3,
      "mind": 2,
      "strength": 1
    },
    "visualBrief": "drawn bow and quiver; distinguish rank 10",
    "actions": [
      {
        "id": "longbow",
        "name": {
          "en": "Longbow",
          "ru": "Длинный лук"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "Ranged 22",
        "tier2": {
          "amount": 6
        },
        "tier3": {
          "amount": 9
        },
        "ammoInitial": 20,
        "ammoPerUse": 1,
        "effect": {
          "en": "Ignores cover; may spend two arrows to select two targets.",
          "ru": "Игнорирует укрытие; можно потратить две стрелы на две цели."
        }
      }
    ]
  },
  {
    "id": "blacksmith",
    "name": {
      "en": "Blacksmith",
      "ru": "Кузнец"
    },
    "category": "human",
    "family": "blacksmith",
    "source": {
      "book": "ref",
      "page": 29
    },
    "size": "medium",
    "power": 3,
    "stamina": 5,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 0,
      "mind": 2,
      "strength": 2
    },
    "visualBrief": "leather apron and hammer",
    "actions": [
      {
        "id": "hammer",
        "name": {
          "en": "Hammer",
          "ru": "Молот"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1/Ranged 5",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5,
          "text": {
            "en": "Push Medium or smaller target 1 square.",
            "ru": "Отталкивает цель не крупнее средней на 1 клетку."
          }
        },
        "crit": {
          "text": {
            "en": "Also knocks a Medium or smaller target prone.",
            "ru": "Также сбивает с ног цель не крупнее средней."
          }
        }
      }
    ]
  },
  {
    "id": "commoner",
    "name": {
      "en": "Commoner",
      "ru": "Простолюдин"
    },
    "category": "human",
    "family": "commoner",
    "source": {
      "book": "ref",
      "page": 29
    },
    "size": "medium",
    "power": 0,
    "stamina": 5,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 0,
      "mind": 0,
      "strength": 0
    },
    "visualBrief": "plain cap and tunic",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 0,
        "range": "Melee 1",
        "tier2": {
          "amount": 1
        },
        "tier3": {
          "amount": 2
        }
      }
    ]
  },
  {
    "id": "conjurer-power-2",
    "name": {
      "en": "Conjurer (Power 2)",
      "ru": "Заклинатель (мощь 2)"
    },
    "category": "human",
    "family": "conjurer",
    "source": {
      "book": "ref",
      "page": 29
    },
    "size": "medium",
    "power": 2,
    "variantPower": 2,
    "stamina": 5,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 2,
      "strength": 0
    },
    "visualBrief": "ring motif and open book; distinguish rank 2",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 3
        }
      },
      {
        "id": "jaunt",
        "name": {
          "en": "Jaunt",
          "ru": "Прыжок"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-jaunt",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "summon-object",
        "name": {
          "en": "Summon Object",
          "ru": "Призыв предмета"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-summon-object",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "teleport-object",
        "name": {
          "en": "Teleport Object",
          "ru": "Перенос предмета"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-teleport-object",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Extended teleport",
          "ru": "Дальний перенос"
        },
        "effect": {
          "en": "Conjuration teleport moves the target up to 2 extra squares.",
          "ru": "Телепортация школы призыва переносит цель на дополнительные 2 клетки."
        }
      }
    ]
  },
  {
    "id": "conjurer-power-5",
    "name": {
      "en": "Conjurer (Power 5)",
      "ru": "Заклинатель (мощь 5)"
    },
    "category": "human",
    "family": "conjurer",
    "source": {
      "book": "ref",
      "page": 29
    },
    "size": "medium",
    "power": 5,
    "variantPower": 5,
    "stamina": 15,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 2,
      "strength": 0
    },
    "visualBrief": "ring motif and open book; distinguish rank 5",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 4
        }
      },
      {
        "id": "away",
        "name": {
          "en": "Away",
          "ru": "Прочь"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-away",
        "rank": 1,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "go-home",
        "name": {
          "en": "Go Home",
          "ru": "Возвращение домой"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-go-home",
        "rank": 2,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "summon-greater-pet",
        "name": {
          "en": "Summon Greater Pet",
          "ru": "Призыв могучего питомца"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-summon-greater-pet",
        "rank": 3,
        "actionTiming": "Act",
        "usesInitial": 1
      },
      {
        "id": "summon-object",
        "name": {
          "en": "Summon Object",
          "ru": "Призыв предмета"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-summon-object",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Extended teleport",
          "ru": "Дальний перенос"
        },
        "effect": {
          "en": "Conjuration teleport moves the target up to 4 extra squares.",
          "ru": "Телепортация школы призыва переносит цель на дополнительные 4 клетки."
        }
      }
    ]
  },
  {
    "id": "conjurer-power-8",
    "name": {
      "en": "Conjurer (Power 8)",
      "ru": "Заклинатель (мощь 8)"
    },
    "category": "human",
    "family": "conjurer",
    "source": {
      "book": "ref",
      "page": 29
    },
    "size": "medium",
    "power": 8,
    "variantPower": 8,
    "stamina": 30,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 3,
      "strength": 0
    },
    "visualBrief": "ring motif and open book; distinguish rank 8",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 4
        }
      },
      {
        "id": "be-gone",
        "name": {
          "en": "Be Gone",
          "ru": "Исчезни"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-be-gone",
        "rank": 5,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "group-jaunt",
        "name": {
          "en": "Group Jaunt",
          "ru": "Групповой прыжок"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-group-jaunt",
        "rank": 4,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "summon-monster",
        "name": {
          "en": "Summon Monster",
          "ru": "Призыв чудовища"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-summon-monster",
        "rank": 5,
        "actionTiming": "Act",
        "usesInitial": 1
      },
      {
        "id": "summon-object",
        "name": {
          "en": "Summon Object",
          "ru": "Призыв предмета"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-summon-object",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Extended teleport",
          "ru": "Дальний перенос"
        },
        "effect": {
          "en": "Conjuration teleport moves the target up to 6 extra squares.",
          "ru": "Телепортация школы призыва переносит цель на дополнительные 6 клетки."
        }
      },
      {
        "name": {
          "en": "Blessed summons",
          "ru": "Благословенный призыв"
        },
        "effect": {
          "en": "Summoned creatures are blessed.",
          "ru": "Призванные существа получают благословение."
        }
      }
    ]
  },
  {
    "id": "cultist-power-4",
    "name": {
      "en": "Cultist (Power 4)",
      "ru": "Культист (мощь 4)"
    },
    "category": "human",
    "family": "cultist",
    "source": {
      "book": "ref",
      "page": 30
    },
    "size": "medium",
    "power": 3,
    "variantPower": 4,
    "stamina": 10,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 0,
      "mind": 2,
      "strength": 1
    },
    "visualBrief": "hood with bone charm; distinguish rank 4",
    "actions": [
      {
        "id": "bone-capture",
        "name": {
          "en": "Bone Capture",
          "ru": "Костяной захват"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Ranged 5",
        "tier2": {
          "amount": 6
        },
        "tier3": {
          "amount": 10,
          "text": {
            "en": "Target falls prone.",
            "ru": "Цель сбита с ног."
          }
        },
        "spellId": "crow-pt3-item-spellbook-bone-capture",
        "rank": 0,
        "actionTiming": "Attk",
        "usesInitial": 1
      },
      {
        "id": "minor-curse",
        "name": {
          "en": "Minor Curse",
          "ru": "Малое проклятие"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-minor-curse",
        "rank": 0,
        "actionTiming": "Attk",
        "usesInitial": 1
      },
      {
        "id": "monster-sense",
        "name": {
          "en": "Monster Sense",
          "ru": "Чутьё на чудовищ"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-monster-sense",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ]
  },
  {
    "id": "cultist-power-7",
    "name": {
      "en": "Cultist (Power 7)",
      "ru": "Культист (мощь 7)"
    },
    "category": "human",
    "family": "cultist",
    "source": {
      "book": "ref",
      "page": 30
    },
    "size": "medium",
    "power": 6,
    "variantPower": 7,
    "stamina": 25,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 2,
      "strength": 1
    },
    "visualBrief": "hood with bone charm; distinguish rank 7",
    "actions": [
      {
        "id": "bone-capture",
        "name": {
          "en": "Bone Capture",
          "ru": "Костяной захват"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Ranged 5",
        "tier2": {
          "amount": 6
        },
        "tier3": {
          "amount": 10,
          "text": {
            "en": "Target falls prone.",
            "ru": "Цель сбита с ног."
          }
        },
        "spellId": "crow-pt3-item-spellbook-bone-capture",
        "rank": 0,
        "actionTiming": "Attk",
        "usesInitial": 1
      },
      {
        "id": "corrupt",
        "name": {
          "en": "Corrupt",
          "ru": "Порча"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Ranged 5",
        "tier2": {
          "amount": 8
        },
        "tier3": {
          "amount": 14,
          "text": {
            "en": "Target is vulnerable.",
            "ru": "Цель уязвима."
          }
        },
        "spellId": "crow-pt3-item-spellbook-corrupt",
        "rank": 1,
        "actionTiming": "Attk",
        "usesInitial": 1
      },
      {
        "id": "life-drain",
        "name": {
          "en": "Life Drain",
          "ru": "Вытягивание жизни"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 12,
          "text": {
            "en": "Caster or one creature within 5 squares regains Stamina equal to actual damage dealt.",
            "ru": "Заклинатель или одно существо в 5 клетках восстанавливает выносливость в размере фактически нанесённого урона."
          }
        },
        "tier3": {
          "amount": 22,
          "text": {
            "en": "Caster or one creature within 5 squares regains Stamina equal to actual damage dealt.",
            "ru": "Заклинатель или одно существо в 5 клетках восстанавливает выносливость в размере фактически нанесённого урона."
          }
        },
        "spellId": "crow-pt3-item-spellbook-life-drain",
        "rank": 3,
        "actionTiming": "Attk",
        "usesInitial": 1
      },
      {
        "id": "deadspeech",
        "name": {
          "en": "Deadspeech",
          "ru": "Разговор с мёртвыми"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-deadspeech",
        "rank": 1,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ]
  },
  {
    "id": "cultist-power-10",
    "name": {
      "en": "Cultist (Power 10)",
      "ru": "Культист (мощь 10)"
    },
    "category": "human",
    "family": "cultist",
    "source": {
      "book": "ref",
      "page": 30
    },
    "size": "medium",
    "power": 6,
    "variantPower": 10,
    "stamina": 40,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 3,
      "strength": 1
    },
    "visualBrief": "hood with bone charm; distinguish rank 10",
    "actions": [
      {
        "id": "life-drain",
        "name": {
          "en": "Life Drain",
          "ru": "Вытягивание жизни"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "Melee 1",
        "tier2": {
          "amount": 13,
          "text": {
            "en": "Caster or one creature within 5 squares regains Stamina equal to actual damage dealt.",
            "ru": "Заклинатель или одно существо в 5 клетках восстанавливает выносливость в размере фактически нанесённого урона."
          }
        },
        "tier3": {
          "amount": 23,
          "text": {
            "en": "Caster or one creature within 5 squares regains Stamina equal to actual damage dealt.",
            "ru": "Заклинатель или одно существо в 5 клетках восстанавливает выносливость в размере фактически нанесённого урона."
          }
        },
        "spellId": "crow-pt3-item-spellbook-life-drain",
        "rank": 3,
        "actionTiming": "Attk",
        "usesInitial": 1
      },
      {
        "id": "become-vermin",
        "name": {
          "en": "Become Vermin",
          "ru": "Облик вредителя"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-become-vermin",
        "rank": 5,
        "actionTiming": "Act",
        "usesInitial": 1
      },
      {
        "id": "create-undead",
        "name": {
          "en": "Create Undead",
          "ru": "Создание нежити"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-create-undead",
        "rank": 5,
        "actionTiming": "Act",
        "usesInitial": 1
      },
      {
        "id": "deadspeech",
        "name": {
          "en": "Deadspeech",
          "ru": "Разговор с мёртвыми"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-deadspeech",
        "rank": 1,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Dark vision",
          "ru": "Зрение в темноте"
        },
        "effect": {
          "en": "No penalties in dim light or darkness.",
          "ru": "Нет штрафов при тусклом свете и в темноте."
        }
      }
    ]
  },
  {
    "id": "elementalist-power-4",
    "name": {
      "en": "Elementalist (Power 4)",
      "ru": "Стихийник (мощь 4)"
    },
    "category": "human",
    "family": "elementalist",
    "source": {
      "book": "ref",
      "page": 30
    },
    "size": "medium",
    "power": 4,
    "variantPower": 4,
    "stamina": 10,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 2,
      "strength": 0
    },
    "visualBrief": "asymmetric flame motif and spell focus; distinguish rank 4",
    "actions": [
      {
        "id": "fire-hands",
        "name": {
          "en": "Fire Hands",
          "ru": "Огненные руки"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 11
        },
        "tier3": {
          "amount": 18
        },
        "spellId": "crow-pt3-item-spellbook-fire-hands",
        "rank": 0,
        "actionTiming": "Attk",
        "usesInitial": 1
      },
      {
        "id": "fire-lance",
        "name": {
          "en": "Fire Lance",
          "ru": "Огненное копьё"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Ranged 10",
        "tier2": {
          "amount": 8
        },
        "tier3": {
          "amount": 12
        },
        "spellId": "crow-pt3-item-spellbook-fire-lance",
        "rank": 0,
        "actionTiming": "Attk",
        "usesInitial": 1
      },
      {
        "id": "create-water",
        "name": {
          "en": "Create Water",
          "ru": "Сотворение воды"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-create-water",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ]
  },
  {
    "id": "elementalist-power-7",
    "name": {
      "en": "Elementalist (Power 7)",
      "ru": "Стихийник (мощь 7)"
    },
    "category": "human",
    "family": "elementalist",
    "source": {
      "book": "ref",
      "page": 31
    },
    "size": "medium",
    "power": 6,
    "variantPower": 7,
    "stamina": 25,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 2,
      "strength": 1
    },
    "visualBrief": "asymmetric flame motif and spell focus; distinguish rank 7",
    "actions": [
      {
        "id": "earthen-fist",
        "name": {
          "en": "Earthen Fist",
          "ru": "Земляной кулак"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 15,
          "text": {
            "en": "Push target by up to 3 squares.",
            "ru": "Отталкивает цель до 3 клеток."
          }
        },
        "tier3": {
          "amount": 26,
          "text": {
            "en": "Push target by up to 6 squares.",
            "ru": "Отталкивает цель до 6 клеток."
          }
        },
        "spellId": "crow-pt3-item-spellbook-earthen-fist",
        "rank": 2,
        "actionTiming": "Attk",
        "usesInitial": 1
      },
      {
        "id": "hurl-mote",
        "name": {
          "en": "Hurl Mote",
          "ru": "Бросок сгустка"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Ranged 5",
        "tier2": {
          "amount": 11
        },
        "tier3": {
          "amount": 18
        },
        "spellId": "crow-pt3-item-spellbook-hurl-mote",
        "rank": 1,
        "actionTiming": "Attk",
        "usesInitial": 1
      },
      {
        "id": "storm-cloud",
        "name": {
          "en": "Storm Cloud",
          "ru": "Грозовая туча"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-storm-cloud",
        "rank": 2,
        "actionTiming": "Act",
        "usesInitial": 1
      }
    ]
  },
  {
    "id": "elementalist-power-10",
    "name": {
      "en": "Elementalist (Power 10)",
      "ru": "Стихийник (мощь 10)"
    },
    "category": "human",
    "family": "elementalist",
    "source": {
      "book": "ref",
      "page": 31
    },
    "size": "medium",
    "power": 10,
    "variantPower": 10,
    "stamina": 40,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 3,
      "strength": 1
    },
    "visualBrief": "asymmetric flame motif and spell focus; distinguish rank 10",
    "actions": [
      {
        "id": "comet",
        "name": {
          "en": "Comet",
          "ru": "Комета"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "Ranged 20",
        "tier2": {
          "amount": 16,
          "text": {
            "en": "Caster’s enemies within 3 squares of target each take 1d6 damage.",
            "ru": "Каждый враг заклинателя в 3 клетках от цели получает 1к6 урона."
          },
          "secondaryFormula": "1d6"
        },
        "tier3": {
          "amount": 26,
          "text": {
            "en": "Caster’s enemies within 3 squares of target each take 1d6 damage.",
            "ru": "Каждый враг заклинателя в 3 клетках от цели получает 1к6 урона."
          },
          "secondaryFormula": "1d6"
        },
        "spellId": "crow-pt3-item-spellbook-comet",
        "rank": 5,
        "actionTiming": "Attk",
        "usesInitial": 1
      },
      {
        "id": "erupt",
        "name": {
          "en": "Erupt",
          "ru": "Извержение"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "3 Cube w 10",
        "tier2": {
          "amount": 10
        },
        "tier3": {
          "amount": 14
        },
        "spellId": "crow-pt3-item-spellbook-erupt",
        "rank": 3,
        "actionTiming": "Act",
        "usesInitial": 1
      },
      {
        "id": "earthquake",
        "name": {
          "en": "Earthquake",
          "ru": "Землетрясение"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-earthquake",
        "rank": 4,
        "actionTiming": "Act",
        "usesInitial": 1
      }
    ]
  },
  {
    "id": "enchanter",
    "name": {
      "en": "Enchanter",
      "ru": "Зачарователь"
    },
    "category": "human",
    "family": "enchanter",
    "source": {
      "book": "ref",
      "page": 31
    },
    "size": "medium",
    "power": 3,
    "stamina": 5,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 0,
      "mind": 2,
      "strength": 1
    },
    "visualBrief": "etched talisman over cloak",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 3
        }
      }
    ]
  },
  {
    "id": "guide",
    "name": {
      "en": "Guide",
      "ru": "Проводник"
    },
    "category": "human",
    "family": "guide",
    "source": {
      "book": "ref",
      "page": 31
    },
    "size": "medium",
    "power": 5,
    "stamina": 15,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 2,
      "strength": 1
    },
    "visualBrief": "compass and short weathered cloak",
    "actions": [
      {
        "id": "longbow",
        "name": {
          "en": "Longbow",
          "ru": "Длинный лук"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Ranged 20",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 7
        },
        "ammoInitial": 20,
        "ammoPerUse": 1
      }
    ]
  },
  {
    "id": "illusionist-power-2",
    "name": {
      "en": "Illusionist (Power 2)",
      "ru": "Иллюзионист (мощь 2)"
    },
    "category": "human",
    "family": "illusionist",
    "source": {
      "book": "ref",
      "page": 32
    },
    "size": "medium",
    "power": 2,
    "variantPower": 2,
    "stamina": 5,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 2,
      "strength": 0
    },
    "visualBrief": "split theatrical mask and mist motif; distinguish rank 2",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 3
        }
      },
      {
        "id": "cacophony",
        "name": {
          "en": "Cacophony",
          "ru": "Какофония"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-cacophony",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "light",
        "name": {
          "en": "Light",
          "ru": "Свет"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-light",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "minor-phantasm",
        "name": {
          "en": "Minor Phantasm",
          "ru": "Малый мираж"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-minor-phantasm",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Lasting illusion",
          "ru": "Стойкая иллюзия"
        },
        "effect": {
          "en": "Illusion spells with usage-dice duration gain +1 usage die.",
          "ru": "Иллюзия с длительностью в костях использования получает ещё 1 кость."
        }
      }
    ]
  },
  {
    "id": "illusionist-power-5",
    "name": {
      "en": "Illusionist (Power 5)",
      "ru": "Иллюзионист (мощь 5)"
    },
    "category": "human",
    "family": "illusionist",
    "source": {
      "book": "ref",
      "page": 32
    },
    "size": "medium",
    "power": 2,
    "variantPower": 5,
    "stamina": 15,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 2,
      "strength": 0
    },
    "visualBrief": "split theatrical mask and mist motif; distinguish rank 5",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 4
        }
      },
      {
        "id": "invisibility",
        "name": {
          "en": "Invisibility",
          "ru": "Невидимость"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-invisibility",
        "rank": 1,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "light",
        "name": {
          "en": "Light",
          "ru": "Свет"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-light",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "pain",
        "name": {
          "en": "Pain",
          "ru": "Боль"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-pain",
        "rank": 3,
        "actionTiming": "Act",
        "usesInitial": 1
      },
      {
        "id": "phantasm",
        "name": {
          "en": "Phantasm",
          "ru": "Мираж"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-phantasm",
        "rank": 2,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "terror",
        "name": {
          "en": "Terror",
          "ru": "Ужас"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-terror",
        "rank": 2,
        "actionTiming": "Act",
        "usesInitial": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Lasting illusion",
          "ru": "Стойкая иллюзия"
        },
        "effect": {
          "en": "Illusion spells with usage-dice duration gain +1 usage die.",
          "ru": "Иллюзия с длительностью в костях использования получает ещё 1 кость."
        }
      }
    ]
  },
  {
    "id": "illusionist-power-8",
    "name": {
      "en": "Illusionist (Power 8)",
      "ru": "Иллюзионист (мощь 8)"
    },
    "category": "human",
    "family": "illusionist",
    "source": {
      "book": "ref",
      "page": 32
    },
    "size": "medium",
    "power": 8,
    "variantPower": 8,
    "stamina": 30,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 3,
      "strength": 0
    },
    "visualBrief": "split theatrical mask and mist motif; distinguish rank 8",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 4
        }
      },
      {
        "id": "befuddle",
        "name": {
          "en": "Befuddle",
          "ru": "Замешательство"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-befuddle",
        "rank": 5,
        "actionTiming": "Act",
        "usesInitial": 1
      },
      {
        "id": "greater-phantasm",
        "name": {
          "en": "Greater Phantasm",
          "ru": "Великий мираж"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-greater-phantasm",
        "rank": 4,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "light-shell",
        "name": {
          "en": "Light Shell",
          "ru": "Световой панцирь"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-light-shell",
        "rank": 4,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "permanent-illusion",
        "name": {
          "en": "Permanent Illusion",
          "ru": "Постоянная иллюзия"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-permanent-illusion",
        "rank": 5,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Lasting illusion",
          "ru": "Стойкая иллюзия"
        },
        "effect": {
          "en": "Illusion spells with usage-dice duration gain +1 usage die.",
          "ru": "Иллюзия с длительностью в костях использования получает ещё 1 кость."
        }
      },
      {
        "name": {
          "en": "Share invisibility",
          "ru": "Разделить невидимость"
        },
        "effect": {
          "en": "Casting an illusion can hide self or one creature within 5 squares until the end of caster’s next combat turn.",
          "ru": "После иллюзии можно сделать себя или существо в 5 клетках невидимым до конца своего следующего боевого хода."
        }
      }
    ]
  },
  {
    "id": "priest-power-2",
    "name": {
      "en": "Priest (Power 2)",
      "ru": "Жрец (мощь 2)"
    },
    "category": "human",
    "family": "priest",
    "source": {
      "book": "ref",
      "page": 32
    },
    "size": "medium",
    "power": 2,
    "variantPower": 2,
    "stamina": 5,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 0,
      "mind": 2,
      "strength": 1
    },
    "visualBrief": "stole and circular healing emblem; distinguish rank 2",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 3
        }
      },
      {
        "id": "minor-blessing",
        "name": {
          "en": "Minor Blessing",
          "ru": "Малое благословение"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-minor-blessing",
        "rank": 0,
        "actionTiming": "Act",
        "usesInitial": 1
      },
      {
        "id": "minor-healing",
        "name": {
          "en": "Minor Healing",
          "ru": "Малое исцеление"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-minor-healing",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "minor-ward",
        "name": {
          "en": "Minor Ward",
          "ru": "Малая защита"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-minor-ward",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Improved healing",
          "ru": "Усиленное лечение"
        },
        "effect": {
          "en": "Benefaction healing another creature restores 2 extra Stamina.",
          "ru": "Благотворное заклинание восстанавливает другому существу дополнительно 2 выносливости."
        }
      }
    ]
  },
  {
    "id": "priest-power-5",
    "name": {
      "en": "Priest (Power 5)",
      "ru": "Жрец (мощь 5)"
    },
    "category": "human",
    "family": "priest",
    "source": {
      "book": "ref",
      "page": 33
    },
    "size": "medium",
    "power": 5,
    "variantPower": 5,
    "stamina": 15,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 0,
      "mind": 2,
      "strength": 2
    },
    "visualBrief": "stole and circular healing emblem; distinguish rank 5",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 4
        }
      },
      {
        "id": "first-responder",
        "name": {
          "en": "Healing response",
          "ru": "Ответное лечение"
        },
        "kind": "fixed",
        "effect": {
          "en": "Reaction: an in-range creature takes damage; cast the held benefaction healing spell on it. Roll that spell separately.",
          "ru": "Реакция: существо в зоне действия получило урон. Применить к нему подготовленное лечащее заклинание благотворной школы; бросок у самого заклинания."
        },
        "actionTiming": "reaction"
      },
      {
        "id": "cure",
        "name": {
          "en": "Cure",
          "ru": "Излечение"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-cure",
        "rank": 2,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "greater-blessing",
        "name": {
          "en": "Greater Blessing",
          "ru": "Великое благословение"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-greater-blessing",
        "rank": 3,
        "actionTiming": "Act",
        "usesInitial": 1
      },
      {
        "id": "greater-healing",
        "name": {
          "en": "Greater Healing",
          "ru": "Великое исцеление"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-greater-healing",
        "rank": 3,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "mind-gift",
        "name": {
          "en": "Mind Gift",
          "ru": "Дар разума"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-mind-gift",
        "rank": 2,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Improved healing",
          "ru": "Усиленное лечение"
        },
        "effect": {
          "en": "Benefaction healing another creature restores 2 extra Stamina.",
          "ru": "Благотворное заклинание восстанавливает другому существу дополнительно 2 выносливости."
        }
      }
    ]
  },
  {
    "id": "priest-power-8",
    "name": {
      "en": "Priest (Power 8)",
      "ru": "Жрец (мощь 8)"
    },
    "category": "human",
    "family": "priest",
    "source": {
      "book": "ref",
      "page": 33
    },
    "size": "medium",
    "power": 8,
    "variantPower": 8,
    "stamina": 30,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 0,
      "mind": 3,
      "strength": 2
    },
    "visualBrief": "stole and circular healing emblem; distinguish rank 8",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 4
        }
      },
      {
        "id": "first-responder",
        "name": {
          "en": "Healing response",
          "ru": "Ответное лечение"
        },
        "kind": "fixed",
        "effect": {
          "en": "Reaction: an in-range creature takes damage; cast the held benefaction healing spell on it. Roll that spell separately.",
          "ru": "Реакция: существо в зоне действия получило урон. Применить к нему подготовленное лечащее заклинание благотворной школы; бросок у самого заклинания."
        },
        "actionTiming": "reaction"
      },
      {
        "id": "avenger",
        "name": {
          "en": "Avenger",
          "ru": "Мститель"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-avenger",
        "rank": 4,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "greater-blessing",
        "name": {
          "en": "Greater Blessing",
          "ru": "Великое благословение"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-greater-blessing",
        "rank": 3,
        "actionTiming": "Act",
        "usesInitial": 1
      },
      {
        "id": "greater-ward",
        "name": {
          "en": "Greater Ward",
          "ru": "Великая защита"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-greater-ward",
        "rank": 4,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "healing-aura",
        "name": {
          "en": "Healing Aura",
          "ru": "Аура исцеления"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-healing-aura",
        "rank": 5,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "renew",
        "name": {
          "en": "Renew",
          "ru": "Обновление"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-renew",
        "rank": 5,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Improved healing",
          "ru": "Усиленное лечение"
        },
        "effect": {
          "en": "Benefaction healing another creature restores 3 extra Stamina.",
          "ru": "Благотворное заклинание восстанавливает другому существу дополнительно 3 выносливости."
        }
      }
    ]
  },
  {
    "id": "sage-power-3",
    "name": {
      "en": "Sage (Power 3)",
      "ru": "Мудрец (мощь 3)"
    },
    "category": "human",
    "family": "sage",
    "source": {
      "book": "ref",
      "page": 33
    },
    "size": "medium",
    "power": 3,
    "variantPower": 3,
    "stamina": 5,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 2,
      "strength": 0
    },
    "visualBrief": "eyeglasses and book stack; distinguish rank 3",
    "actions": [
      {
        "id": "fire-lance",
        "name": {
          "en": "Fire Lance",
          "ru": "Огненное копьё"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Ranged 10",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 6
        },
        "spellId": "crow-pt3-item-spellbook-fire-lance",
        "rank": 0,
        "actionTiming": "Attk",
        "usesInitial": 1
      }
    ]
  },
  {
    "id": "sage-power-6",
    "name": {
      "en": "Sage (Power 6)",
      "ru": "Мудрец (мощь 6)"
    },
    "category": "human",
    "family": "sage",
    "source": {
      "book": "ref",
      "page": 33
    },
    "size": "medium",
    "power": 6,
    "variantPower": 6,
    "stamina": 20,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 2,
      "strength": 0
    },
    "visualBrief": "eyeglasses and book stack; distinguish rank 6",
    "actions": [
      {
        "id": "fire-lance",
        "name": {
          "en": "Fire Lance",
          "ru": "Огненное копьё"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Ranged 10",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 7
        },
        "spellId": "crow-pt3-item-spellbook-fire-lance",
        "rank": 0,
        "actionTiming": "Attk",
        "usesInitial": 1
      }
    ]
  },
  {
    "id": "thief-power-3",
    "name": {
      "en": "Thief (Power 3)",
      "ru": "Вор (мощь 3)"
    },
    "category": "human",
    "family": "thief",
    "source": {
      "book": "ref",
      "page": 34
    },
    "size": "medium",
    "power": 3,
    "variantPower": 3,
    "stamina": 5,
    "ad": 2,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 1,
      "strength": 0
    },
    "visualBrief": "low hood and lock tools; distinguish rank 3",
    "actions": [
      {
        "id": "knife",
        "name": {
          "en": "Knife",
          "ru": "Нож"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1/Ranged 5",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Disengage",
          "ru": "Отход"
        },
        "effect": {
          "en": "Shift +1 square with a knife in hand.",
          "ru": "Сдвиг на 1 клетку дальше с ножом в руке."
        }
      }
    ]
  },
  {
    "id": "thief-power-6",
    "name": {
      "en": "Thief (Power 6)",
      "ru": "Вор (мощь 6)"
    },
    "category": "human",
    "family": "thief",
    "source": {
      "book": "ref",
      "page": 34
    },
    "size": "medium",
    "power": 6,
    "variantPower": 6,
    "stamina": 20,
    "ad": 2,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 1,
      "strength": 1
    },
    "visualBrief": "low hood and lock tools; distinguish rank 6",
    "actions": [
      {
        "id": "knife",
        "name": {
          "en": "Knife",
          "ru": "Нож"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1/Ranged 5",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 6
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Disengage",
          "ru": "Отход"
        },
        "effect": {
          "en": "Shift +1 square with a knife in hand.",
          "ru": "Сдвиг на 1 клетку дальше с ножом в руке."
        }
      }
    ]
  },
  {
    "id": "thief-power-9",
    "name": {
      "en": "Thief (Power 9)",
      "ru": "Вор (мощь 9)"
    },
    "category": "human",
    "family": "thief",
    "source": {
      "book": "ref",
      "page": 34
    },
    "size": "medium",
    "power": 6,
    "variantPower": 9,
    "stamina": 35,
    "ad": 2,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 3,
      "mind": 2,
      "strength": 1
    },
    "visualBrief": "low hood and lock tools; distinguish rank 9",
    "actions": [
      {
        "id": "knife",
        "name": {
          "en": "Knife",
          "ru": "Нож"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "Melee 1/Ranged 5",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 7
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Disengage",
          "ru": "Отход"
        },
        "effect": {
          "en": "Shift +1 square with a knife in hand.",
          "ru": "Сдвиг на 1 клетку дальше с ножом в руке."
        }
      },
      {
        "name": {
          "en": "Master thief",
          "ru": "Вор-мастер"
        },
        "effect": {
          "en": "Unarmored Agility resistance roll: roll twice and choose.",
          "ru": "Без брони сопротивление Ловкостью: два броска на выбор."
        }
      }
    ]
  },
  {
    "id": "torchbearer",
    "name": {
      "en": "Torchbearer",
      "ru": "Факельщик"
    },
    "category": "human",
    "family": "torchbearer",
    "source": {
      "book": "ref",
      "page": 34
    },
    "size": "medium",
    "power": 1,
    "stamina": 5,
    "ad": 2,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 0,
      "strength": 0
    },
    "visualBrief": "raised torch and simple cloak",
    "actions": [
      {
        "id": "knife",
        "name": {
          "en": "Knife",
          "ru": "Нож"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1/Ranged 5",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Disengage",
          "ru": "Отход"
        },
        "effect": {
          "en": "Shift +1 square with a knife in hand.",
          "ru": "Сдвиг на 1 клетку дальше с ножом в руке."
        }
      }
    ]
  },
  {
    "id": "transmuter-power-2",
    "name": {
      "en": "Transmuter (Power 2)",
      "ru": "Преобразователь (мощь 2)"
    },
    "category": "human",
    "family": "transmuter",
    "source": {
      "book": "ref",
      "page": 35
    },
    "size": "medium",
    "power": 2,
    "variantPower": 2,
    "stamina": 5,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 2,
      "strength": 0
    },
    "visualBrief": "half-scaled arm and shifting emblem; distinguish rank 2",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 3
        }
      },
      {
        "id": "animal-form",
        "name": {
          "en": "Animal Form",
          "ru": "Облик животного"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-animal-form",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "repair",
        "name": {
          "en": "Repair",
          "ru": "Починка"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-repair",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "take-shape",
        "name": {
          "en": "Take Shape",
          "ru": "Смена облика"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-take-shape",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Lasting alteration",
          "ru": "Стойкое превращение"
        },
        "effect": {
          "en": "Alteration spells with usage-dice duration gain +1 usage die.",
          "ru": "Превращение с длительностью в костях использования получает ещё 1 кость."
        }
      }
    ]
  },
  {
    "id": "transmuter-power-5",
    "name": {
      "en": "Transmuter (Power 5)",
      "ru": "Преобразователь (мощь 5)"
    },
    "category": "human",
    "family": "transmuter",
    "source": {
      "book": "ref",
      "page": 35
    },
    "size": "medium",
    "power": 5,
    "variantPower": 5,
    "stamina": 15,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 2,
      "strength": 1
    },
    "visualBrief": "half-scaled arm and shifting emblem; distinguish rank 5",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 3
        }
      },
      {
        "id": "animal-form",
        "name": {
          "en": "Animal Form",
          "ru": "Облик животного"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-animal-form",
        "rank": 0,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "fly",
        "name": {
          "en": "Fly",
          "ru": "Полёт"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-fly",
        "rank": 3,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "open-surface",
        "name": {
          "en": "Open Surface",
          "ru": "Открытие поверхности"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-open-surface",
        "rank": 2,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "stubborn-object",
        "name": {
          "en": "Stubborn Object",
          "ru": "Упрямый предмет"
        },
        "kind": "spell",
        "modifier": 2,
        "spellId": "crow-pt3-item-spellbook-stubborn-object",
        "rank": 1,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Lasting alteration",
          "ru": "Стойкое превращение"
        },
        "effect": {
          "en": "Alteration spells with usage-dice duration gain +1 usage die.",
          "ru": "Превращение с длительностью в костях использования получает ещё 1 кость."
        }
      },
      {
        "name": {
          "en": "Grow scales",
          "ru": "Отрастить чешую"
        },
        "effect": {
          "en": "Casting an alteration spell can grant 2 AD until rest.",
          "ru": "При сотворении превращения можно получить 2 защиты до отдыха."
        }
      }
    ]
  },
  {
    "id": "transmuter-power-8",
    "name": {
      "en": "Transmuter (Power 8)",
      "ru": "Преобразователь (мощь 8)"
    },
    "category": "human",
    "family": "transmuter",
    "source": {
      "book": "ref",
      "page": 35
    },
    "size": "medium",
    "power": 8,
    "variantPower": 8,
    "stamina": 30,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 3,
      "strength": 1
    },
    "visualBrief": "half-scaled arm and shifting emblem; distinguish rank 8",
    "actions": [
      {
        "id": "unarmed-strike",
        "name": {
          "en": "Unarmed strike",
          "ru": "Удар без оружия"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 3
        }
      },
      {
        "id": "become-vermin",
        "name": {
          "en": "Become Vermin",
          "ru": "Облик вредителя"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-become-vermin",
        "rank": 5,
        "actionTiming": "Act",
        "usesInitial": 1
      },
      {
        "id": "fly",
        "name": {
          "en": "Fly",
          "ru": "Полёт"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-fly",
        "rank": 3,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "monster-form",
        "name": {
          "en": "Monster Form",
          "ru": "Облик чудовища"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-monster-form",
        "rank": 5,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "open-surface",
        "name": {
          "en": "Open Surface",
          "ru": "Открытие поверхности"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-open-surface",
        "rank": 2,
        "actionTiming": "Man",
        "usesInitial": 1
      },
      {
        "id": "stubborn-object",
        "name": {
          "en": "Stubborn Object",
          "ru": "Упрямый предмет"
        },
        "kind": "spell",
        "modifier": 3,
        "spellId": "crow-pt3-item-spellbook-stubborn-object",
        "rank": 1,
        "actionTiming": "Man",
        "usesInitial": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Lasting alteration",
          "ru": "Стойкое превращение"
        },
        "effect": {
          "en": "Alteration spells with usage-dice duration gain +1 usage die.",
          "ru": "Превращение с длительностью в костях использования получает ещё 1 кость."
        }
      },
      {
        "name": {
          "en": "Grow scales",
          "ru": "Отрастить чешую"
        },
        "effect": {
          "en": "Casting an alteration spell can grant 3 AD until rest.",
          "ru": "При сотворении превращения можно получить 3 защиты до отдыха."
        }
      }
    ]
  },
  {
    "id": "trapper",
    "name": {
      "en": "Trapper",
      "ru": "Зверолов"
    },
    "category": "human",
    "family": "trapper",
    "source": {
      "book": "ref",
      "page": 35
    },
    "size": "medium",
    "power": 5,
    "stamina": 15,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 1,
      "strength": 1
    },
    "visualBrief": "fur cap, bow and trap",
    "actions": [
      {
        "id": "longbow",
        "name": {
          "en": "Longbow",
          "ru": "Длинный лук"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Ranged 20",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 8
        },
        "ammoInitial": 20,
        "ammoPerUse": 1
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Trap master",
          "ru": "Мастер ловушек"
        },
        "effect": {
          "en": "Targets take a bane when resisting terrain effects created by the trapper.",
          "ru": "Цели получают помеху на сопротивление эффектам местности, созданным звероловом."
        }
      }
    ]
  },
  {
    "id": "warrior-pike-power-4",
    "name": {
      "en": "Warrior, Pike (Power 4)",
      "ru": "Воин с пикой (мощь 4)"
    },
    "category": "human",
    "family": "warrior-pike",
    "source": {
      "book": "ref",
      "page": 36
    },
    "size": "medium",
    "power": 4,
    "variantPower": 4,
    "stamina": 10,
    "ad": 5,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 0,
      "strength": 2
    },
    "visualBrief": "long pike and armor; distinguish rank 4",
    "actions": [
      {
        "id": "pike",
        "name": {
          "en": "Pike",
          "ru": "Пика"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 2",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 8
        },
        "crit": {
          "minimumRaw": 18,
          "amount": 16
        }
      }
    ]
  },
  {
    "id": "warrior-pike-power-7",
    "name": {
      "en": "Warrior, Pike (Power 7)",
      "ru": "Воин с пикой (мощь 7)"
    },
    "category": "human",
    "family": "warrior-pike",
    "source": {
      "book": "ref",
      "page": 36
    },
    "size": "medium",
    "power": 7,
    "variantPower": 7,
    "stamina": 25,
    "ad": 10,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 0,
      "strength": 2
    },
    "visualBrief": "long pike and armor; distinguish rank 7",
    "actions": [
      {
        "id": "pike",
        "name": {
          "en": "Pike",
          "ru": "Пика"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 2",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 9,
          "text": {
            "en": "Can deal 2 damage to a second target in reach.",
            "ru": "Можно нанести 2 урона второй цели в зоне досягаемости."
          }
        },
        "crit": {
          "minimumRaw": 18,
          "amount": 18
        }
      }
    ]
  },
  {
    "id": "warrior-pike-power-10",
    "name": {
      "en": "Warrior, Pike (Power 10)",
      "ru": "Воин с пикой (мощь 10)"
    },
    "category": "human",
    "family": "warrior-pike",
    "source": {
      "book": "ref",
      "page": 36
    },
    "size": "medium",
    "power": 10,
    "variantPower": 10,
    "stamina": 40,
    "ad": 15,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 0,
      "strength": 3
    },
    "visualBrief": "long pike and armor; distinguish rank 10",
    "actions": [
      {
        "id": "pike",
        "name": {
          "en": "Pike",
          "ru": "Пика"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "Melee 2",
        "tier2": {
          "amount": 6
        },
        "tier3": {
          "amount": 10,
          "text": {
            "en": "Can deal 3 damage to a second target in reach.",
            "ru": "Можно нанести 3 урона второй цели в зоне досягаемости."
          }
        },
        "crit": {
          "minimumRaw": 18,
          "amount": 20
        }
      }
    ]
  },
  {
    "id": "warrior-sword-power-4",
    "name": {
      "en": "Warrior, Sword (Power 4)",
      "ru": "Воин с мечом (мощь 4)"
    },
    "category": "human",
    "family": "warrior-sword",
    "source": {
      "book": "ref",
      "page": 36
    },
    "size": "medium",
    "power": 4,
    "variantPower": 4,
    "stamina": 10,
    "ad": 14,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": 0,
      "strength": 2
    },
    "visualBrief": "sword, shield and armor; distinguish rank 4",
    "actions": [
      {
        "id": "sword",
        "name": {
          "en": "Sword",
          "ru": "Меч"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 7
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Disengage",
          "ru": "Отход"
        },
        "effect": {
          "en": "Shift +2 squares with a sword in hand.",
          "ru": "Сдвиг на 2 клетки дальше с мечом в руке."
        }
      }
    ]
  },
  {
    "id": "warrior-sword-power-7",
    "name": {
      "en": "Warrior, Sword (Power 7)",
      "ru": "Воин с мечом (мощь 7)"
    },
    "category": "human",
    "family": "warrior-sword",
    "source": {
      "book": "ref",
      "page": 37
    },
    "size": "medium",
    "power": 7,
    "variantPower": 7,
    "stamina": 25,
    "ad": 19,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 0,
      "strength": 2
    },
    "visualBrief": "sword, shield and armor; distinguish rank 7",
    "actions": [
      {
        "id": "sword",
        "name": {
          "en": "Sword",
          "ru": "Меч"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 8
        }
      },
      {
        "id": "interpose-shield",
        "name": {
          "en": "Interpose shield",
          "ru": "Закрыть щитом"
        },
        "kind": "fixed",
        "effect": {
          "en": "Reaction: redirect damage to wielded shield when a creature within 1 square is hit.",
          "ru": "Реакция: при попадании по существу в 1 клетке принять урон своим щитом."
        },
        "actionTiming": "reaction"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Disengage",
          "ru": "Отход"
        },
        "effect": {
          "en": "Shift +2 squares with a sword in hand.",
          "ru": "Сдвиг на 2 клетки дальше с мечом в руке."
        }
      }
    ]
  },
  {
    "id": "warrior-sword-power-10",
    "name": {
      "en": "Warrior, Sword (Power 10)",
      "ru": "Воин с мечом (мощь 10)"
    },
    "category": "human",
    "family": "warrior-sword",
    "source": {
      "book": "ref",
      "page": 37
    },
    "size": "medium",
    "power": 10,
    "variantPower": 10,
    "stamina": 40,
    "ad": 24,
    "speed": {
      "walk": 5
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": 0,
      "strength": 3
    },
    "visualBrief": "sword, shield and armor; distinguish rank 10",
    "actions": [
      {
        "id": "sword",
        "name": {
          "en": "Sword",
          "ru": "Меч"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "Melee 1",
        "tier2": {
          "amount": 6
        },
        "tier3": {
          "amount": 9
        }
      },
      {
        "id": "interpose-shield",
        "name": {
          "en": "Interpose shield",
          "ru": "Закрыть щитом"
        },
        "kind": "fixed",
        "effect": {
          "en": "Reaction: redirect damage to wielded shield when a creature within 1 square is hit.",
          "ru": "Реакция: при попадании по существу в 1 клетке принять урон своим щитом."
        },
        "actionTiming": "reaction"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Disengage",
          "ru": "Отход"
        },
        "effect": {
          "en": "Shift +2 squares with a sword in hand.",
          "ru": "Сдвиг на 2 клетки дальше с мечом в руке."
        }
      }
    ]
  }
];

