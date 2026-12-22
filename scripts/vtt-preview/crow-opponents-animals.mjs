// Original compact mechanical data; Crows public playtest 3, October 2026. Not final rules.
export default [
  {
    "id": "ape",
    "name": {
      "en": "Ape",
      "ru": "Примат"
    },
    "category": "animal",
    "family": "ape",
    "source": {
      "book": "ref",
      "page": 21
    },
    "size": "medium",
    "power": 4,
    "stamina": 10,
    "ad": 0,
    "speed": {
      "walk": 5,
      "climb": 5
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": -1,
      "strength": 2
    },
    "visualBrief": "broad shoulders, forward-set knuckles",
    "actions": [
      {
        "id": "punch",
        "name": {
          "en": "Punch",
          "ru": "Удар кулаком"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5
        },
        "conditionalDamage": {
          "staminaAtMost": 0,
          "bonus": 2
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Cornered",
          "ru": "Загнан в угол"
        },
        "effect": {
          "en": "At Stamina 0 or less: +2 damage on hits.",
          "ru": "При выносливости 0 или ниже: +2 к урону при попадании."
        }
      }
    ]
  },
  {
    "id": "ape-giant",
    "name": {
      "en": "Ape, Giant",
      "ru": "Гигантский примат"
    },
    "category": "animal",
    "family": "ape-giant",
    "source": {
      "book": "ref",
      "page": 21
    },
    "size": "huge",
    "power": 11,
    "stamina": 35,
    "ad": 0,
    "speed": {
      "walk": 7,
      "climb": 7
    },
    "slots": 20,
    "stats": {
      "agility": 1,
      "mind": -1,
      "strength": 3
    },
    "visualBrief": "massive shoulders and raised boulder",
    "actions": [
      {
        "id": "punch",
        "name": {
          "en": "Punch",
          "ru": "Удар кулаком"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "Melee 1",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 10
        },
        "conditionalDamage": {
          "staminaAtMost": 7,
          "bonus": 3
        }
      },
      {
        "id": "boulder",
        "name": {
          "en": "Boulder",
          "ru": "Бросок валуна"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "Ranged 10",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 8
        },
        "conditionalDamage": {
          "staminaAtMost": 7,
          "bonus": 3
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Cornered",
          "ru": "Загнан в угол"
        },
        "effect": {
          "en": "At Stamina 7 or less: +3 damage on hits.",
          "ru": "При выносливости 7 или ниже: +3 к урону при попадании."
        }
      }
    ]
  },
  {
    "id": "bear",
    "name": {
      "en": "Bear",
      "ru": "Медведь"
    },
    "category": "animal",
    "family": "bear",
    "source": {
      "book": "ref",
      "page": 21
    },
    "size": "large",
    "power": 6,
    "stamina": 20,
    "ad": 0,
    "speed": {
      "walk": 6,
      "climb": 6
    },
    "slots": 10,
    "stats": {
      "agility": 0,
      "mind": -2,
      "strength": 2
    },
    "visualBrief": "round ears and bulky head",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 6
        },
        "conditionalDamage": {
          "staminaAtMost": 5,
          "bonus": 2
        }
      },
      {
        "id": "claws",
        "name": {
          "en": "Claws",
          "ru": "Когти"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1 (2 tar)",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 3
        },
        "conditionalDamage": {
          "staminaAtMost": 5,
          "bonus": 2
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Cornered",
          "ru": "Загнан в угол"
        },
        "effect": {
          "en": "At Stamina 5 or less: +2 damage on hits.",
          "ru": "При выносливости 5 или ниже: +2 к урону при попадании."
        }
      },
      {
        "name": {
          "en": "Low-light vision",
          "ru": "Зрение в полумраке"
        },
        "effect": {
          "en": "No penalties in dim light.",
          "ru": "Нет штрафов при тусклом свете."
        }
      }
    ]
  },
  {
    "id": "bear-cave",
    "name": {
      "en": "Bear, Cave",
      "ru": "Пещерный медведь"
    },
    "category": "animal",
    "family": "bear-cave",
    "source": {
      "book": "ref",
      "page": 22
    },
    "size": "large",
    "power": 9,
    "stamina": 30,
    "ad": 0,
    "speed": {
      "walk": 6
    },
    "slots": 15,
    "stats": {
      "agility": 0,
      "mind": -2,
      "strength": 2
    },
    "visualBrief": "high hump and heavy long snout",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 6
        },
        "tier3": {
          "amount": 6
        },
        "conditionalDamage": {
          "staminaAtMost": 7,
          "bonus": 2
        }
      },
      {
        "id": "claws",
        "name": {
          "en": "Claws",
          "ru": "Когти"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1 (2 tar)",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 3
        },
        "conditionalDamage": {
          "staminaAtMost": 7,
          "bonus": 2
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Cornered",
          "ru": "Загнан в угол"
        },
        "effect": {
          "en": "At Stamina 7 or less: +2 damage on hits.",
          "ru": "При выносливости 7 или ниже: +2 к урону при попадании."
        }
      },
      {
        "name": {
          "en": "Low-light vision",
          "ru": "Зрение в полумраке"
        },
        "effect": {
          "en": "No penalties in dim light.",
          "ru": "Нет штрафов при тусклом свете."
        }
      }
    ]
  },
  {
    "id": "camel",
    "name": {
      "en": "Camel",
      "ru": "Верблюд"
    },
    "category": "animal",
    "family": "camel",
    "source": {
      "book": "ref",
      "page": 22
    },
    "size": "large",
    "power": 5,
    "stamina": 15,
    "ad": 0,
    "speed": {
      "walk": 8
    },
    "slots": 10,
    "stats": {
      "agility": 0,
      "mind": -2,
      "strength": 2
    },
    "visualBrief": "hump and curved neck",
    "actions": [
      {
        "id": "kick",
        "name": {
          "en": "Kick",
          "ru": "Удар копытом"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 6
        }
      }
    ]
  },
  {
    "id": "cat",
    "name": {
      "en": "Cat",
      "ru": "Кошка"
    },
    "category": "animal",
    "family": "cat",
    "source": {
      "book": "ref",
      "page": 22
    },
    "size": "tiny",
    "power": 1,
    "stamina": 4,
    "ad": 0,
    "speed": {
      "walk": 5,
      "climb": 5
    },
    "slots": 1,
    "stats": {
      "agility": 1,
      "mind": -2,
      "strength": -3
    },
    "visualBrief": "slight upright ears and curled tail",
    "actions": [
      {
        "id": "scratch",
        "name": {
          "en": "Scratch",
          "ru": "Царапины"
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
    ],
    "traits": [
      {
        "name": {
          "en": "Low-light vision",
          "ru": "Зрение в полумраке"
        },
        "effect": {
          "en": "No penalties in dim light.",
          "ru": "Нет штрафов при тусклом свете."
        }
      }
    ]
  },
  {
    "id": "cat-big",
    "name": {
      "en": "Cat, Big",
      "ru": "Большая кошка"
    },
    "category": "animal",
    "family": "cat-big",
    "source": {
      "book": "ref",
      "page": 22
    },
    "size": "large",
    "power": 7,
    "stamina": 25,
    "ad": 0,
    "speed": {
      "walk": 6,
      "climb": 6
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": -2,
      "strength": 2
    },
    "visualBrief": "heavy feline head and long straight tail",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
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
      },
      {
        "id": "scratch",
        "name": {
          "en": "Scratch",
          "ru": "Царапины"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1 (2 tar)",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 4
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Low-light vision",
          "ru": "Зрение в полумраке"
        },
        "effect": {
          "en": "No penalties in dim light.",
          "ru": "Нет штрафов при тусклом свете."
        }
      },
      {
        "name": {
          "en": "Charge",
          "ru": "Разбег"
        },
        "effect": {
          "en": "Move at least 4 squares before attacking this turn: +3 damage.",
          "ru": "Пройти не меньше 4 клеток перед атакой в этом ходу: +3 к урону."
        }
      }
    ]
  },
  {
    "id": "wildcat",
    "name": {
      "en": "Wildcat",
      "ru": "Дикая кошка"
    },
    "category": "animal",
    "family": "wildcat",
    "source": {
      "book": "ref",
      "page": 22
    },
    "size": "small",
    "power": 2,
    "stamina": 9,
    "ad": 0,
    "speed": {
      "walk": 6,
      "climb": 6
    },
    "slots": 1,
    "stats": {
      "agility": 1,
      "mind": -2,
      "strength": 0
    },
    "visualBrief": "tufted ears and short marked tail",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 4
        }
      },
      {
        "id": "scratch",
        "name": {
          "en": "Scratch",
          "ru": "Царапины"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1 (2 tar)",
        "tier2": {
          "amount": 1
        },
        "tier3": {
          "amount": 2
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Low-light vision",
          "ru": "Зрение в полумраке"
        },
        "effect": {
          "en": "No penalties in dim light.",
          "ru": "Нет штрафов при тусклом свете."
        }
      },
      {
        "name": {
          "en": "Charge",
          "ru": "Разбег"
        },
        "effect": {
          "en": "Move at least 4 squares before attacking this turn: +2 damage.",
          "ru": "Пройти не меньше 4 клеток перед атакой в этом ходу: +2 к урону."
        }
      }
    ]
  },
  {
    "id": "chicken",
    "name": {
      "en": "Chicken",
      "ru": "Курица"
    },
    "category": "animal",
    "family": "chicken",
    "source": {
      "book": "ref",
      "page": 22
    },
    "size": "tiny",
    "power": 0,
    "stamina": 2,
    "ad": 0,
    "speed": {
      "walk": 2,
      "fly": 3
    },
    "slots": 0,
    "stats": {
      "agility": 1,
      "mind": -2,
      "strength": -4
    },
    "visualBrief": "comb and raised tail",
    "actions": [
      {
        "id": "peck",
        "name": {
          "en": "Peck",
          "ru": "Клевок"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 1
        },
        "tier3": {
          "amount": 2
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Poor flyer",
          "ru": "Слабый полёт"
        },
        "effect": {
          "en": "Falls if it stops flying before landing.",
          "ru": "Если прекращает полёт в воздухе, падает."
        }
      }
    ]
  },
  {
    "id": "crocodile",
    "name": {
      "en": "Crocodile",
      "ru": "Крокодил"
    },
    "category": "animal",
    "family": "crocodile",
    "source": {
      "book": "ref",
      "page": 23
    },
    "size": "large",
    "power": 6,
    "stamina": 20,
    "ad": 0,
    "speed": {
      "walk": 4,
      "swim": 6
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": -3,
      "strength": 2
    },
    "visualBrief": "broad toothed jaws and ridged back",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 6,
          "text": {
            "en": "Grabs one Medium or smaller target; no bite against a different target while held.",
            "ru": "Захватывает одну цель не крупнее средней; пока держит её, не кусает другую."
          }
        }
      },
      {
        "id": "crush",
        "name": {
          "en": "Crush grip",
          "ru": "Сжать челюсти"
        },
        "kind": "fixed",
        "effect": {
          "en": "Maneuver: held target takes 3 piercing damage.",
          "ru": "Манёвр: захваченная цель получает 3 пробивного урона."
        }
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
    "id": "crow",
    "name": {
      "en": "Crow",
      "ru": "Ворона"
    },
    "category": "animal",
    "family": "crow",
    "source": {
      "book": "ref",
      "page": 23
    },
    "size": "tiny",
    "power": 0,
    "stamina": 2,
    "ad": 0,
    "speed": {
      "walk": 2,
      "fly": 8
    },
    "slots": 0,
    "stats": {
      "agility": 1,
      "mind": -2,
      "strength": -4
    },
    "visualBrief": "black feathered silhouette and stout beak",
    "actions": [
      {
        "id": "peck",
        "name": {
          "en": "Peck",
          "ru": "Клевок"
        },
        "kind": "attack",
        "modifier": 1,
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
    "id": "crow-giant",
    "name": {
      "en": "Crow, Giant",
      "ru": "Гигантская ворона"
    },
    "category": "animal",
    "family": "crow-giant",
    "source": {
      "book": "ref",
      "page": 23
    },
    "size": "large",
    "power": 5,
    "stamina": 15,
    "ad": 0,
    "speed": {
      "walk": 2,
      "fly": 10
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": -2,
      "strength": 2
    },
    "visualBrief": "broad extended wings with hooked talons",
    "actions": [
      {
        "id": "peck",
        "name": {
          "en": "Peck",
          "ru": "Клевок"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 6
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Airborne grab",
          "ru": "Захват в полёте"
        },
        "effect": {
          "en": "Flying grants an edge to grab tests; escape attempts take a bane.",
          "ru": "В полёте преимущество на захват; при попытке вырваться цель получает помеху."
        }
      }
    ]
  },
  {
    "id": "deer",
    "name": {
      "en": "Deer",
      "ru": "Олень"
    },
    "category": "animal",
    "family": "deer",
    "source": {
      "book": "ref",
      "page": 23
    },
    "size": "medium",
    "power": 2,
    "stamina": 5,
    "ad": 0,
    "speed": {
      "walk": 8
    },
    "slots": 5,
    "stats": {
      "agility": 1,
      "mind": -2,
      "strength": 0
    },
    "visualBrief": "branching antlers and slender muzzle",
    "actions": [
      {
        "id": "ram",
        "name": {
          "en": "Ram",
          "ru": "Таран"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 4
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Low-light vision",
          "ru": "Зрение в полумраке"
        },
        "effect": {
          "en": "No penalties in dim light.",
          "ru": "Нет штрафов при тусклом свете."
        }
      },
      {
        "name": {
          "en": "Charge",
          "ru": "Разбег"
        },
        "effect": {
          "en": "Move at least 4 squares before attacking this turn: +2 damage.",
          "ru": "Пройти не меньше 4 клеток перед атакой в этом ходу: +2 к урону."
        }
      }
    ]
  },
  {
    "id": "dog",
    "name": {
      "en": "Dog",
      "ru": "Собака"
    },
    "category": "animal",
    "family": "dog",
    "source": {
      "book": "ref",
      "page": 23
    },
    "size": "medium",
    "power": 2,
    "stamina": 9,
    "ad": 0,
    "speed": {
      "walk": 7
    },
    "slots": 1,
    "stats": {
      "agility": 1,
      "mind": -2,
      "strength": 0
    },
    "visualBrief": "drooping ears and curled raised tail",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 4
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Low-light vision",
          "ru": "Зрение в полумраке"
        },
        "effect": {
          "en": "No penalties in dim light.",
          "ru": "Нет штрафов при тусклом свете."
        }
      }
    ]
  },
  {
    "id": "donkey",
    "name": {
      "en": "Donkey",
      "ru": "Осёл"
    },
    "category": "animal",
    "family": "donkey",
    "source": {
      "book": "ref",
      "page": 23
    },
    "size": "medium",
    "power": 3,
    "stamina": 5,
    "ad": 0,
    "speed": {
      "walk": 6
    },
    "slots": 10,
    "stats": {
      "agility": 0,
      "mind": -2,
      "strength": 1
    },
    "visualBrief": "long ears and narrow face",
    "actions": [
      {
        "id": "kick",
        "name": {
          "en": "Kick",
          "ru": "Удар копытом"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 4
        }
      }
    ]
  },
  {
    "id": "elephant",
    "name": {
      "en": "Elephant",
      "ru": "Слон"
    },
    "category": "animal",
    "family": "elephant",
    "source": {
      "book": "ref",
      "page": 23
    },
    "size": "huge",
    "power": 10,
    "stamina": 25,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 25,
    "stats": {
      "agility": -1,
      "mind": -2,
      "strength": 3
    },
    "visualBrief": "trunk and broad ears",
    "actions": [
      {
        "id": "stomp",
        "name": {
          "en": "Stomp",
          "ru": "Топот"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "Melee 1",
        "tier2": {
          "amount": 5
        },
        "tier3": {
          "amount": 9
        }
      }
    ],
    "sourceNotes": {
      "en": "The tier III marker has no matching effect in this source.",
      "ru": "У отметки звёздочкой в III ступени в источнике нет описания эффекта."
    }
  },
  {
    "id": "goat",
    "name": {
      "en": "Goat",
      "ru": "Коза"
    },
    "category": "animal",
    "family": "goat",
    "source": {
      "book": "ref",
      "page": 24
    },
    "size": "medium",
    "power": 2,
    "stamina": 8,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 2,
    "stats": {
      "agility": 0,
      "mind": -2,
      "strength": 1
    },
    "visualBrief": "back-curved horns and short beard",
    "actions": [
      {
        "id": "gore",
        "name": {
          "en": "Gore",
          "ru": "Удар рогами"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 4
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Low-light vision",
          "ru": "Зрение в полумраке"
        },
        "effect": {
          "en": "No penalties in dim light.",
          "ru": "Нет штрафов при тусклом свете."
        }
      }
    ]
  },
  {
    "id": "hawk",
    "name": {
      "en": "Hawk",
      "ru": "Ястреб"
    },
    "category": "animal",
    "family": "hawk",
    "source": {
      "book": "ref",
      "page": 24
    },
    "size": "small",
    "power": 1,
    "stamina": 5,
    "ad": 0,
    "speed": {
      "walk": 2,
      "fly": 8
    },
    "slots": 0,
    "stats": {
      "agility": 1,
      "mind": -2,
      "strength": -1
    },
    "visualBrief": "curved beak and long narrow wings",
    "actions": [
      {
        "id": "rake",
        "name": {
          "en": "Rake",
          "ru": "Удар когтями"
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
    "id": "horse-draft",
    "name": {
      "en": "Horse, Draft",
      "ru": "Тягловая лошадь"
    },
    "category": "animal",
    "family": "horse-draft",
    "source": {
      "book": "ref",
      "page": 24
    },
    "size": "large",
    "power": 5,
    "stamina": 10,
    "ad": 0,
    "speed": {
      "walk": 8
    },
    "slots": 15,
    "stats": {
      "agility": 0,
      "mind": -2,
      "strength": 2
    },
    "visualBrief": "heavy build, collar and traces",
    "actions": [
      {
        "id": "kick",
        "name": {
          "en": "Kick",
          "ru": "Удар копытом"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 6
        }
      }
    ]
  },
  {
    "id": "horse-riding",
    "name": {
      "en": "Horse, Riding",
      "ru": "Верховая лошадь"
    },
    "category": "animal",
    "family": "horse-riding",
    "source": {
      "book": "ref",
      "page": 24
    },
    "size": "large",
    "power": 5,
    "stamina": 15,
    "ad": 0,
    "speed": {
      "walk": 10
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": -2,
      "strength": 2
    },
    "visualBrief": "slender head and saddle",
    "actions": [
      {
        "id": "kick",
        "name": {
          "en": "Kick",
          "ru": "Удар копытом"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 6
        }
      }
    ]
  },
  {
    "id": "horse-war",
    "name": {
      "en": "Horse, War",
      "ru": "Боевая лошадь"
    },
    "category": "animal",
    "family": "horse-war",
    "source": {
      "book": "ref",
      "page": 24
    },
    "size": "large",
    "power": 6,
    "stamina": 20,
    "ad": 0,
    "speed": {
      "walk": 8
    },
    "slots": 10,
    "stats": {
      "agility": 0,
      "mind": -2,
      "strength": 2
    },
    "visualBrief": "armored forehead and saddlecloth",
    "actions": [
      {
        "id": "kick",
        "name": {
          "en": "Kick",
          "ru": "Удар копытом"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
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
          "en": "Mounted charge",
          "ru": "Конный разгон"
        },
        "effect": {
          "en": "After the horse moves 4+ squares this turn, rider attack deals +2 damage.",
          "ru": "Если конь прошёл 4+ клетки в этом ходу, атака всадника наносит +2 урона."
        }
      }
    ]
  },
  {
    "id": "monitor-lizard",
    "name": {
      "en": "Monitor Lizard",
      "ru": "Варан"
    },
    "category": "animal",
    "family": "monitor-lizard",
    "source": {
      "book": "ref",
      "page": 24
    },
    "size": "medium",
    "power": 4,
    "stamina": 15,
    "ad": 0,
    "speed": {
      "walk": 4,
      "swim": 4
    },
    "slots": 5,
    "stats": {
      "agility": 2,
      "mind": -3,
      "strength": 1
    },
    "visualBrief": "narrow reptile head and forked tongue",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5,
          "text": {
            "en": "If it costs Stamina or inflicts a wound, add one laceration until target recovers Stamina. Each laceration deals 1 piercing damage when target uses both an action and maneuver on its turn.",
            "ru": "При потере выносливости или ранении оставляет рассечение до восстановления выносливости: 1 пробивного урона за каждое рассечение, когда цель выполняет и действие, и манёвр за ход."
          }
        }
      }
    ]
  },
  {
    "id": "mule",
    "name": {
      "en": "Mule",
      "ru": "Мул"
    },
    "category": "animal",
    "family": "mule",
    "source": {
      "book": "ref",
      "page": 24
    },
    "size": "large",
    "power": 4,
    "stamina": 10,
    "ad": 0,
    "speed": {
      "walk": 7
    },
    "slots": 10,
    "stats": {
      "agility": 1,
      "mind": -2,
      "strength": 2
    },
    "visualBrief": "long ears and broad pack straps",
    "actions": [
      {
        "id": "kick",
        "name": {
          "en": "Kick",
          "ru": "Удар копытом"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 5
        }
      }
    ]
  },
  {
    "id": "ox",
    "name": {
      "en": "Ox",
      "ru": "Вол"
    },
    "category": "animal",
    "family": "ox",
    "source": {
      "book": "ref",
      "page": 25
    },
    "size": "large",
    "power": 8,
    "stamina": 20,
    "ad": 0,
    "speed": {
      "walk": 5
    },
    "slots": 20,
    "stats": {
      "agility": -1,
      "mind": -2,
      "strength": 3
    },
    "visualBrief": "wide bovine horns and yoke",
    "actions": [
      {
        "id": "kick",
        "name": {
          "en": "Kick",
          "ru": "Удар копытом"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "Melee 1",
        "tier2": {
          "amount": 4
        },
        "tier3": {
          "amount": 8
        }
      }
    ]
  },
  {
    "id": "rat",
    "name": {
      "en": "Rat",
      "ru": "Крыса"
    },
    "category": "animal",
    "family": "rat",
    "source": {
      "book": "ref",
      "page": 25
    },
    "size": "tiny",
    "power": 0,
    "stamina": 2,
    "ad": 0,
    "speed": {
      "walk": 4,
      "climb": 4
    },
    "slots": 0,
    "stats": {
      "agility": 1,
      "mind": -3,
      "strength": -5
    },
    "visualBrief": "round ears and bare curling tail",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 1
        },
        "tier3": {
          "amount": 2
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Low-light vision",
          "ru": "Зрение в полумраке"
        },
        "effect": {
          "en": "No penalties in dim light.",
          "ru": "Нет штрафов при тусклом свете."
        }
      }
    ]
  },
  {
    "id": "scorpion-giant",
    "name": {
      "en": "Scorpion, Giant",
      "ru": "Гигантский скорпион"
    },
    "category": "animal",
    "family": "scorpion-giant",
    "source": {
      "book": "ref",
      "page": 25
    },
    "size": "large",
    "power": 7,
    "stamina": 25,
    "ad": 0,
    "speed": {
      "walk": 6,
      "climb": 6,
      "unrestrictedClimb": true
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": -4,
      "strength": 2
    },
    "visualBrief": "massive pincers and raised stinger",
    "actions": [
      {
        "id": "pincer-strike",
        "name": {
          "en": "Pincer strike",
          "ru": "Удар клешнями"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1 (2 tar)",
        "tier2": {
          "amount": 2
        },
        "tier3": {
          "amount": 4,
          "text": {
            "en": "Grab Medium or smaller target; holds up to two creatures.",
            "ru": "Захватывает цель не крупнее средней; удерживает до двух существ."
          }
        }
      },
      {
        "id": "sting",
        "name": {
          "en": "Sting",
          "ru": "Ужалить"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 2",
        "tier2": {
          "amount": 4,
          "text": {
            "en": "Target is weakened.",
            "ru": "Цель ослаблена."
          }
        },
        "tier3": {
          "amount": 7,
          "text": {
            "en": "Target is weakened and vulnerable.",
            "ru": "Цель ослаблена и уязвима."
          }
        }
      },
      {
        "id": "crush",
        "name": {
          "en": "Crush grip",
          "ru": "Сжать клешни"
        },
        "kind": "fixed",
        "effect": {
          "en": "Maneuver: each creature held in the pincers takes 3 piercing damage.",
          "ru": "Манёвр: каждое существо в клешнях получает 3 пробивного урона."
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Vibration sense",
          "ru": "Чутьё вибраций"
        },
        "effect": {
          "en": "Pinpoints creatures within 2 squares; no penalties to observe or attack them.",
          "ru": "Определяет точное место существ в 2 клетках; без штрафов на наблюдение и атаку по ним."
        }
      }
    ]
  },
  {
    "id": "snake-constrictor",
    "name": {
      "en": "Snake, Constrictor",
      "ru": "Удав"
    },
    "category": "animal",
    "family": "snake-constrictor",
    "source": {
      "book": "ref",
      "page": 25
    },
    "size": "huge",
    "power": 5,
    "stamina": 15,
    "ad": 0,
    "speed": {
      "walk": 6,
      "climb": 6
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": -3,
      "strength": 2
    },
    "visualBrief": "thick coiled body and rounded head",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 6
        }
      },
      {
        "id": "constrict",
        "name": {
          "en": "Constrict",
          "ru": "Сдавить кольцами"
        },
        "kind": "fixed",
        "effect": {
          "en": "Maneuver: grabbed target takes 2 piercing damage.",
          "ru": "Манёвр: захваченная цель получает 2 пробивного урона."
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Heat sense",
          "ru": "Тепловое чутьё"
        },
        "effect": {
          "en": "Within 2 squares, pinpoints humans, blood creatures, demons, birds and mammals; no penalties to observe or attack them.",
          "ru": "В 2 клетках точно замечает людей, кровавых существ, демонов, птиц и млекопитающих; без штрафов на наблюдение и атаку по ним."
        }
      },
      {
        "name": {
          "en": "Grabbing",
          "ru": "Захват"
        },
        "effect": {
          "en": "Edge to grab tests; targets take a bane when trying to escape.",
          "ru": "Преимущество на захват; цели вырываются с помехой."
        }
      }
    ]
  },
  {
    "id": "snake-venomous",
    "name": {
      "en": "Snake, Venomous",
      "ru": "Ядовитая змея"
    },
    "category": "animal",
    "family": "snake-venomous",
    "source": {
      "book": "ref",
      "page": 25
    },
    "size": "tiny",
    "power": 1,
    "stamina": 5,
    "ad": 0,
    "speed": {
      "walk": 6,
      "climb": 6
    },
    "slots": 0,
    "stats": {
      "agility": 1,
      "mind": -3,
      "strength": -4
    },
    "visualBrief": "thin curve with raised angular head",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 1
        },
        "tier3": {
          "amount": 2,
          "text": {
            "en": "Target is weakened.",
            "ru": "Цель ослаблена."
          }
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Heat sense",
          "ru": "Тепловое чутьё"
        },
        "effect": {
          "en": "Within 2 squares, pinpoints humans, blood creatures, demons, birds and mammals; no penalties to observe or attack them.",
          "ru": "В 2 клетках точно замечает людей, кровавых существ, демонов, птиц и млекопитающих; без штрафов на наблюдение и атаку по ним."
        }
      }
    ]
  },
  {
    "id": "snake-venomous-giant",
    "name": {
      "en": "Snake, Venomous Giant",
      "ru": "Гигантская ядовитая змея"
    },
    "category": "animal",
    "family": "snake-venomous-giant",
    "source": {
      "book": "ref",
      "page": 26
    },
    "size": "large",
    "power": 4,
    "stamina": 15,
    "ad": 0,
    "speed": {
      "walk": 6,
      "climb": 6
    },
    "slots": 5,
    "stats": {
      "agility": 2,
      "mind": -4,
      "strength": 1
    },
    "visualBrief": "thick neck and large visible fangs",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3,
          "text": {
            "en": "Target is weakened.",
            "ru": "Цель ослаблена."
          }
        },
        "tier3": {
          "amount": 5,
          "text": {
            "en": "Target is weakened and vulnerable.",
            "ru": "Цель ослаблена и уязвима."
          }
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Heat sense",
          "ru": "Тепловое чутьё"
        },
        "effect": {
          "en": "Within 2 squares, pinpoints humans, blood creatures, demons, birds and mammals; no penalties to observe or attack them.",
          "ru": "В 2 клетках точно замечает людей, кровавых существ, демонов, птиц и млекопитающих; без штрафов на наблюдение и атаку по ним."
        }
      }
    ]
  },
  {
    "id": "spider",
    "name": {
      "en": "Spider",
      "ru": "Паук"
    },
    "category": "animal",
    "family": "spider",
    "source": {
      "book": "ref",
      "page": 26
    },
    "size": "tiny",
    "power": 0,
    "stamina": 2,
    "ad": 0,
    "speed": {
      "walk": 5,
      "climb": 5,
      "unrestrictedClimb": true
    },
    "slots": 0,
    "stats": {
      "agility": 1,
      "mind": -4,
      "strength": -5
    },
    "visualBrief": "slight body and delicate long legs",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 1,
        "range": "Melee 1",
        "tier2": {
          "amount": 1
        },
        "tier3": {
          "amount": 2
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Vibration sense",
          "ru": "Чутьё вибраций"
        },
        "effect": {
          "en": "Pinpoints creatures within 2 squares; no penalties to observe or attack them.",
          "ru": "Определяет точное место существ в 2 клетках; без штрафов на наблюдение и атаку по ним."
        }
      }
    ]
  },
  {
    "id": "spider-giant",
    "name": {
      "en": "Spider, Giant",
      "ru": "Гигантский паук"
    },
    "category": "animal",
    "family": "spider-giant",
    "source": {
      "book": "ref",
      "page": 26
    },
    "size": "huge",
    "power": 10,
    "stamina": 30,
    "ad": 0,
    "speed": {
      "walk": 8,
      "climb": 8,
      "unrestrictedClimb": true
    },
    "slots": 20,
    "stats": {
      "agility": 2,
      "mind": -4,
      "strength": 3
    },
    "visualBrief": "angular front legs and massive abdomen with web motif",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 3,
        "range": "Melee 1",
        "tier2": {
          "amount": 5,
          "text": {
            "en": "Target is weakened.",
            "ru": "Цель ослаблена."
          }
        },
        "tier3": {
          "amount": 9,
          "text": {
            "en": "Target is weakened and vulnerable.",
            "ru": "Цель ослаблена и уязвима."
          }
        }
      },
      {
        "id": "web",
        "name": {
          "en": "Web",
          "ru": "Паутина"
        },
        "kind": "resist",
        "effect": {
          "en": "Form a 3-square area within 1 square; web has 10 Stamina. Targets make Agility resistance: I grabbed; II half speed through end of their next turn; III unaffected.",
          "ru": "Оплетает область в 3 клетки в пределах 1 клетки, выносливость паутины 10. Сопротивление Ловкостью: I захват; II половина скорости до конца следующего хода цели; III без эффекта."
        },
        "actionTiming": "action",
        "resistanceStat": "agility",
        "range": "3-square area within 1"
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Vibration sense",
          "ru": "Чутьё вибраций"
        },
        "effect": {
          "en": "Pinpoints creatures within 2 squares; no penalties to observe or attack them.",
          "ru": "Определяет точное место существ в 2 клетках; без штрафов на наблюдение и атаку по ним."
        }
      }
    ]
  },
  {
    "id": "wolf",
    "name": {
      "en": "Wolf",
      "ru": "Волк"
    },
    "category": "animal",
    "family": "wolf",
    "source": {
      "book": "ref",
      "page": 26
    },
    "size": "medium",
    "power": 3,
    "stamina": 10,
    "ad": 0,
    "speed": {
      "walk": 7
    },
    "slots": 5,
    "stats": {
      "agility": 2,
      "mind": -2,
      "strength": 0
    },
    "visualBrief": "sharp upright ears and long pointed snout",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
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
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Low-light vision",
          "ru": "Зрение в полумраке"
        },
        "effect": {
          "en": "No penalties in dim light.",
          "ru": "Нет штрафов при тусклом свете."
        }
      },
      {
        "name": {
          "en": "Pack hunter",
          "ru": "Стайная охота"
        },
        "effect": {
          "en": "+2 bite damage when flanking with another wolf.",
          "ru": "Укус наносит +2 урона при фланге с другим волком."
        }
      }
    ]
  },
  {
    "id": "wolf-dire",
    "name": {
      "en": "Wolf, Dire",
      "ru": "Лютый волк"
    },
    "category": "animal",
    "family": "wolf-dire",
    "source": {
      "book": "ref",
      "page": 27
    },
    "size": "large",
    "power": 5,
    "stamina": 15,
    "ad": 0,
    "speed": {
      "walk": 7
    },
    "slots": 10,
    "stats": {
      "agility": 2,
      "mind": -2,
      "strength": 2
    },
    "visualBrief": "heavy jaws and thick mane",
    "actions": [
      {
        "id": "bite",
        "name": {
          "en": "Bite",
          "ru": "Укус"
        },
        "kind": "attack",
        "modifier": 2,
        "range": "Melee 1",
        "tier2": {
          "amount": 3
        },
        "tier3": {
          "amount": 6,
          "text": {
            "en": "Medium or smaller target falls prone.",
            "ru": "Цель не крупнее средней сбита с ног."
          }
        }
      }
    ],
    "traits": [
      {
        "name": {
          "en": "Low-light vision",
          "ru": "Зрение в полумраке"
        },
        "effect": {
          "en": "No penalties in dim light.",
          "ru": "Нет штрафов при тусклом свете."
        }
      },
      {
        "name": {
          "en": "Pack hunter",
          "ru": "Стайная охота"
        },
        "effect": {
          "en": "+2 bite damage when flanking with another wolf.",
          "ru": "Укус наносит +2 урона при фланге с другим волком."
        }
      }
    ]
  }
];

