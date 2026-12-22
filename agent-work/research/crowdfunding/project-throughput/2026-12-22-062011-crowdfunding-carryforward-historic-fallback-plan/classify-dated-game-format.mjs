export const classifyDatedGameFormat = row=>{
const t=row.title.normalize("NFKC"), p=row.intro.normalize("NFKC");
const full=t+" / "+p;
const strict=/\b(?:hex[\s-]?(?:crawl|map|kit|tiles?|terrain|grid)|hexcrawl|regional map|worldbuilding|world builder|setting supplement|RPG supplement|rpg books?|campaign setting|roleplaying supplement|dungeon master|game master)\b/i;
if(strict.test(full))return null;
let regex, kind, label;
if(row.loc==="Video Games"){
 if(/\b(?:tabletop|table-top|board[\s-]game|card game|ttrpg|printable|print and play|book and game|companion book|game ?book|convention|festival|soundtrack|guidebook|tutorial|publisher guide|comic(?:s| book)|fanzine)\b/i.test(full))return null;
 regex=/\b(?:action[- ]adventure|isometric|visual novel|early access|multiplayer|single[- ]player|online game|platformer|side[- ]scroll(?:ing|er)|point(?:[- ]and[- ]|[- ]?&[- ]?|[- ]n[- ])click|PC(?:,|\/|\b)|Steam(?:,|\/|\b)|PlayStation|Xbox|Nintendo (?:Switch|NES|SNES|Game Boy)|Oculus|(?:2|3)[Dd]|(?:8|16)[- ]bit|MOBA|MMORPG|MMO|[Cc][Rr][Pp][Gg]|JRPG|first[- ]person|third[- ]person|arcade|roguelike|beat.?em.?up|shooter|tracker for Steam|Linux|console|twin-stick|[Pp][Ss][Vv][Rr]|[Pp][Ss][345]|Android|iOS|tower defense|video game)\b/i;
 kind="digital_game";
 label="Original dated Video Games listing explicitly names a software format or video-game control/platform.";
}else if(row.loc==="Tabletop Games"){
 if(/\b(?:RPG|role[-\s]?play|open[- ]ended|hybrid|gamebook|module|sandbox|adventure toolbox|supplement|tactical terrain|toolkit|playing card deck for|figure line)\b/i.test(full))return null;
 regex=/\b(?:board[\s-]?game|standalone card game|strategy card game|party game|deck[\s-]?building game|trick[\s-]?taking|worker placement|victory points|tile[- ]laying|Eurogame|skirmish wargame)\b/i;
 kind="fixed_tabletop_format";
 label="Original dated listing explicitly identifies the fixed board, card, party, or skirmish product and its format.";
}else return null;
const m=t.match(regex)??p.match(regex);
if(!m)return null;
const useTitle=t.match(regex)!==null;
const left=(useTitle?t:p).slice(0,m.index);
if(/\b(?:inspired by|in the style of|based on|like|from|than|uses a|co-developed by|aficionados of|if you enjoy)\s+(?:the |our |your |a |an )?$/i.test(left))return null;
return {kind,label,expression:m[0],evidence_field:useTitle?"creator campaign title":"creator public campaign pitch"};
};
