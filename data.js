// Дані для логіки збірок. Ключі героїв — внутрішні імена Dota (без npc_dota_hero_).
// PROFILE: [магічні, фізичні, чисті] — кількість здібностей з таким типом шкоди (з odota/dotaconstants, патч 7.42).
window.DH = window.DH || {};
DH.PROFILE = {"antimage":[1,1,0],"axe":[0,0,3],"bane":[0,0,4],"bloodseeker":[0,0,3],"crystal_maiden":[3,0,0],"drow_ranger":[1,3,0],"earthshaker":[3,0,0],"juggernaut":[1,1,0],"mirana":[3,0,0],"morphling":[2,0,0],"nevermore":[4,0,0],"phantom_lancer":[1,1,0],"puck":[3,0,0],"pudge":[2,0,1],"razor":[2,1,0],"sand_king":[4,1,0],"storm_spirit":[3,0,0],"sven":[1,0,0],"tiny":[2,4,0],"vengefulspirit":[3,0,0],"windrunner":[1,0,0],"zuus":[7,0,0],"kunkka":[3,1,0],"lina":[4,0,0],"lion":[2,0,0],"shadow_shaman":[2,1,0],"slardar":[0,2,0],"tidehunter":[3,1,0],"witch_doctor":[3,0,1],"lich":[3,0,0],"riki":[0,3,0],"enigma":[2,1,1],"tinker":[3,0,1],"sniper":[3,1,0],"necrolyte":[4,0,0],"warlock":[3,0,0],"beastmaster":[3,1,0],"queenofpain":[2,0,1],"venomancer":[4,1,0],"faceless_void":[2,0,0],"skeleton_king":[1,1,0],"death_prophet":[2,1,0],"phantom_assassin":[0,2,0],"pugna":[3,0,0],"templar_assassin":[1,2,1],"viper":[5,1,0],"luna":[2,1,0],"dragon_knight":[5,0,0],"dazzle":[0,2,0],"rattletrap":[4,0,0],"leshrac":[3,0,1],"furion":[3,1,0],"life_stealer":[1,1,0],"dark_seer":[2,0,0],"clinkz":[0,3,0],"omniknight":[0,0,2],"enchantress":[0,0,1],"huskar":[3,0,0],"night_stalker":[2,1,0],"broodmother":[2,1,0],"bounty_hunter":[1,1,0],"weaver":[1,2,0],"jakiro":[5,0,0],"batrider":[4,0,0],"chen":[0,0,1],"spectre":[1,0,1],"ancient_apparition":[5,0,0],"doom_bringer":[2,0,1],"ursa":[1,1,0],"spirit_breaker":[2,0,0],"gyrocopter":[3,2,0],"alchemist":[0,2,0],"invoker":[6,1,1],"silencer":[3,0,0],"obsidian_destroyer":[2,0,1],"lycan":[0,1,0],"brewmaster":[2,0,0],"shadow_demon":[2,0,0],"lone_druid":[1,0,0],"chaos_knight":[1,1,0],"meepo":[2,0,1],"treant":[3,0,0],"ogre_magi":[4,0,0],"undying":[3,2,0],"rubick":[1,0,0],"disruptor":[3,0,0],"nyx_assassin":[2,0,1],"naga_siren":[1,0,0],"keeper_of_the_light":[3,0,0],"wisp":[1,0,0],"visage":[2,1,0],"slark":[2,1,0],"medusa":[3,0,0],"troll_warlord":[2,1,0],"centaur":[3,1,0],"magnataur":[4,0,0],"shredder":[2,0,3],"bristleback":[0,2,0],"tusk":[3,1,0],"skywrath_mage":[3,0,0],"abaddon":[3,0,0],"elder_titan":[2,1,0],"legion_commander":[1,0,0],"techies":[6,0,0],"ember_spirit":[5,1,0],"earth_spirit":[5,0,0],"abyssal_underlord":[2,1,0],"terrorblade":[1,1,0],"phoenix":[5,0,0],"oracle":[3,0,0],"winter_wyvern":[2,0,0],"arc_warden":[2,0,0],"monkey_king":[1,3,0],"dark_willow":[4,0,0],"pangolier":[1,3,0],"grimstroke":[3,0,0],"hoodwink":[3,1,0],"void_spirit":[4,0,0],"snapfire":[4,1,0],"mars":[2,1,0],"ringmaster":[5,0,0],"dawnbreaker":[2,1,0],"marci":[3,1,0],"primal_beast":[2,2,0],"muerta":[4,0,0],"kez":[0,4,0],"largo":[5,0,0]}
;

// Теги загроз (ручний список; доповнюй сам, якщо щось змінилося в патчі)
DH.TAGS = {
  invis: ['riki','clinkz','bounty_hunter','weaver','nyx_assassin','invoker','mirana','treant','sand_king','broodmother'],
  illusions: ['phantom_lancer','naga_siren','terrorblade','chaos_knight','spectre','dark_seer','morphling'],
  summons: ['lycan','broodmother','furion','beastmaster','visage','lone_druid','enigma','warlock','chen','enchantress','shadow_shaman','venomancer','invoker','undying','pugna','arc_warden'],
  heal: ['necrolyte','alchemist','oracle','dazzle','wisp','omniknight','witch_doctor','treant','undying','abaddon','chen','enchantress','warlock','life_stealer','huskar','dawnbreaker'],
  evasion: ['phantom_assassin','windrunner','brewmaster'],
  silence: ['silencer','drow_ranger','skywrath_mage','death_prophet','night_stalker','riki','doom_bringer','earth_spirit','puck','grimstroke'],
  hex: ['lion','shadow_shaman'],
  passive: ['bristleback','spectre','phantom_assassin','huskar','troll_warlord','faceless_void','ursa','medusa','viper','slardar','tiny'],
  physCarry: ['phantom_assassin','juggernaut','slark','ursa','troll_warlord','sven','faceless_void','chaos_knight','lifestealer','life_stealer','monkey_king','drow_ranger','sniper','luna','medusa','terrorblade','phantom_lancer','naga_siren','spectre','antimage','gyrocopter','muerta','kez','morphling','wraith_king','skeleton_king','templar_assassin','clinkz','weaver','riki','bloodseeker','lycan','lone_druid','luna','razor'],
  bkbPierce: {enigma:'Black Hole',magnataur:'Reverse Polarity',faceless_void:'Chronosphere',bane:"Fiend's Grip",batrider:'Flaming Lasso',beastmaster:'Primal Roar',legion_commander:'Duel',axe:"Berserker's Call",doom_bringer:'Doom',tidehunter:'Ravage',elder_titan:'Earth Splitter',naga_siren:'Song of the Siren',ancient_apparition:'Ice Blast',mars:'Arena of Blood',primal_beast:'Pulverize'}
};

// Як гравці називають героїв (кирилиця і скорочення). Парсер також розуміє транслітерацію англійських назв.
DH.ALIASES = {
  antimage:['ам','антимаг','антимейдж','am'], nevermore:['сф','шадоу фіенд','шедоу фієнд','невермор','sf'],
  faceless_void:['войд','фв','фейслес','фейсless','void','fv'], windrunner:['вр','вінда','віндренджер','віндрейнджер','wr'],
  furion:['нп','фура','профет','натурс профет','np','prophet'], sand_king:['ск','сенд кінг','сендкінг','sk'],
  terrorblade:['тб','терорблейд','tb'], phantom_lancer:['пл','фантом ленсер','pl'], phantom_assassin:['па','фантомка','фантом асасин','pa'],
  earthshaker:['шейкер','ес','ершейкер','shaker','es'], earth_spirit:['ерс спіріт','ерс','ерспірит'], ember_spirit:['ембер','ember'],
  storm_spirit:['шторм','сторм','storm'], void_spirit:['войд спіріт','войд спірит'], queenofpain:['квопа','королева болю','qop','квін','квін оф пейн'],
  witch_doctor:['вд','віч доктор','wd'], crystal_maiden:['цм','кріста','крістал мейден','cm'], shadow_shaman:['шаман','раста','шадоу шаман'],
  skeleton_king:['вк','врейс кінг','скелет','wk','wraith king'], zuus:['зевс','zeus'], necrolyte:['некр','некрофос','necro'],
  rattletrap:['клок','клокверк','clock'], doom_bringer:['дум','doom'], obsidian_destroyer:['од','аутворлд','od','outworld'],
  wisp:['іо','віспа','io'], centaur:['кентавр','centaur'], magnataur:['магнус','маг','magnus'], shredder:['тімбер','тімберсо','timber'],
  abyssal_underlord:['андерлорд','питлорд','underlord'], treant:['тріант','треант','treant'], life_stealer:['гуль','лайфстілер','lifestealer','найкс'],
  nyx_assassin:['нікс','nyx'], keeper_of_the_light:['котл','кіпер','kotl'], spirit_breaker:['бара','спірит брейкер','sb'],
  vengefulspirit:['венга','венджа','венж','vs','venge'], bounty_hunter:['баунті','bh'], troll_warlord:['троль','troll'],
  legion_commander:['легіонка','легіон','лк','lc','legion'], night_stalker:['нс','найт сталкер','ns'], ancient_apparition:['аа','апарат','aa'],
  dragon_knight:['дк','драгон найт','dk'], chaos_knight:['цк','кк','хаос','ck'], drow_ranger:['дроу','дровка','drow'],
  templar_assassin:['та','темпларка','ta','ланая'], lone_druid:['ллд','лд','друїд','ld'], naga_siren:['нага','naga'],
  monkey_king:['мк','манкі','mk'], primal_beast:['праймал','primal'], dark_willow:['віллоу','dark willow'], dark_seer:['дарк сір','сір'],
  skywrath_mage:['скай','skywrath'], winter_wyvern:['віверна','ww'], ogre_magi:['огр','ogre'], death_prophet:['дп','dp'],
  bloodseeker:['блудсікер','бс','bs'], juggernaut:['джагер','джаггернаут','juggernaut','jugg'], pudge:['пудж','pudge'],
  invoker:['інвокер','invoker','воккер'], tinker:['тінкер'], lina:['ліна'], lion:['ліон','лайон'], sven:['свен'], slark:['сларк'],
  meepo:['міпо'], medusa:['медуза'], morphling:['морф','морфлінг'], puck:['пак'], tusk:['туск','таск'], mars:['марс'],
  sniper:['снайпер'], huskar:['хускар','хаскар'], kunkka:['кунка','кунку'], razor:['разор','рейзор'], hoodwink:['худвінк','білка'],
  marci:['марсі','марсі'], pangolier:['панго','панголір'], snapfire:['снепфайр','бабця'], grimstroke:['грім','грімстрок'],
  muerta:['муерта'], ringmaster:['рінгмастер'], kez:['кез'], largo:['ларго'], gyrocopter:['гіро','гірокоптер','gyro'],
  alchemist:['алхімік','алх'], batrider:['бетрайдер','бат'], beastmaster:['бістмастер','бм','bm'], broodmother:['бруда','брудмаза','павук'],
  clinkz:['клінкз','клінк'], dazzle:['дазл'], disruptor:['дизраптор','дизрапт'], elder_titan:['елдер','титан','et'],
  enchantress:['енча','енчантрес'], enigma:['енігма'], jakiro:['джакіро','джак'], leshrac:['лешрак','леш'], lich:['ліч'],
  lycan:['лікан'], mirana:['мірана','поті'], omniknight:['омнік','омні'], oracle:['оракл'], phoenix:['фенікс'],
  pugna:['пугна'], riki:['рікі'], rubick:['рубік'], shadow_demon:['шадоу демон','сд','sd'], silencer:['сайленсер','сало'],
  slardar:['слардар'], spectre:['спектра','спектр'], techies:['течіс','текіс','мінер'], tidehunter:['тайд','тайдхантер'],
  tiny:['тайні'], undying:['андайнг','зомбі'], ursa:['урса'], venomancer:['веник','веномансер','вено'], viper:['вайпер'],
  visage:['візаж'], warlock:['варлок'], weaver:['вівер'], abaddon:['абадон'], axe:['акс'], bane:['бейн'], arc_warden:['арк','арк варден'],
  brewmaster:['панда','брюмастер'], dawnbreaker:['донбрейкер','дон'], luna:['луна'], nevermore_:[]
};
delete DH.ALIASES.nevermore_;

// Контр-предмети: загроза -> предмети. r: 'core' | 'sup' | 'any' (кому підходить)
DH.COUNTERS = {
  magic:   {label:'Багато магічної шкоди', items:[['black_king_bar','core','імунітет до магії в бійках'],['pipe','any','щит від магії для всієї команди'],['eternal_shroud','core','магічний захист + мана'],['glimmer_cape','sup','рятує від магічного бурсту'],['mage_slayer','core','зменшує магічну шкоду ворога'],['lotus_orb','any','відбиває спели, розвіює']]},
  phys:    {label:'Сильні фізичні керрі', items:[['ghost','sup','імунітет до атак'],['blade_mail','core','повертає шкоду керрі'],['heavens_halberd','any','обеззброює керрі'],['shivas_guard','any','броня + сповільнення атаки'],['assault','core','броня для бійок'],['crimson_guard','any','блок фізичної шкоди для команди'],['solar_crest','sup','броня союзнику / мінус ворогу'],['force_staff','sup','відштовхнути керрі']]},
  invis:   {label:'Невидимі герої', items:[['dust','any','показує невидимих у бійці'],['ward_sentry','any','постійне виявлення'],['gem','any','постійне виявлення пізньої гри']]},
  illusions:{label:'Ілюзії / саммони', items:[['mjollnir','core','розряди чистять ілюзії'],['bfury','core','клів по ілюзіях'],['shivas_guard','any','аура і хвиля проти юнітів'],['radiance','core','пече ілюзії'],['crimson_guard','any','блок від багатьох юнітів']]},
  heal:    {label:'Лікування / регенерація', items:[['spirit_vessel','any','ріже лікування'],['shivas_guard','any','ріже лікування'],['skadi','core','ріже лікування + повільнення']]},
  evasion: {label:'Ухилення', items:[['monkey_king_bar','core','атаки не промахуються'],['bloodthorn','core','точність + сайленс']]},
  disable: {label:'Багато контролю / сайленсів', items:[['black_king_bar','core','імунітет до контролю'],['manta','core','розвіює сайленс'],['lotus_orb','any','розвіює і відбиває'],['sphere','core','блокує точковий контроль'],['cyclone','sup','розвіює себе'],['aeon_disk','core','переживе перший контроль'],['glimmer_cape','sup','невидимість і захист']]},
  passive: {label:'Герої на пасивках', items:[['silver_edge','core','break вимикає пасивки'],['spirit_vessel','sup','ріже реген'],['heavens_halberd','any','обеззброює']]},
  escape:  {label:'Мобільні / втікачі', items:[['orchid','core','сайленс — не втече'],['bloodthorn','core','сайленс + шкода'],['sheepstick','any','хекс без розвіювання'],['abyssal_blade','core','стан крізь BKB'],['rod_of_atos','any','корінь'],['gungir','any','масовий корінь'],['harpoon','core','наздогнати ціль']]}
};
// Що вважати витратниками (не показуємо в середній/пізній фазі)
DH.CONSUMABLES = ['tpscroll','ward_observer','ward_sentry','tango','tango_single','flask','clarity','enchanted_mango','smoke_of_deceit','dust','faerie_fire','blood_grenade','branches','famango','great_famango','greater_famango','tome_of_knowledge','cheese','refresher_shard','aghanims_shard_roshan','ward_dispenser'];
