"""Record original launch proof separately from thematic verdicts."""
import json
from pathlib import Path

output = Path(__file__).parent
records = [
    (8200, 'phalanx/shogun', '2026-06-23T15:30:00Z', '2026', ['', '/updates'], 'Campaign funded status and creator timeline. Action cards, province area control and victory points establish board-game format.', True),
    (8192, 'xplored/hoxfall', '2026-07-21T13:00:00Z', '2026-07-21', ['', '/updates'], 'Creator launch-day and funded announcements. Its scenarios explore sections of one underground facility in a survival board game.', True),
    (6292, 'level-99-games/bullet-galaxy', '2026-06-30T16:00:00Z', '2026-07', ['', '/updates'], 'Creator live update by July 9 and production update by September 11. Two standalone expansions for a real-time falling-block puzzle board game.', True),
    (9799, 'iv-studio/altera', '2026-06-09T15:00:00Z', '2026-06-09', ['', '/updates'], 'Creator June 9 launch and July 1 result. Worker placement and dice-bag eurogame.', True),
    (10141, 'ulisses-spiele/maraskan', '2026-06-16T16:00:00Z', '2026', ['', '/updates'], 'Funded creator project and shipping by November 5. DSA5 regions, map pack and local adventures verified. Regional hex geometry or procedure requires source verification.', False),
]
launches = []
decisions = []
for native_id, route, schedule, launch_period, paths, proof, excluded in records:
    canonical = f'https://gamefound.com/en/projects/{route}'
    row = dict(platform='Gamefound', native_id=native_id, canonical_url=canonical,
               scheduled_launch_utc=schedule, actual_launch_or_evidence_period=launch_period,
               evidence_urls=[canonical + path for path in paths], evidence_locator=proof)
    launches.append({**row, 'thematic_status': 'reviewed_excluded' if excluded else 'withheld'})
    if excluded:
        decisions.append({**row, 'status': 'exclude_distinct_non_target_format',
                          'rule': 'Creator verifies a distinct board-game format outside regional tabletop RPG scope'})
(output / 'gamefound-decisions.ndjson').write_text(''.join(json.dumps(row, ensure_ascii=False) + '\n' for row in decisions))
(output / 'gamefound-known-launches.json').write_text(json.dumps({
    'population_before': 768625, 'population_after': 768630,
    'gamefound_known_before': 930, 'gamefound_known_after': 935,
    'gamefound_2026_known_before': 81, 'gamefound_2026_known_after': 86,
    'guard': 'The five native IDs were present only as phase-0 holds and absent from the previously verified 2026 launches and revised throughput ledgers.',
    'prior_withheld_ref': 'agent-work/research/crowdfunding/project-throughput/2026-12-20-212016-kickstarter-continuation-gamefound-2024-2026-native-archive-b/gamefound-pass-all-withheld.json.gz',
    'prior_known_addition_ref': 'agent-work/research/crowdfunding/project-throughput/2026-12-26-164836-crowdfunding-65/gamefound-known-launch.json',
    'rows': launches,
}, indent=2, ensure_ascii=False) + '\n')
