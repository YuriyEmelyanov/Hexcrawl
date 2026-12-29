"""Use direct, affirmative funding clauses with exact original-field locations."""
import re
from bound_deliverable import REGIONAL_OR_PLAYABLE, ALIAS
from literal_output import PATTERNS

CONDITIONAL = re.compile(
    r"\b(?:si|sous reserve|ancien|ancienne|precedent|precedente|dernierement|"
    r"deja finance|autre campagne|autre collecte|second palier|deuxieme palier|"
    r"premiere edition|prevoyait|risque de|a terme|en plus|bonus|plafond)\b"
)

def evidence(title_pitch, story, budget, rewards, normalize):
    fields = [('title_pitch', 0, title_pitch)]
    fields.extend(('story', i, line) for i, line in enumerate(story[:24], 1))
    fields.extend(('budget', i, line) for i, line in enumerate(budget[:28]))
    full_text = normalize(' '.join([title_pitch, *story, *budget, *map(str, rewards)]))
    if REGIONAL_OR_PLAYABLE.search(full_text) or ALIAS.search(full_text):
        return None
    matches = {}
    for field, index, line in fields:
        text = normalize(line)
        if CONDITIONAL.search(text):
            continue
        for label, pattern in PATTERNS.items():
            match = pattern.search(text)
            if match:
                matches.setdefault(label, (field, index, match.group()))
    if len(matches) != 1:
        return None
    label, (field, index, quote) = next(iter(matches.items()))
    if field == 'budget':
        return label, 0, index, quote
    return label, index, -1, quote
