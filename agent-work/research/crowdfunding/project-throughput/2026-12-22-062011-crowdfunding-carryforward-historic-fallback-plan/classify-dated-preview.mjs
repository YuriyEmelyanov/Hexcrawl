export const exactPhraseRule = row=>{
  const trim=s=>s.normalize("NFKC").replace(/[’‘]/g,"'").replace(/[–—]/g,"-").replace(/\s+/g," ").trim();
  const title=trim(row.title), pitch=trim(row.intro);
  const protect=/\b(?:role[\s-]?play(?:ing)?|table[\s-]?top|ttrpg|rpg|rpgs|hex[\s-]?(?:crawl|map|tiles?|kit|grid|based)|hexcrawl|sandbox|setting guide|game master|dungeon master|dnd|OSR|pathfinder|shadowdark|board[\s-]?game|card game|game[\s-]?books?|miniatures?|dice|(?:game|adventure) (?:book|module|supplement|rules?)|campaign setting)\b|D\s*&\s*D|\b[235][de]\b/i;
  const multiple=/\b(?:adapted from|based on|inspired by the .* game|companion to the .* game|alongside a .* game|also (?:offers|bundles|contains|includes) (?:a )?(?:game|rpg)|(?:board|card|tabletop) game)\b/i;
  if(protect.test(title+" "+pitch)||multiple.test(title+" "+pitch))return null;
  let statements=pitch.replace(/^[Ll]\d+:/,"").trim();
  const rules=[
    ["physical", "Physical product with a specific funded use in the creator title or pitch",
      /\b(?:air purifier|automatic(?: Swiss)? watch(?:es)?|backpack(?:ing)? stove|bike (?:lock|light|helmet|stand)|Bluetooth (?:stereo )?speakers?|charging (?:station|case|dock|cable)|children'?s car seat cover|coffee (?:grinder|maker|brewer)|color inkjet printer|conservation vessel|digital camera|digital watches|drinking tumbler|electric (?:bicycles?|bikes?|skateboards?|scooters?|toothbrush)|electric guitar|enamel pin(?:s| set)|espresso machine|fitness tracker|food dehydrator|foldable stand|garden planters?|hammock frame|heat(?:ed)? roller|household vacuum|insulated (?:cooler|bottle|mug)|instant camera|inkjet printer|laser cutter|letterpress kit|magnetic (?:lacing|phone mount)|measuring spoon|mechanical (?:Swiss|automatic|movement|keyboard|watch)|metal water bottle|mobile phone stand|modular headphone system|modular mounting system|motorized skates|outdoor pants|portable (?:battery|charger|projector|seismograph)|power ?banks?|power strips?|printed socks|screen-top keyboard|self-making bed|shoe laces|ski poles?|sleep mask|smart (?:doorbell|glasses|lockbox|mirror|thermostat|watch)|smartphone (?:holder|mount|stand|case)|stereo speakers|Swiss (?:made )?(?:wrist)?watches?|table lamp|tablet (?:holder|case|mount|stand)|tensile tent|travel pillow|vacuum cleaner attachment|vinyl decal|wall clock|water (?:bottle|purifier)|wearable (?:fitness|sleep)|wheel reflector|whiskey tumbler|wireless (?:charger|charging|headphones|microphone|speakers|earbuds)|wooden blocks|yoga (?:board|mat))\b/i],
    ["publication", "Published format expressly identified in the creator title or pitch",
      /\b(?:academic (?:book|journal)|(?:art|coloring|colouring|cook|photography|photo|picture|sketch|story|text)[ -]?books?|anthology of (?:fiction|essays|short stories|poetry)|biographical (?:book|guide)|children'?s (?:board )?books?|coffee[- ]table (?:art )?book|comic book|cookbook|graphic novel|historical novel|literary (?:humor )?mag(?:azine)?|non[- ]fiction book|photographic retrospective|poetry collection|short[- ]story (?:anthology|collection|book)|printed calendar|travel (?:memoir|guide)|weekly planner|quarterly print publication)\b/i],
    ["media","Specific recorded or performed format in the creator title or pitch",
      /\b(?:animated film|animated short|broadcast radio|cinema documentary|community (?:radio|podcast)|documentary film|feature[- ]length (?:film|documentary)|feature film|independent film|live concert|music video|radio documentary|radio station|screen (?:play|production)|short documentary|short film|studio album|theatre production|theater production|video podcast|web series|weekly podcast)\b/i],
    ["service","Named physical event, commercial venue, or service in the creator title or pitch",
      /\b(?:art exhibition|community (?:garden|classroom|repair stand)|film festival|jazz festival|lecture series|mobile bike repair|music festival|photography exhibition|public garden|studio residency|theatre festival|theater festival)\b/i],
    ["software","Named software function in the creator title or pitch",
      /\b(?:audio transcription app|blogging platform|digital typeface|language learning app|language[- ]exchange app|open[- ]source text editor|screen reader software|typeface family|web design course|photo editing app|programming (?:tutorial|course)|software development course|text editor|writing app|video editing app|video editing software|music player for (?:iOS|Android|Windows|Mac))\b/i],
  ];
  for (const [kind,label,regex] of rules){
    const t=title.match(regex), d=statements.match(regex);
    if(!t&&!d)continue;
    const value=t?.[0]??d?.[0];
    const left=(t?title:statements).slice(0,(t??d).index);
    if(/\b(?:our use of|compatible with|existing|old|originally|compared to|unlike|inspired by|featured in|work with|better than|preceded|asked about|such as)\s+(?:the\s+)?$/i.test(left))continue;
    if(!t && !/\b(?:(?:our|my|a|the|this|first|new|smart|the world's|design(?:ed|ing)?|help|support|back|fund|launch|produce|build|create|make|creating|bringing|publishing|introduc(?:e|ing))\b.{0,75}|^\s*)$/i.test(left))continue;
    return {kind,label,expression:value,evidence_field:t?"creator campaign title":"creator public campaign pitch"};
  }
  return null;
};
export const namedFormatRule = row=>{
const t=row.title.normalize("NFKC"), p=row.intro.normalize("NFKC"), category=row.loc;
const escapeContext=/\b(?:role[\s-]?play(?:ing)?|table[\s-]?top|ttrpg|rpg|rpgs|hex[\s-]?(?:crawl|map|tiles?|kit|grid|based)|hexcrawl|sandbox|setting guide|game master|dungeon master|dnd|OSR|pathfinder|shadowdark|board[\s-]?game|card game|game[\s-]?books?|miniatures?|dice|(?:game|adventure) (?:book|module|supplement|rules?)|campaign setting)\b|D\s*&\s*D|\b[235][de]\b/i;
if(escapeContext.test(t+" "+p))return null;
const presentational=/\b(?:thank(?:s| you) for (?:backing|your support)|stay tuned|not yet announced|watch this space|for more information|created by|coming soon|sign up)\b/i;
const explicitPitch=p.length>=27&&!p.startsWith("L5:")&&!presentational.test(p);
const hardwareCategories=/^(?:Product Design|Hardware|Fashion|Footwear|Gadgets|Fabrication Tools|Technology|Crafts|Design|Jewelry|Sound|Flight|Academic|Photography)$/i;
const hardwareNouns=/\b(?:wristband|wristwatch(?:es)?|watchbands?|watches|pocket watches|wriststraps?|timepieces?|chronographs?|keyrings?|keychains?|powerbanks?|chargers?|power strips?|scissors|brooms?|dustpans?|towels?|mattress(?:es)?|pillows?|yoga mats?|rucksacks?|backpacks?|briefcases?|suitcases?|handbags?|wallets?|footwear|sneakers?|sandals?|socks|shirts?|t-shirts?|sweaters?|outerwear|jackets?|boots|wetsuits?|lifebelts?|lifejackets?|umbrellas?|luggage|sunglasses|eyewear|bicycles|bikes|e-bikes|scooters?|skateboards?|longboards?|skateboards?|surfboards?|skatewheels?|bicycle mounts?|bike lights?|flashlights?|earbuds|headphones|microphones|speakers|turntables?|metronomes?|guitars?|seismographs?|telescopes?|binoculars?|microscopes?|desk organisers|laser rulers?|printing presses|cutting boards?|cookers?|coffee makers?|kettles?|cookware|fryers?|pizza stones?|mealbox|universal remotes?|tape measures?|stationery|notebooks?|cameras|drones|monitors|projectors?|doorbells?|switchboards?|sewing machines?|vacuum cleaners?|dehumidifiers?|humidifiers?|fidget spinners?|plush toys|plush (?:cat|dogs?|figures|animals)|car seat covers?|phone cases?|camera mounts?|modern planters?|bark collars?|dog leads?|dog leashes?|pet feeders?|litter boxes?|drinking horns|mugs|coffee cups?|salad makers?|water filters?|hair curlers?|razor blades|beard oil|shampoos?|conditioner bottles|drum machines?|accent lamps?|laser engraving machines?)\b/i;
const printCategories=/^(?:Art Books|Comic Books|Graphic Novels|Fiction|Nonfiction|Publishing|Literary Journals|Periodicals|Calendars|Letterpress|Graphic Design|Illustration|Anthologies|Print|Typo(?:graphy)|Children's Books|Journalism|Zines)$/i;
const printNouns=/\b(?:art ?books?|short[- ]story (?:book|collection|anthology)|(?:photography|fiction|picture|children'?s|travel|history|coffee[- ]table|text|comic|cook|coloring|colouring) books?|print edition|reprint of (?:the |our )?(?:book|novel|issue|magazine|annual|poster)|(?:first|second|third|new|final|limited|hardback|hardcover) (?:print(?:ed)? (?:edition|run)|print edition|edition of the (?:book|magazine|novel|anthology)|issue|anthology)|anthology|print magazine|magazine|quarterly journal|periodical|picture book|novellas?|novel trilogy|graphic novel|webcomics?|comic(?:s| strip| book)|illustrated (?:journal|guide)|chapbook|zines?|non-fiction|wall calendar|printed calendar|advent calendar|daily planner|weekly planner|printed posters?|prints? (?:of |for )|postcards?|printed artwork)\b/i;
const digitalNouns=/\b(?:mobile (?:application|app)|ios app|android app|web (?:application|app)|app for (?:ios|android|mobile|phones?|learning|writing|watch|tablets?)|video course|online (?:class|course|encyclopedia|dictionary|publication|newspaper)|open source (?:software|editor|application)|typeface|opentype fonts?|font family|social network|language learning tool|hosted blog(?:ging service)?)\b/i;
const named=/\b(?:new|fund|launch|produce|build|create|design|develop|publish|our|my|a kind of|a new|first|help us|creating|making|complete|bringing|replace|deliver)\b/i;
const positive=[
  [hardwareCategories.test(category),hardwareNouns,"physical","Exact consumer item or production tool is explicitly named on the dated campaign listing."],
  [printCategories.test(category),printNouns,"publication","Exact publishing format is explicitly named on the dated campaign listing."],
  [true,digitalNouns,"software","Exact software, web production, or instructional format is explicitly named on the dated campaign listing."],
];
for(const [applicable, pattern,kind,label] of positive){
 if(!applicable)continue;
 const heading=t.match(pattern), description=explicitPitch?p.match(pattern):null;
 if(!heading&&!description)continue;
 if(!heading&&!named.test(p.slice(0,description.index+1)))continue;
 const selected=heading??description, source=heading?t:p;
 const before=source.slice(0,selected.index),after=source.slice(selected.index+selected[0].length);
 if(/\b(?:using|uses|using a|about|with|for|compatible with|preceded|includes|instead of|such as|helping|already|available for|contains|inspired by|based on|from|sells|plays on)\s+(?:the |our |your |a |an )?$/i.test(before))continue;
 if(/^\s*(?:inspired by|lookalike|reviews|collector's list|survey)\b/i.test(after)&&kind==="physical")continue;
 if(/\b(?:films? and |video game and |video games? inside|plus .* game|companion .* games?|for use with.*RPG)\b/i.test(t+" "+p))continue;
 if(heading && /^(?:watches|prints|costs|designs)$/i.test(selected[0])&&!explicitPitch&&before.trim()==="")continue;
 return {kind,label,expression:selected[0],evidence_field:heading?"creator campaign title":"creator public campaign pitch"};
}
return null;
};
