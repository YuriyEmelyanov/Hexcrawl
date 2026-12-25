type Kind='undo'|'redo'|'reset'|'regenerate'|'delete'|'download'|'upload'|'chevron'|'map'|'en'|'ru'|'telegram'|'youtube'|'rotate'|'coordinates'|'edit'|'done'|'play'|'newgame';
const paths: Record<Kind,string>={
 undo:'M6 17 26 5 26 13C44 11 57 20 57 39L52 49C51 28 38 24 26 27V36Z',
 redo:'M58 17 38 5 38 13C20 11 7 20 7 39L12 49C13 28 26 24 38 27V36Z',
 reset:'M15 7 32 23 49 7 57 15 41 32 57 49 49 57 32 41 15 57 7 49 23 32 7 15Z',
 regenerate:'M52 14 56 5 58 26 37 26 44 20C36 11 22 13 15 22 8 34 14 48 27 50 38 52 49 43 50 32L58 32C57 51 41 61 24 58 5 55 0 34 8 18 17 3 39 2 52 14Z',
 delete:'M8 26 56 26 55 38 9 38Z',
 download:'M25 5 39 6 39 28 51 28 32 48 13 28 25 28Z M6 45 13 45 13 56 51 56 51 45 58 45 57 62 7 62Z',
 upload:'M25 43 39 42 39 21 51 21 32 2 13 21 25 21Z M6 45 13 45 13 56 51 56 51 45 58 45 57 62 7 62Z',
 chevron:'M18 7 46 32 18 57 12 49 33 32 12 15Z',
 en:'M7 17 26 16 26 23 14 23 14 29 24 29 24 36 14 36 14 42 27 42 27 49 7 48Z M33 16 40 16 52 35 52 16 59 16 58 49 51 49 40 30 40 49 33 49Z',
 ru:'M5 16 19 16C31 16 34 29 25 35L33 49 24 49 17 37 12 37 12 49 5 49Z M12 23 12 30 19 30C24 30 24 23 19 23Z M36 16 43 16 43 40C43 44 51 44 51 40L51 16 59 16 58 42C57 54 37 54 36 42Z',
 telegram:'M4 28 59 6 49 56 33 44 23 53 24 35 47 17 19 34Z',
 youtube:'M4 15Q4 10 12 10L50 10Q60 10 61 19L61 43Q60 53 50 54L13 54Q3 52 3 43L3 22Z M26 20 26 44 44 32Z',
 rotate:'M32 3 57 17 57 47 32 61 7 47 7 17Z M32 9 13 20 13 44 32 55 51 44 51 20Z M41 20 45 12 46 29 29 29 35 24C24 19 18 29 22 38 25 45 36 45 40 37L46 40C41 52 25 53 18 43 8 28 24 12 41 20Z',
 coordinates:'M5 21Q5 16 13 16L20 16Q26 16 26 23L26 42Q26 48 20 48L12 48Q5 48 5 42Z M12 23 12 41 19 41 19 23Z M33 11 39 13 30 53 24 51Z M40 21Q40 16 48 16L54 16Q60 16 60 23L60 42Q60 48 54 48L47 48Q40 48 40 42Z M47 23 47 41 53 41 53 23Z',
 edit:'M8 42 42 8 56 22 22 56 6 58Z M14 44 11 51 20 49Z M39 11 44 6 58 20 53 25Z',
 done:'M7 32 17 22 29 37 50 9 59 16 30 55Z',
 play:'M8 5 43 5 43 16 37 16 37 11 15 11 15 53 37 53 37 47 43 47 43 59 8 59Z M28 26 44 26 44 16 60 32 44 48 44 38 28 38Z',
 newgame:'M9 55 9 6 15 6 15 9 44 9 38 21 44 32 15 32 15 55Z M36 38 45 38 45 29 52 29 52 38 61 38 61 45 52 45 52 54 45 54 45 45 36 45Z',
 map:'M32 2 58 17 58 47 32 62 6 47 6 17Z M32 9 12 21 12 43 32 55 52 43 52 21Z M17 42 25 25 32 35 38 18 49 42Z',
};
export function InkCommandIcon({kind,rotate=0}:{kind:Kind;rotate?:number}){
 return <svg viewBox="0 0 64 64" className="osr-command-icon" aria-hidden="true" focusable="false"><g transform={`rotate(${rotate} 32 32)`}><path d={paths[kind]} fill="currentColor" fillRule="evenodd" stroke="none"/><path d={kind==='en'?'M9 19V24M35 21V27M54 20V25':kind==='ru'?'M7 21V28M38 20V27M54 19V25':kind==='telegram'?'M11 28 24 23M27 37 30 31M45 42 47 35':kind==='youtube'?'M9 18H20M8 20V29M52 15 56 18M52 49H44':kind==='rotate'?'M32 5 40 10M9 24V31M30 48 35 47':kind==='coordinates'?'M7 24V30M42 25V31M29 40 31 34':kind==='edit'?'M20 39 37 22M43 14 49 20':kind==='done'?'M13 31 19 35M38 39 49 24':kind==='play'?'M11 16V28M31 29H43':kind==='newgame'?'M20 12H32M12 38V49M47 40H51':kind==='download'?'M29 9V24M34 10V23M21 31 30 40M10 58H22M42 58H54':kind==='upload'?'M29 38V25M34 37V24M10 58H22M42 58H54':kind==='chevron'?'M18 15 36 32 18 49':kind==='map'?'M22 37 25 31M37 33 39 26M42 37 44 39':kind==='delete'?'M13 30H29M35 34H51':kind==='reset'?'M17 15 28 26M37 38 48 49':kind==='regenerate'?'M14 19 18 15M11 31 12 25M36 53 43 50':kind==='redo'?'M42 17 49 22M40 23 45 25':'M22 17 15 22M24 23 19 25'} stroke="var(--osr-cut, var(--ink-surface))" strokeWidth="1.5" fill="none" strokeLinecap="round"/></g></svg>
}
