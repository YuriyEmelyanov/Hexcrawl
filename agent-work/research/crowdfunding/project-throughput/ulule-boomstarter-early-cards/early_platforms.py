"""Review launched 2010 Ulule and 2012 Boomstarter campaigns in public platform snapshots."""
import hashlib
import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import unquote, urlsplit
from lxml import html

root = Path(__file__).parent
ulule = json.loads(Path('ularchive/results.json').read_text())
ulule_reasons = {
    '-panda-dub': 'pressing 500 vinyl records',
    'fleurs-de-foin': 'animal feed and winter adoption sponsorship',
    '10-seconds-of-happiness': 'stop-motion film production',
    'jumpingbook': 'publication of a book of jump photographs',
    'urbatectures': 'pressing a vinyl music album',
    'croulants-troisieme-numero': 'publishing a student magazine issue',
    'audas-short-film': 'short documentary film about Todd Audas',
    'dawar-1er-album': 'Maloya music album recording',
    'sleepbot': 'mobile app to manage sleep',
    'its-my-dream-in-a-box': 'buy a professional camera for a photography project',
    'made-in-coorg-the-story-of-indian-coffee': 'photographic exhibition on Indian coffee growers',
    'north-atlantic-row': 'ocean rowing expedition',
    'titus': 'iPhone and iPod Touch video game',
    'lappland-project': 'Lapland expedition and photographic exhibition',
    'ateliers-photo-pour-les-enfants-des-rues-de-lima-1': 'photography workshops for children in Lima',
    'inconscience-le-livre-des-dormeurs-autour-du-monde': 'photographic book of people sleeping',
    'exposition-photos-du-basculement': 'photographic exhibition',
    'solidarit_haiti': 'Haiti reportage project',
    'maxcornette': 'funding for a music CD',
    'birthday-birds-tattoo': 'tattoo project',
    'annso-m-2-nouveaux-titres': 'record two music tracks',
    'clippez-ask-the-dust': 'music video funding',
    'vicky-franco-suisse-tasting': 'Franco-Swiss food tasting event',
    'vicky-beaujolais-nouveau-tasting': 'Beaujolais wine tasting event',
    'comedie-musicale_pieces_en_delire': 'stage musical production',
}
aliases = defaultdict(set)
for listing in ulule['listings']:
    for slug,card in listing['cards'].items():
        if len(card['archive_image_ids'])==1:
            aliases[card['archive_image_ids'][0]].add(slug)
ulule_rows = []
for slug, card in ulule['unique_2010'].items():
    identity = card['archive_image_ids']
    money = card['funding_label']
    if (len(identity)!=1 or len(aliases[identity[0]])!=1 or
        not re.search(r'\d[^0-9/]{0,6}/\s*[^0-9/]*\d',money) or not re.search(r'[1-9]',money.split('/')[0])):
        continue
    listing = next(src for src in ulule['listings'] if src['at']==card['at'] and slug in src['cards'])
    row = {'platform':'Ulule','native_route':slug,'project_media_namespace_id':identity[0],
           'verified_launch_year':2010,'publication_evidence':'positive amount already pledged in official funding card',
           'native_campaign_url':card['url'],'archive_ref':card['ref'],'archive_sha256':listing['sha256']}
    if slug in ulule_reasons:
        row.update(verdict='excluded',reason=ulule_reasons[slug])
    else:
        row.update(verdict='unresolved',reason='no independently adjudicated disposition in the early card')
    ulule_rows.append(row)

boom = json.loads(Path('boomarchive/ledger.json').read_text())
index_ref = {r[1]:r[2] for r in json.loads(Path('boomarchive/catalog-selected.json').read_text())}
project_path = re.compile(r'^/projects/([^/]+/[^/]+)/?$')
patterns = {
    'music-recording': r'(?:запис[ьиать]|издани[ея]|выпус[кт]).{0,26}(?:музыкальн\w*\s+(?:альбом|диск)|альбом\w*\s+(?:песен|групп)|студийн\w*\s+альбом|пес\w*\s+(?:в студии|для альбома)|\d+\s+танцевальных хита)|(?:музыкальн\w*\s+альбом|студийн\w*\s+альбом)',
    'film-production': r'(?:съ[её]мк[аиу]|снять|созда[нть]).{0,30}(?:документальн\w*\s+фильм|короткометражн\w*\s+фильм|видеоклип)|(?:документальный фильм|короткометражный фильм)\s+(?:о\s|про\s|на\s+тему)',
    'photography': r'фотовыставк\w*|выставк\w*\s+(?:моих\s+|наших\s+)?фотографий|печат\w*\s+фотокниг\w*',
    'ordinary-print': r'сборник\w*\s+(?:стихов|поэзии)|поэтическ\w*\s+сборник|кулинарн\w*\s+книг\w*|публикаци\w*\s+(?:историческ\w*\s+очерков|моих\s+стихов)',
    'stage-production': r'постанов\w*\s+(?:детского\s+|театрального\s+|музыкального\s+)?спектакл\w*|театральн\w*\s+спектакл\w*',
    'charity': r'(?:оплат\w*|средств\w*\s+на)\s+(?:дорогостоящ\w*\s+)?(?:лечени[ея]|операци[юи])|(?:приют\w*\s+для\s+(?:бездомн\w*\s+)?(?:животных|кошек|собак))',
    'physical-product': r'полиграфическ\w*\s+продукци\w*|(?:электрическ\w*\s+велосипед|светодиодн\w*\s+светильник)|(?:производств\w*|созда\w*)\s+(?:одежд\w*|керамическ\w*\s+посуд\w*)',
}
expressions = {tag:re.compile(expr,re.I) for tag,expr in patterns.items()}
guard = re.compile(
    r'(?i)гекс|карт\w*\s+(?:мира|сеттинг\w*|регион\w*)|картограф|ролев\w*|настол\w*|\brpg\b|'
    r'\bd\s*&\s*d\b|\bигр(?:а|ы|е|у|ой|ам|ами|ах|ок|оки)\b|правила|приключени\w*|'
    r'ведущ\w*\s+игр\w*|подземель\w*|миниатюр\w*|сеттинг\w*'
)
seen_by_route, variants = defaultdict(set), defaultdict(set)
sources = defaultdict(list)
for index in boom['home']+boom['catalog']:
    stamp = index['file'].rsplit('-',1)[1][:14]
    if not stamp.startswith('2012'):
        continue
    b = (Path('boomarchive')/index['file']).read_bytes()
    assert hashlib.sha256(b).hexdigest()==index['sha256']
    document = html.fromstring(b.decode('utf-8','replace'))
    for card in document.xpath('//*[contains(concat(" ",normalize-space(@class)," ")," project-card ")]'):
        links = [(route.group(1).casefold(),a.get('href'),' '.join(' '.join(a.itertext()).split()))
                 for a in card.xpath('.//a[@href]')
                 if (route := project_path.fullmatch(unquote(urlsplit(a.get('href')).path)))]
        if not links:
            continue
        path, url, title = max(links,key=lambda a:len(a[2]))
        images = {m[1] for l in card.xpath('.//img/@src') if (m:=re.search(r'/uploads/project/photo/(\d+)/',l))}
        seen_by_route[path].update(images)
        for img in images:
            variants[img].add(path)
        outcome = set(card.get('class','').split()) - {'project-card'}
        received = ' '.join(card.xpath('.//li[contains(@class,"pledged")]/strong//text()')).strip()
        positive = re.search('[1-9]',received)
        end = card.xpath('.//*[@data-end_time]/@data-end_time')[:1]
        if not (positive and end and '2012' in end[0]):
            continue
        text = ' '.join(' '.join(card.xpath('./p//text()')).split())
        link = index_ref.get(stamp,'http://boomstarter.ru/')
        sources[path].append((stamp,url,title,text,end[0],index['sha256'],link,sorted(outcome)))
manual_boomstarter = {'113/zapishem_luchshuyu_pesnyu_o_lyubvi_vmeste': 'release of recorded music or music video', '129/вдохновенный_individ_примите_участие_в_клипе': 'release of recorded music or music video', '139/zapis_debyutnogo_alboma_gruppy_kubanaty_': 'release of recorded music or music video', '142/запись_дебютного_альбома_группы_жень-шень': 'release of recorded music or music video', '145/новый_диск_safety_magic': 'release of recorded music or music video', '1506/laura_grig_-_zapis_solnogo_alboma_i_semka_klipa': 'release of recorded music or music video', '1892/debyutnyy_albom_rok-gruppy_brussnika': 'release of recorded music or music video', '2043/barmans_fault_-_my_vypuskaem_svoy_debyutnyy_albom': 'release of recorded music or music video', '2210/dynamics_of_the_motion_-_pomosch_v_sozdanii_alboma': 'release of recorded music or music video', '232/выпуск_сингла_и_съемки_дебютного_клипа_анны_вергелесовой': 'release of recorded music or music video', '2851/playkit_zapis_alboma': 'release of recorded music or music video', '2931/the_crime_pony_zapis_alboma': 'release of recorded music or music video', '3037/ronnie_nash_pervyy_albom': 'release of recorded music or music video', '3120/polnolunie_-_zapis_tretiego_alboma': 'release of recorded music or music video', '3321/vseh_podryad_-_debyutnyy_muzykalnyy_klip': 'release of recorded music or music video', '3553/pervyy_albomopera_gruppy_on_kompozitor_oleg_vasenin': 'release of recorded music or music video', '3596/gruppa_vena_zapis_i_vypusk_novogo_multi-singla': 'release of recorded music or music video', '3618/nikolay_stravinskiy_tarakany_rakety_iz_rossii': 'release of recorded music or music video', '37/запись_второго_альбома_рок-группы_крылья_белого_медведя': 'release of recorded music or music video', '371/influx': 'release of recorded music or music video', '4459/labirint_klip-performans': 'release of recorded music or music video', '522/russkiy_gitarnyy_kvartet_zapis_cd_pyostrye_rasskazy': 'release of recorded music or music video', '82/singl_pevitsy_maki': 'release of recorded music or music video', 'alaru/a_la_ru': 'release of recorded music or music video', 'bezhenuca/gorodok_chekistov_izdanie_alboma_i_kontsert-prezentatsiya': 'release of recorded music or music video', 'exilados/создание_видеоклипа_оркестра_exilados': 'release of recorded music or music video', 'ffj/запись_нового_альбома_группы_freedom_for_justice': 'release of recorded music or music video', 'mineguide/mineguide_запись_и_выпуск_сингла_на_виниле': 'release of recorded music or music video', 'neonpanic/zapis_alboma_gruppy_neon_panic': 'release of recorded music or music video', 'printa/printa_zapis_singla_i_sjemki_klipa': 'release of recorded music or music video', 'rdm/zapis_alboma_gruppy_reserve_de_marche': 'release of recorded music or music video', 'rublev/komilfo_neobhodima_professionalnaya_semka_klipa': 'release of recorded music or music video', 'unik/yunik_zapis_debyutnogo_alboma': 'release of recorded music or music video', 'vedagar/vedagar_-_ritm-blyuz_po-russki_zapis_aranzhirovok': 'release of recorded music or music video', 'wk/wk_запись_второго_альбома': 'release of recorded music or music video', 'человекипараход/zavershenie_alboma_poleteli': 'release of recorded music or music video', '1070/otryvnoy_kalendar_iz_prezervativov_na_kazhdyy_den_2013': 'printed book, magazine, comic or calendar', '1448/kniga_sem_smertnyh_grehov': 'printed book, magazine, comic or calendar', '163/интерактивное_издание_книги_кнута_гамсуна_голод': 'printed book, magazine, comic or calendar', '196/saint_yak_comics': 'printed book, magazine, comic or calendar', '202/книга_малоизвестная_актриса_и_простостихи': 'printed book, magazine, comic or calendar', '209/eroticheskie_komiksy_fantasy_story': 'printed book, magazine, comic or calendar', '2374/pro_pivnoy_larek_i_mutantov_izdanie_knigi': 'printed book, magazine, comic or calendar', '2801/artbook_ot_samson_fm': 'printed book, magazine, comic or calendar', '287/арт-бук_сканография_новое_искусство': 'printed book, magazine, comic or calendar', '2978/kalendar_na_2013_god_kroshka_shi': 'printed book, magazine, comic or calendar', '318/аркадапокалипсис': 'printed book, magazine, comic or calendar', '570/zapusk_detskogo_literaturno-hudozhestvennogo_internet-zhurnala': 'printed book, magazine, comic or calendar', '782alena/knizhka_pro_loshad_kotoraya_ischezala_i_poyavlyalas': 'printed book, magazine, comic or calendar', 'alexandreev/a_separate_reality': 'printed book, magazine, comic or calendar', 'artkangin/издание_книги_триумф_паяца': 'printed book, magazine, comic or calendar', 'caminante/perevod_detskoy_skazki_o_sile_voobrazheniya': 'printed book, magazine, comic or calendar', 'klim/kniga_desyatyy_manuskript_nauchnaya_fantastika': 'printed book, magazine, comic or calendar', 'nastya_kamentsova/feels_like_holiday': 'printed book, magazine, comic or calendar', 'olyazhav/priklyucheniya_malenkogo_ezha_v_bolshom_gorode': 'printed book, magazine, comic or calendar', '154/люди_веселятся': 'film, animation, television or dubbing', '1605/ozvuchka_multseriala_robotsyp': 'film, animation, television or dubbing', '58/съемки_пилотного_эпизода_многосерийного_мультика': 'film, animation, television or dubbing', '60/сердце_мое_анимационный_фильм': 'film, animation, television or dubbing', '6701/tupokruto': 'film, animation, television or dubbing', '7465/vecherniy_gerasimets_s_romanom_romanovichem': 'film, animation, television or dubbing', 'antimult/cheboksary_pilot_otechestvennogo_animatsionnogo_seriala': 'film, animation, television or dubbing', 'brutalbaby/brutal_baby': 'film, animation, television or dubbing', 'exey/body_фотомоушен_про_html5': 'film, animation, television or dubbing', 'kotihin/film-kontsert_ansamblya_vstrecha_ryby_-_pustaya_strana': 'film, animation, television or dubbing', 'levitationstudio/fantasticheskiy_korotkometrazhnyy_film_lyubimets_prolog': 'film, animation, television or dubbing', 'malexelam/animatsionnyy_film_symmetricity': 'film, animation, television or dubbing', 'paulvonaphid/misticheskiy_indi-triller_spyaschiy_otets': 'film, animation, television or dubbing', 'producer/serial_antistalker_-_novyy_sezon': 'film, animation, television or dubbing', 'sienduk/fanatskiy_dublyazh_seriala_obychnoe_shou': 'film, animation, television or dubbing', 'svobodnoekino/reshitsya_na': 'film, animation, television or dubbing', '2493/vtoroy_takoy_festival': 'exhibition, photography, stage or visual art', '2986/suschestva_prekrasny': 'exhibition, photography, stage or visual art', '3365/mir_zhivuschiy_v_kraskah': 'exhibition, photography, stage or visual art', '3632/stroitelstvo_zhivopisnoy_masterskoy': 'exhibition, photography, stage or visual art', '5274/teatr_ten_uilyam_shekspir_lev_rubinshteyn': 'exhibition, photography, stage or visual art', 'larisa/uchastie_v_vystavke_tsdh': 'exhibition, photography, stage or visual art', 'lenakondrashova/выставочный_проект_mishki-spb': 'exhibition, photography, stage or visual art', 'lind/elven_oratory': 'exhibition, photography, stage or visual art', 'oxid_xox/grsteb_by_fate_predstavlyaet_rok-opera_skazanie_efiriona': 'exhibition, photography, stage or visual art', 'reloo/колыбель_человечества_-_африка': 'exhibition, photography, stage or visual art', '1022/hey_you_fantasticka': 'specific consumer product, food or educational software', '200/мой_универ_-_мобильное_приложение_для_iosandroid': 'specific consumer product, food or educational software', '2248/isnackme_polza_v_legkoy_forme': 'specific consumer product, food or educational software', '260/производство_сыроедных_вкусняшек_': 'specific consumer product, food or educational software', '3243/kollektsionnyy_remen_s_pryazhkoy_volga_gaz-21': 'specific consumer product, food or educational software', '50/концептуальная_модная_коллекция_вдохновение': 'specific consumer product, food or educational software', 'agcarton/твой_профиль_индивидуальный_дизайн': 'specific consumer product, food or educational software', 'konovalov/focality_-_dramaticheskiy_zum_dlya_iphone': 'specific consumer product, food or educational software', 'mityavol/sozdanie_dizaynerskih_interiernyh_umnyh_nakleek_': 'specific consumer product, food or educational software', 'polosataya/polosataya-_tvorcheskaya_masterskaya_odnogo_avtora': 'specific consumer product, food or educational software', 'rudak/100_натуральное_косметическое_мыло_': 'specific consumer product, food or educational software', '215/пополнение_фонда_фотобиблиотеки': 'library collection or public health campaign', 'my/spasi_tysyachi_zhizney': 'library collection or public health campaign', '305/zvezdnyy_voitel_tvoya_kosmicheskaya_onlayn_strategiya': 'digital browser or mobile game', '6171/acceleron_online': 'digital browser or mobile game', 'redizain/igra_dots': 'digital browser or mobile game', 'sinappware/механизм_правосудия_-_3d_аркада_для_мобильных_платформ': 'digital browser or mobile game', '248/koloda_kart_dlya_igry_mafiya': 'Mafia social deduction card deck or video-chat version', '459/mafiyarf_online_webcam': 'Mafia social deduction card deck or video-chat version'}
ambiguous_relaunch_paths = {'19/когда_ты_споешь_или_как_записать_2_суперхита_в_студии', '19/когда_ты_споешь', '3058/zapis_pervogo_mini-alboma_gruppy_all_inclusive'}
boom_rows = []
for path, instances in sorted(sources.items()):
    images = seen_by_route[path]
    if len(images)!=1 or len(variants[next(iter(images))])!=1:
        continue
    stamp,url,title,description,end,digest,catalog,outcome = max(instances,key=lambda a:len(a[3]))
    purpose = title+' '+description
    matched = [tag for tag,expr in expressions.items() if expr.search(purpose)]
    result = ('excluded',matched[0]) if matched and not guard.search(purpose) and len(description)>=22 else ('unresolved','campaign purpose requires further case review')
    if path in manual_boomstarter:
        result = ('excluded',manual_boomstarter[path])
    if path in ambiguous_relaunch_paths:
        result = ('unresolved','same creator and purpose on multiple archived fundraising deadlines; no confirmed relaunch or alias')
    boom_rows.append({'platform':'Boomstarter','native_route':path,'corroborating_image_id':next(iter(images)),
      'verified_launch_year':2012,'publication_evidence':'original funding card with positive pledges and 2012 deadline',
      'native_campaign_url':url,'archive_ref':f'https://web.archive.org/web/{stamp}id_/{catalog}',
      'archive_sha256':digest,'outcome_class':outcome,'deadline':end,'verdict':result[0],'reason':result[1]})
    if result[0]=='excluded':
        print(path,title,description)
rows = ulule_rows+boom_rows
summary = {p:dict(Counter(a['verdict'] for a in rows if a['platform']==p)) for p in ('Ulule','Boomstarter')}
(root/'early-platforms-results.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
(root/'early-platforms-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
print(summary)
