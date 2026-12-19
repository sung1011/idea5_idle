export type StationKind = 'gather' | 'craft'

export type StationId =
  | 'mining'
  | 'inscription'
  | 'hunting'
  | 'cooking'
  | 'herbalism'
  | 'alchemy'

/** 旧站。仍可能出现在旧档，不当现玩法站。 */
export type DeprecatedStationId = 'woodcutting' | 'fishing'

/** 铭刻 / 锻造别称，只作文案 / 旧档映射，不是 id。 */
export type StationAlias = 'smithing' | 'forging' | 'engraving'

/** 站内品类。采矿 / 锻造多档；其它站单一品类兼容。 */
export type CategoryId = 'copper' | 'iron' | 'mithril' | 'default'

export type StationToolIndexCode =
  | '01'
  | '02'
  | '03'
  | '04'
  | '05'
  | '06'
  | '07'
  | '08'
  | '09'
  | '10'
  | '11'
  | '12'
  | '13'
  | '14'
  | '15'
  | '16'
  | '17'
  | '18'
  | '19'
  | '20'

/** 每站 20 种专属工具，如 `miningTool01`。 */
export type StationToolId = `${StationId}Tool${StationToolIndexCode}`

export type ItemId =
  | 'wood'
  | 'ore'
  | 'ironOre'
  | 'mithrilOre'
  | 'slag'
  | 'fish'
  | 'junk'
  | 'meal'
  | 'roast'
  | 'stew'
  | 'potion'
  | 'stim'
  | 'salve'
  | 'renewSoup'
  | 'brinkSalve'
  | 'rushPowder'
  | 'doubleMist'
  | 'clearMind'
  | 'tribeRain'
  | 'beastOil'
  | 'anyPotion'
  | 'anyRune'
  | 'weapon'
  | 'ironWeapon'
  | 'mithrilWeapon'
  | 'blueprint'
  | 'meat'
  | 'blood'
  | 'tooth'
  | 'eye'
  | 'herb'
  | 'spice'
  | 'beastBone'
  | 'beastSinew'
  | 'beastFat'
  | 'beastHeart'
  | 'beastCore'
  | 'boneSoup'
  | 'hunterSkewer'
  | 'wildCrystal'
  | 'runeSharp'
  | 'runeArmor'
  | 'runeBlood'
  | 'runeBreak'
  | 'runeSwift'
  | 'runeInsight'
  | 'tool'
  | 'ironTool'
  | 'mithrilTool'
  | StationToolId

/** 炼金随机池 8 种，另加手动做的狂兽油。旧档通用 `potion` / `warDrum` 不算在内；`focusDraft` / `wardElixir` 读档迁走。 */
export type PotionItemId =
  | 'stim'
  | 'salve'
  | 'renewSoup'
  | 'brinkSalve'
  | 'rushPowder'
  | 'doubleMist'
  | 'clearMind'
  | 'tribeRain'
  | 'beastOil'

/** 开战一人一槽的一次性符文。铭刻产出，进物资堆叠。 */
export type RuneItemId =
  | 'runeSharp'
  | 'runeArmor'
  | 'runeBlood'
  | 'runeBreak'
  | 'runeSwift'
  | 'runeInsight'

/** 挂在苦工身上的药剂。时效用 `elapsedS`；赶工粉 / 双份雾用掉即清。 */
export type WorkerPotionBuff = {
  stimUntil?: number | null
  beastOilUntil?: number | null
  renewUntil?: number | null
  renewNextAt?: number | null
  /** 合成新晋战意截止游戏秒（工坊速度 ×1.3）。 */
  zealUntil?: number | null
  /** 下一轮干活耗时缩短 40%。 */
  rush?: boolean
  /** 下一轮成功产出的倍率。 */
  doubleMist?: 2 | 3 | null
}

export type ClassId =
  | 'laborer'
  | 'artisan'
  | 'wanderer'
  | 'miner'
  | 'fisher'
  | 'hunter'
  | 'cook'
  | 'herbalist'
  | 'smith'
  | 'alchemist'
  | 'steward'
  | 'knight'

/** 三页签行选科技节点 id。表在 `TECH_TABS`，可往后扩。 */
export type TechId = string

/** 工人品质档。1 最低（抽人默认），10 最高（不能再合成）。 */
/** 营地伙食。骨汤 / 猎人肉串是困兽兽材手动做的，不进烹饪站自动循环。 */
export type RestFoodId = 'meal' | 'roast' | 'stew' | 'boneSoup' | 'hunterSkewer'

export type QualityTier = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

export type WorkerQualityId =
  | 'white'
  | 'green'
  | 'blue'
  | 'cyan'
  | 'purple'
  | 'orange'
  | 'pink'
  | 'red'
  | 'gold'
  | 'rainbow'

export type StallReason = 'emptyInput'

export type ActionResult =
  | { ok: true; message?: string; fuseJackpot?: boolean; mobilized?: boolean }
  | { ok: false; reason: string }

export type EffectSource = 'tool' | 'food'
export type EffectId = string

/** 工具类型。按表匹配工坊：镐/锤/猎具/锅/镰/瓶架。 */
export type ToolTypeId = 'pick' | 'hammer' | 'spear' | 'pot' | 'sickle' | 'rack'

/** 工人页药剂技能槽数。只记种类，点用才扣库存。 */
export const POTION_SLOT_COUNT = 4

export type PotionSlotId = PotionItemId | null
export type PotionSlots = [PotionSlotId, PotionSlotId, PotionSlotId, PotionSlotId]

/** 锻造产出队列：进物资的同时记下 matchStationId，装备时默认按此匹配。 */
export type ForgedTool = {
  itemId: ItemId
  matchStationId: StationId
}

export type EffectInstance = {
  effectId: EffectId
  value: number
  source: EffectSource
}

export type Affix = {
  affixId: string
  effectId: EffectId
  value: number
}

export type ToolSlot = {
  itemId: ItemId
  /** 匹配此站才吃满增效 / 高阶词条 */
  matchStationId: StationId
  affixes: Affix[]
  effects: EffectInstance[]
}

export type ProductionBuff = {
  effectId: EffectId
  mul: number
  durationS: number
}

export type FoodSlot = {
  itemId: ItemId
  /** 槽内未吃完的份数（不含当前正在生效的那一份） */
  qty: number
  /** 同时仅 1 个生产 Buff */
  buff: ProductionBuff
  /** 到期墙钟；到期若 qty>=1 则自动吃 1 份刷新，否则清空；残血自动吃 1 回血 */
  expiresAt: number
  effects: EffectInstance[]
}

export type CombatStats = {
  hp: number
  atk: number
  /** 每隔多少秒出手一次。越小越快。 */
  spd: number
}

/** 工人战斗属性 / 敌人弱点。物理 6 + 元素 6。 */
export type CombatAttrId =
  | 'sword'
  | 'polearm'
  | 'dagger'
  | 'axe'
  | 'bow'
  | 'staff'
  | 'fire'
  | 'ice'
  | 'lightning'
  | 'wind'
  | 'light'
  | 'dark'

/** 杂兵 2～3 弱点；精英 / 首领 3～4。由品质映射（本章 Boss 强制首领）。 */
export type EnemyRank = 'minion' | 'elite' | 'boss'

/** 主线敌人选目标规则。表在 `combatTarget.ts`，每次出手按阶级权重抽，订单可钉死。 */
export type EnemyTargetRuleId =
  | 'all'
  | 'rand1'
  | 'rand2'
  | 'rand3'
  | 'lowestHp'
  | 'highestHp'
  | 'workshopBias'
  | 'frontlineBias'
  | 'sameStation'
  | 'cleave2'

export type CombatFighter = CombatStats & {
  id: string
  label: string
  hpMax: number
  /** 下一次出手墙钟。 */
  nextActAt: number
  /** 出战工人带上自己的属性；敌人忽略。 */
  combatAttrs?: CombatAttrId[]
  /** 本场开战消耗的符文；敌人忽略。战后清空。 */
  runeId?: RuneItemId
  /** 经增援上场，不是开场选人。 */
  reinforced?: boolean
  /** 增援后尚未打出第一击。 */
  reinforceHitPending?: boolean
  /** 先手探弱徽记是否已触发过首击。 */
  scoutedOnce?: boolean
}

export type CombatLogEntry = {
  at: number
  text: string
}

export type CombatOutcome = 'win' | 'lose'

/** 行军 → 交战 → 凯旋 / 溃退。旧档缺字段且仍在打，视为 `fighting`。 */
export type CombatPhase = 'marchOut' | 'fighting' | 'marchHomeWin' | 'marchHomeLose'

/** 战中倒地，或战斗结束时尚未入场的人。到点才回休息。 */
export type CombatReturnee = {
  id: string
  /** 归来完成墙钟。 */
  until: number
  startedAt: number
  /** `down` 溃退；整队胜负用 win / lose。 */
  reason: 'down' | 'win' | 'lose'
  /** 到点写回的 HP（绷带之前）。 */
  hp: number
  label: string
}

/** 增援已离休息、尚未入编。 */
export type CombatIncoming = {
  id: string
  arrivesAt: number
  startedAt: number
  runeId?: RuneItemId
  reinforced: boolean
  /** 临时助战不在花名册里，行军期间留一份快照。 */
  guest?: Worker
}

/** 行军倒计时结束才真正开打时用的参数。 */
export type CombatMarchPlan = {
  chapter: number
  runes: Partial<Record<string, RuneItemId>>
  stats?: CombatStats
  shield?: number
  timeoutS?: number
  guests?: Worker[]
}

/** 敌人卡上的一场战斗快照。出战不算派驻；归来结束才把人放回休息。 */
export type EnemyCombat = {
  startedAt: number
  timeoutAt: number
  workerIds: string[]
  workers: CombatFighter[]
  enemy: CombatFighter
  logs: CombatLogEntry[]
  outcome: CombatOutcome | null
  /** 开战时掷出的破防盾上限。旧档缺字段开战 / 步进时补。 */
  shieldMax?: number
  /** 当前剩余盾。命中几种弱点扣几；到 0 破防。 */
  shield?: number
  /** 破防硬直结束墙钟。未破防或缺字段为 null。 */
  stunnedUntil?: number | null
  /** 本场已用过洞悉（任一携带者揭 1 条）。 */
  insightUsed?: boolean
  /** 开战 / 增援消耗的符文，倒下离场后仍用来结算血酬。 */
  runeLoadout?: Partial<Record<string, RuneItemId>>
  /** 缺省且 `outcome` 为空：旧档进行中，视为交战。 */
  phase?: CombatPhase
  phaseStartedAt?: number
  phaseEndsAt?: number
  returning?: CombatReturnee[]
  incoming?: CombatIncoming[]
  marchPlan?: CombatMarchPlan
  /** 本场战斗是否已投过一次急援药剂。 */
  emergencyPotionUsed?: boolean
  /** 酋长战吼持续截止时间戳（ms）。 */
  warcryUntil?: number
  /** 酋长战吼下次可用时间戳（ms）。 */
  warcryNextAt?: number
}

export const WORKER_RACE_IDS = [
  'orc',
  'troll',
  'tauren',
  'bloodElf',
  'goblin',
  'forsaken',
  'pandaren',
  'nightborne',
  'highmountainTauren',
  'magharOrc',
  'zandalariTroll',
  'vulpera',
  'voidElf',
  'earthen',
  'dracthyr',
  'ogre',
  'centaur',
  'naga',
  'murloc',
  'kobold',
] as const
export type WorkerRaceId = (typeof WORKER_RACE_IDS)[number]

export type Worker = {
  id: string
  name?: string
  /**
   * 种族。招募 / 合成 / 助战随机；旧档缺字段按 id 补，不改已有名字。
   */
  race?: WorkerRaceId
  /** 旧档生活职业。读档可带，不再产生效果。 */
  classId?: ClassId
  /** 1～10。抽人默认白档；旧档缺字段 hydrate 补 1。 */
  qualityTier: QualityTier
  assignment: StationId | null
  /** 旧个人食物槽。hydrate 把余粮退回物资后清空，不再用于进食。 */
  foodSlot: FoodSlot | null
  /**
   * 入休息吃到的短时生产效果，不占食物槽。
   * 旧档缺字段视为没有。
   */
  foodBuff?: { itemId: RestFoodId; expiresAt: number } | null
  /** 熟食：下一次派工耗时 −10%，走完一轮清掉。旧档缺字段视为没有。 */
  foodCycleCut?: boolean
  /** 苦工常驻部落徽记槽（紫档开1槽，金档开2槽）。 */
  emblems?: import('./emblems').EmblemId[]
  /** 烤肉：下一次成功产出 +1，成功出货后清掉。旧档缺字段视为没有。 */
  foodExtraOutput?: boolean
  /**
   * 香料炖：此 sim 秒之前，在岗掉血减半。
   * 旧档缺字段视为没有。
   */
  workshopResistUntil?: number | null
  /**
   * 猎人肉串：此 sim 秒之前，在岗不掉血、不记劳损。
   * 旧档缺字段视为没有。
   */
  dutyGuardUntil?: number | null
  /** 当前生命。hydrate 缺字段则按表满血。 */
  hp: number
  hpMax: number
  /**
   * 战斗等级。从 1 起。只改 HP / ATK / SPD，不改生产 / 品质。
   * 旧档缺字段 hydrate 为 1。抽人 / spawn 默认 1。
   */
  level: number
  /** 当前级内经验。仅战胜领战利品发放。旧档缺字段 hydrate 为 0。 */
  xp: number
  /**
   * 战斗属性。槽数看品质：白 0、绿蓝青 1、紫及以上 2。
   * 同工人不重复。旧档缺字段 hydrate 按品质掷点；白档空数组。
   */
  combatAttrs: CombatAttrId[]
  /**
   * 工坊劳损累计。站点掉血词条按进度或完成后写入，≥1 时扣 floor 血并减债。
   * 工人界面底色读 hp - fatigueDebt。旧档缺字段 hydrate 为 0。
   */
  fatigueDebt: number
  /**
   * 新抽工人徽记。仅 `recruitWorker` 成功写入 true；对该工人任意操作清回 false。
   * 旧档缺字段 hydrate 为 false。
   */
  isNew: boolean
  /**
   * 开战弹框临时助战。不进花名册、不入存档、不领持久 XP。
   * 只活在本场选人 / 开战入参里。
   */
  guest?: boolean
  /**
   * 药剂效果。喝下时只打在营地的人身上，派到站上仍带着走。
   * 缺字段视为没有。
   */
  potion?: WorkerPotionBuff | null
}

export type MiningNodeState = {
  categoryId: CategoryId
  nodeHp: number
  nodeHpMax: number
  /** 挖空后恢复完成的 elapsedS；未空为 null */
  recoverAt: number | null
}

export type StationState = {
  progress: number
  stallReason: StallReason | null
  completed: number
  resonanceStreak: number
  stationXp: number
  stationLevel: number
  selectedCategory: CategoryId
  unlockedCategories: CategoryId[]
  /** 最近一次升级 / 解锁文案，query 当 progress 提示。 */
  progressNotice: string | null
  /** 当前选中矿的节点。其它品类存在 miningNodes。 */
  miningNode?: MiningNodeState | null
  /** 各矿品类节点，切换渔场式换矿时保留恢复倒计时。 */
  miningNodes?: Partial<Record<Extract<CategoryId, 'copper' | 'iron' | 'mithril'>, MiningNodeState>>
  /** 最近一次采集结算文案（空杆 / 遇险 / 挖空）。 */
  gatherNotice?: string | null
  /** 狩猎遇险短暂停手：恢复推进的 elapsedS；未暂停为 null。 */
  gatherPauseUntil?: number | null
  /** 最近一次制造结算文案（软失败 / 铭成）。 */
  craftNotice?: string | null
  /** 站内连招 / 毒雾 / 挫败。旧档缺字段 hydrate 为零。不再参与掉血。 */
  fatigueCombo: StationFatigueCombo
  /**
   * 本时段掉血词条，0～3 条，种类不重复。
   * 缺字段或窗口过期时按当前站等级重抽。
   */
  wearAffixes: StationWearKind[]
  /** 词条所属的 8 小时窗口。-1 表示还没抽过。 */
  wearWindow: number
  /** 本轮已经结算过的进度比例（0～1），持续损耗按这个增量扣。 */
  wearCredited: number
  /** 本轮随机惊吓是否已经触发。一轮最多一次。 */
  wearScareHit: boolean
  /** 自动线：无限排队。一轮做完回营地队尾，再拉满血队首。名额见 `autoLineQuota`。 */
  auto: boolean
  /** 手动站剩余轮数，含正在干的这一轮。最多 5。 */
  manualRounds: number
  /** 炼金 / 铭刻专注配方（激活时独享 50% 产出权重，未设则等概率均分）。 */
  focusItemId?: ItemId | null
}

/** 站点掉血词条。同一站可同时挂多条。 */
export type StationWearKind = 'dot' | 'scare' | 'finish'

/** 站内劳损连招。不跨站。不再参与掉血。 */
export type StationFatigueCombo = {
  /** 采药倦意 / 同菜连锅 / 深挖 / 连竿 */
  streak: number
  /** 烹饪当前菜（selectedCategory）；其它站可空 */
  key: string | null
  /** 锻造软失败挫败层，下次成功清算 */
  frustration: number
  /** 炼金站级毒雾层，停产衰减 */
  fog: number
}

export type SoftFailRoll = {
  chance: number
  outcome: 'ok' | 'softFail'
}

export type HazardRoll = {
  /** 表驱动失败率 */
  chance: number
  outcome: 'ok' | 'hazard'
}

export type GameMessage = {
  id: string
  createdAt: number
  title: string
  body: string
  read: boolean
}

export type TreasureId = 'sandGold' | 'jewel' | 'jade'

/** 旧洞种类。只在还没换成矿种的洞上有效，掉落仍按这种偏斜。 */
export type TreasureKind = TreasureId

/** 新洞矿种。铜矿 50%、铁矿 35%、秘银 15%。 */
export type MineVein = 'copper' | 'iron' | 'mithril'

/** 珠宝悬赏目标。矿石三种，或荒晶。 */
export type BountyTarget = MineVein | 'wildCrystal'

/** 夺宝带进工坊物资的东西。和采矿站是同一批库存。 */
export type TreasureHaulId = 'ore' | 'ironOre' | 'mithrilOre' | 'wildCrystal'

/** 其他玩家的快照守军。不是 NPC，也不读实时联机。 */
export type TreasureShadow = {
  id: string
  name: string
  level: number
  hp: number
  hpMax: number
  atk: number
  spd: number
  runeId: RuneItemId
}

/** 玩家抢夺中的连环 1v1。queue[0] 对 shadows[0]。 */
export type TreasureRaid = {
  queue: string[]
  /** 开战时攻方槽，最多 3。null 是开局就空。死后不改这份名单。 */
  attackSlots: (string | null)[]
  /** 开战时守方影子 id，最多 3。null 是开局就空。 */
  defendSlots: (string | null)[]
  /** 与攻方槽对齐的开战血量。空槽为 0，死后不改。 */
  attackSlotHp: number[]
  attackSlotMax: number[]
  /** 与守方槽对齐的开战血量。空槽为 0，死后不改。 */
  defendSlotHp: number[]
  defendSlotMax: number[]
  garrison: number
  atkHp: number
  atkMax: number
  atkAtk: number
  atkSpd: number
  atkNext: number
  defHp: number
  defAtk: number
  defSpd: number
  defNext: number
  runes: Partial<Record<string, RuneItemId>>
  /** 缺省视为已在交战（旧档）。 */
  phase?: CombatPhase
  phaseStartedAtS?: number
  phaseEndsAtS?: number
  /** 倒地或未入场的人，到点才离开这洞。 */
  returning?: TreasureRaidReturnee[]
  /** 胜方仍在归来的名单。整队归来结束才占领。 */
  victors?: string[]
  /**
   * 本场已押、尚未结算的砂金。打赢或洞提前消失退回，打输没收。
   * 旧档缺字段当 0，不补押、不退。
   */
  stakeSand?: number
  /** 本场被袭是否已花珠宝增援。旧档缺字段当没有；抢夺场上的标记只保留，不能再增援。 */
  reinforced?: boolean
  /**
   * 我方洞被袭。队列仍是我方工人，影子仍在守军位，结算沿用连环 1v1。
   * 画面上我方是守方、影子是攻方。旧档缺字段当不是来袭。
   */
  incoming?: boolean
  /**
   * 这场被袭开战时加固还在。守方和本场增援的战斗血乘 1.5。
   * 打完不因此清掉矿洞上的倒计时。旧档缺字段当没有。
   */
  fortified?: boolean
}

export type TreasureRaidReturnee = {
  id: string
  untilS: number
  startedAtS: number
  hp: number
  reason: 'down' | 'win' | 'lose'
}

export type TreasureMine = {
  id: string
  /**
   * 旧洞：砂金 / 珠宝 / 古玉，按旧权重只掉宝物。
   * 新洞是 null，矿种看 `vein`。
   */
  kind: TreasureKind | null
  /** 新洞矿种。旧洞和荒晶宝藏洞是 null。 */
  vein: MineVein | null
  /** 宝藏洞的悬赏目标。普通洞和旧洞是 null。 */
  bounty: BountyTarget | null
  /** 我方在这洞挖出的矿石个数。守军挖不加。 */
  dugOre: number
  /** 我方在这洞挖出的荒晶个数。 */
  dugCrystal: number
  reserve: number
  reserveMax: number
  bornAtS: number
  expiresAtS: number
  /** `shadow` 敌人驻守，`player` 我方开采，`empty` 放弃后的无人矿。 */
  owner: 'shadow' | 'player' | 'empty'
  /**
   * 整洞共用的守方头像，`PLAYER_AVATAR_IDS` 之一。
   * 新刷有守军时用矿洞骰抽一个；缺字段按洞 id 稳定。我方开采 HUD 不读这份。
   */
  ownerAvatarId: string
  crewIds: string[]
  shadows: TreasureShadow[]
  /** 矿洞弱点。工人属性命中则该人开采快 1 秒。不参与抢夺战斗结算。 */
  weaknesses: CombatAttrId[]
  /** 已揭开的弱点。新洞和旧档缺字段为空，卡面其余格显示问号。开采加速不看这份。 */
  revealedWeaknesses: CombatAttrId[]
  raid: TreasureRaid | null
  digCharge: Partial<Record<string, number>>
  /**
   * 在线和平开采累计的秒。满一个判定周期清零再掷。
   * 旧档缺字段当 0，读档后不立刻来袭。
   */
  assaultChargeS: number
  /** 预警结束的游戏秒。没有预警是 null。 */
  assaultWarnAtS: number | null
  /** 预警期间生成、尚未进洞的来袭影子。 */
  assaultParty: TreasureShadow[]
  /** 这一波来袭共用的头像。没有是 null。 */
  assaultAvatarId: string | null
  /**
   * 加固结束的游戏秒。到点或没有是 null。
   * 旧档 `fortified: true` 且没有这个字段时，读档从当前游戏秒起算 30 分钟。
   */
  fortifyUntilS: number | null
  /**
   * 陷阱结束的游戏秒。到点或没有是 null。旧档缺字段当没有。
   */
  trapUntilS: number | null
}

export type TreasureMineState = {
  nextId: number
  /** 矿洞自己的掷骰，不推进工坊 `rngState`。 */
  roll: number
  vault: Partial<Record<TreasureId, number>>
  mines: TreasureMine[]
  /**
   * 古玉战旗等级，0～5。旧档缺字段当 0。
   * 只改之后新刷洞的储量和守军等级，以及开采人数上限、顶栏头像框。
   * 来袭计时、预警、加固和陷阱记在各个矿洞上，不放在这一级。
   */
  bannerLevel: number
  /**
   * 已挂的珠宝悬赏。没有是 null。
   * 下一座新刷的洞变成宝藏洞后清空。旧档缺字段当没有。
   */
  bounty: BountyTarget | null
  /**
   * 夺宝累计带出的矿石和荒晶。只统计我方开采，不含采矿站。
   * 旧档缺字段当空。
   */
  haul: Partial<Record<TreasureHaulId, number>>
  /**
   * 北京时间日期。当天带出的宝物记在 `dayHaul`，0 点按名次发酋长经验。
   * 旧档缺字段当天开始计，不补昨天。
   */
  dayKey: string
  /** 今天带出的宝库件数（含守洞缴获）。0 表示今天没参与，日结不发经验。 */
  dayHaul: number
}

export type HerbPlotKind = 'barren' | 'common' | 'precious' | 'probe'

/** 8×8 的一块地。地下内容刷地时定死，除完才结算。 */
export type HerbPlot = {
  index: number
  kind: HerbPlotKind
  /** common 是物品 id；precious 是 low/mid/high；侦测地为空；荒芜为空。 */
  payload: string
  qty: number
  revealed: boolean
  cleared: boolean
  /** 假玩家 id。玩家在除时为空，工人看 `workerId`。 */
  weeder: string | null
  /**
   * 撞车或侦测见过、且仍在这块地上的对手。
   * 界面据此显示头像、名字和剩余血量。割完、被打死或离开后清空。
   * 旧档缺字段当没有。不改撞车和产出。
   */
  markedRivalId: string | null
  workerId: string | null
  progressS: number
  /**
   * 这块地的弱点，和矿洞同一套属性里的一条。
   * 没揭开也显示；揭开后是荒芜，或已经割完，不再显示。
   * 旧档缺字段时读档补一条，不重开地图。
   */
  weakness: CombatAttrId
  /**
   * 当前这一轮割草的总秒数。没人在割是 0。
   * 克制 120，不克制 180。旧档正在割的缺字段按 180 封住结束时间，不改已走进度。
   */
  durationS: number
}

export type HerbRival = {
  id: string
  name: string
  avatarId: string
  qualityTier: number
  score: number
  hp: number
  hpMax: number
  atk: number
  nextOnlineAtS: number
  /** 在线结束的游戏秒。离线是 null。到点后把手上的地除完再下线。 */
  onlineUntilS: number | null
  plotCap: number
  /**
   * 和苦工同一套战斗属性。命中草地弱点则这块按 2 分钟割。
   * 旧档缺字段按品质补，不改正在割的那块的结束时间。
   */
  combatAttrs: CombatAttrId[]
}

/** 离线追赶期间攒的割草汇报。在线不写，读档清掉。 */
export type HerbOfflineNote = {
  rankAtStart: number
  harvest: Partial<Record<string, number>>
  score: number
  /** 离线期间获得的侦测个数。 */
  probes: number
  bumps: number
  plotsLost: number
  rewards: string[]
}

export type HerbPvpState = {
  /** 割草自己的掷骰，不推进工坊 `rngState`。 */
  roll: number
  /** 北京时间日期 YYYY-MM-DD。跨过 0 点结算。 */
  dayKey: string
  plots: HerbPlot[]
  rivals: HerbRival[]
  stamina: number
  /** 距下一点体力已经走过的秒。满体力时是 0。 */
  staminaAccS: number
  /**
   * 体力刻度。2 = 上限 100、除草花 10、每 3 分钟回 1。
   * 已有棋盘缺字段或更小时，读档把体力 ×10，并把旧 30 分钟计时折进新的 3 分钟一格。
   */
  staminaRev: number
  /** 侦测个数。点一块地揭开以它为中心的 3×3。 */
  probes: number
  /**
   * 侦测刻度。2 = 旧的 1 格 / 2 格 / 4 格已清掉，个数定为开局的 3 个。
   * 缺或更小的棋盘只迁一次，不按旧个数相加。
   */
  probeRev: number
  playerScore: number
  /** 这一段希望同时在线的假玩家，5～8。 */
  onlineTarget: number
  targetUntilS: number
  /** 最近一次日结发给玩家的奖励文案。没有是空串。 */
  lastRewardText: string
  offline: HerbOfflineNote | null
  /** 当日玩家已完成除草的块数（跨日清零）。 */
  dayCleared?: number
  /** 当日已领取的即时进度宝箱档位（1 / 2 / 3）。 */
  dayMilestonesClaimed?: number[]
}

/** 限时商人的一笔货。 */
export type TravelingMerchantLine = {
  itemId: ItemId
  qty: number
}

/** 一次到访只收这一单。 */
export type TravelingMerchantOrder = {
  lines: TravelingMerchantLine[]
  diamonds: number
}

export type MerchantGoldGoodId = 'greenRecruit' | 'herbProbe' | 'rarePotion' | 'rareRune'

/**
 * 工坊限时商人。时间都是 `elapsedS`。
 * 不在场时 `until` 与 `order` 为空，`nextCheckAt` 是下一次必出或掷骰。
 */
export type TravelingMerchantState = {
  debutDone: boolean
  nextCheckAt: number
  until: number | null
  unseen: boolean
  order: TravelingMerchantOrder | null
  /** 本趟到访已在金币货架买过的次数，下次到访重置。 */
  goldShopBought?: Partial<Record<MerchantGoldGoodId, number>>
}

export type Save = {
  /** 探索 / 黑心商人购买扣金；当铺典当 / 收购 / 部分敌人与商场订单加金。 */
  gold: number
  /** 抽工人消耗。新档见起始钻石。悬赏 / 商场部分订单掉落。 */
  diamonds: number
  /** 还剩几次免费抽苦工。新档 `FREE_RECRUIT_COUNT`，用完为 0。 */
  freeRecruitLeft: number
  /** 我方玩家显示名。新档与缺字段 / 空串为「见习勇者」；已有非空自定义名 hydrate 保留。 */
  playerName: string
  /** 顶栏头像。`PLAYER_AVATAR_IDS` 之一；新档与缺字段 / 未知值是 `helm`。 */
  playerAvatarId: string
  /**
   * 怪物图鉴。点亮 / 交单 / 进度奖 / 专属碎片与小外观。
   * 碎片不进工坊物资。旧档缺字段 hydrate 只点亮已见已交，不补发首次钻。
   */
  monsterCodex: import('./monsterCodex').MonsterCodexState
  /**
   * 苦工种族图鉴进度奖。按已解锁种族数领一次。
   * 旧档缺字段 hydrate 为空进度，已达档位可补领，不补发点亮钻。
   */
  raceCodex: import('./raceCodex').RaceCodexState
  /** 站间物资数量。旧档字段名仍叫 bank；无容量。 */
  bank: Partial<Record<ItemId, number>>
  /**
   * 营地当前伙食。残血工人进入休息时从物资扣 1 份。
   * 缺省 null 表示未选。
   */
  restFoodId: RestFoodId | null
  workers: Worker[]
  stations: Record<StationId, StationState>
  lastTick: number
  elapsedS: number
  /** 存档版本。对不上就整档丢弃，重新开一局。 */
  saveVersion: number
  nextWorkerId: number
  /** 悬赏单板，只放敌人。格数由 `battlefieldSlotCount` 决定：初始 2、封顶 4。 */
  encounters: Encounter[]
  /** 商场订单板，只放交易单。格数由 `marketSlotCount` 决定：初始 2、封顶 4。旧档缺字段由 hydrate 从混合板拆出。 */
  marketEncounters: Encounter[]
  /** 主线章节。从 1 起；旧档缺字段 hydrate 为 1。 */
  mainChapter: number
  /**
   * 本章已成功领取的敌人格战利品次数（0 起）。
   * 到 10 后下一张新刷出的敌人是本章 Boss；领 Boss 战后清零并进下一章。
   * 旧档缺字段 hydrate 为 0。
   */
  mainLootClaims: number
  /**
   * 左下悬浮主线当前步。任何时候只有这一条，顺序写死。
   * 领完后步号不再显示浮层。版本不对的存档整档丢弃，不再按旧步号跳过。
   */
  guideQuestStep: number
  /** 引导表版本。9 = 当前确认清单。读档只盖成当前 REV，不按旧 REV 重落步号。 */
  guideQuestRev: number
  /** 是否已从营地药剂槽点用过。身上仍挂着药效也算用过。 */
  guideQuestPotionUsed: boolean
  /** 是否已在选人面板点开过符文槽。hydrate 缺字段为 false。 */
  guideQuestRuneOpened: boolean
  /**
   * 已经开放的模块。主线「升到酋长 N 级」领奖或被跳过后写入。
   * 站 id 与模块 id 相同的（炼金 / 狩猎 / 烹饪 / 采矿 / 铭刻）也写在这里。
   */
  openedModules: string[]
  /** 玩家点进过的新入口。有了就不再显示红点。 */
  seenModules: string[]
  /**
   * 1 = 功能由主线领奖开启。
   */
  mainlineUnlockRev: number
  /** 旧档待弹的「新玩法开放」卡片。读档时清空，不再弹出。 */
  moduleUnlockQueue: string[]
  /**
   * 跳过位图，容量见 `GUIDE_SKIP_CAP`。当前档是 3 个 31 位字。
   */
  guideQuestSkipMask: number | number[]
  /** 已跳过、不发奖的主线任务 id。 */
  guideQuestSkipped: string[]
  /** 开放后曾经达成过的任务 id。日切或离岗后仍可领。 */
  guideQuestMet: string[]
  /** 不随日切、换板清掉的主线累计。 */
  guideQuestStats: import('./mainlineStats').GuideQuestStats
  /**
   * 是否已提示过工坊在岗体力导致效率下降。
   * 账号首次在岗效率跌破 100%（残血 / 空血）漂一次；hydrate 缺字段为 false。
   */
  workshopHpEfficiencyTipShown: boolean
  /**
   * 是否已成功合成过至少一次。工坊上方不再显示合成提示。
   * hydrate 缺字段为 false。
   */
  fuseDragTipDone: boolean
  /**
   * 已解锁、可招募 / 合成随机到的苦工种族。
   * 开局兽人、巨魔、牛头人。合出指定品质种族后解锁下一族。
   * 旧档缺字段：开局三族 + 名册里已有的族。
   */
  unlockedWorkerRaces: WorkerRaceId[]
  /**
   * 合出金色苦工后按序解锁食人魔→半人马→纳迦→鱼人→狗头人的进度，0～5。
   * 旧档缺字段按已解锁金链种族从前往后补。
   */
  goldRaceUnlockStep: number
  /**
   * 是否已在集市板成交过至少一单。悬赏领战利品不算。
   * 字段名沿用旧档。1 级只因悬赏领奖而写成 true 的，读档时清掉。
   */
  starterCopperPawnDone: boolean
  /** 工匠委托留下的工坊产量加成；到期后不算。 */
  workshopBuff: WorkshopBuff | null
  /** 成功探索次数，驱动下一板种子。费用看章节和 `exploreAttemptsInChapter`。 */
  exploreCount: number
  /**
   * 本章已成功探索次数。费用在章节底数上按这个加，进下一章清零。
   * 旧档缺字段时 hydrate 用 `exploreCount`，避免第 1 章已爬过的阶梯被抹掉。
   */
  exploreAttemptsInChapter: number
  departCount: number
  lastDepartAt: number | null
  /** 消息箱。离线收益等写入这里，不再强弹顶栏。 */
  messages: GameMessage[]
  nextMessageId: number
  /** 成功离线追赶次数（seconds > 0）。 */
  offlineCount: number
  /** 采集 / 铭刻掷骰种子。缺字段 hydrate 为 1。 */
  rngState: number
  /** 旧档锻造成品队列。hydrate 转荒晶后清空，新档不写。 */
  forgedTools: ForgedTool[]
  /**
   * 工人色表版本。2 = 白为首、无灰、粉在橙红之间。
   * 缺字段或小于 2 视为旧灰表，hydrate 迁一次后盖成 2。
   */
  workerQualityRev: number
  /**
   * 酋长等级。由 `knightXp` 按升级表决定，不再等于站等级之和。
   * 每升 1 级发 1 灵感。
   * 旧档没有 `knightXp` 时保留这份等级；缺等级才按旧公式 `1 + sum(stationLevel - 1)` 定一次。经验从该级 0 起，不补发灵感，等级不回落。
   */
  knightLevel: number
  /** 当前级内的酋长经验。升到下一级后扣掉门槛。旧档缺字段为 0。 */
  knightXp: number
  /** 账号级灵感。新档 START_TECH_POINTS；骑士等级每升 1 级 +1。读档只保留已有数字。 */
  techPoints: number
  /**
   * 已点亮的科技 id（`techLevels[id] >= 1`）。三页签各自成串，买任意 1 个开上一层，同行可补买。
   * 旧档缺字段为 []；hydrate 时原 id 会写成 `techLevels[id] = 1`。
   */
  unlockedTechIds: TechId[]
  /**
   * 各科技已点次数。0 / 缺省 = 未买。hydrate 会按节点 `maxLevel` 夹紧。
   * 旧档只有 `unlockedTechIds` 时，对得上的 id 记 1 级。
   */
  techLevels: Partial<Record<TechId, number>>
  /**
   * 营地 4 个药剂装配槽。只记种类，数量读物资。
   * 点槽只打营地苦工；营地没人不扣瓶。旧档缺字段 hydrate 为空槽。
   */
  potionSlots: PotionSlots
  /** 工坊限时商人。新档 5 分钟后必出一次，之后每 5 分钟 5% 再出。 */
  travelingMerchant: TravelingMerchantState
  /**
   * 主线地牢：按游戏日掷 3 词缀、1 次开战。独立战斗，不进悬赏板、不被探索刷新。
   * 游戏日切强制刷新（先自动发未领宝箱 / 日切判败），旧档缺字段 hydrate 补当天词缀。
   * 旧档若只存 2 条，当日实例保留，下一次日切再掷满 3 条。
   */
  dungeon: DungeonState
  /**
   * 夺宝矿洞。本地最多 4 洞。守军是其他玩家快照，不是联机实时，也不是 NPC。
   * 旧档缺字段 hydrate 出空池再补满。
   */
  treasureMines: TreasureMineState
  /**
   * 割草。玩家与 49 个假玩家一组，8×8 除草。工坊采药站不走这里。
   * 旧档缺整段 hydrate 出满体力（100）、侦测 3 个、空分数的新局。
   * 已有棋盘按 `staminaRev` 迁一次体力，不重开地图。
   * 旧的三种侦测直接清掉，新侦测定为 3 个，记在 `probeRev`，只迁一次。
   */
  herbPvp: HerbPvpState
  /**
   * 困兽。玩家与 19 名假玩家一组，每天北京时间 0 点重分组，共打一头。
   * 旧档缺整段 hydrate 出当天满血困兽、满体力、空伤害，不补昨日奖。
   */
  beastPvp: BeastPvpState
  /** 待出战预约集结队列。苦工在岗或回血时勾选确认进入此队列，空闲满血后自动发兵。 */
  mobilizations?: MobilizationOrder[]
  /** 部落日常委托板：3 槽位可无限循环交付短线目标，独立种子不干扰主随机流。 */
  dailyCommissions?: DailyCommissionState
  /** 苦工常驻部落徽记背包与重铸粉。 */
  emblemInventory?: Partial<Record<import('./emblems').EmblemId, number>>
  emblemDust?: number
  /** 血统锁定符（合成时 100% 锁定主苦工种族）。 */
  bloodlineLocks?: number
  /** 营地合成是否自动消耗血统锁定符。 */
  fuseLockBloodline?: boolean
  /** 每周词缀部落试炼塔进度。 */
  trialTower?: import('./trialTower').TrialTowerState
}

export type DailyCommissionKind =
  | 'stationCycles'
  | 'totalCycles'
  | 'combatDepart'
  | 'bountyOrExplore'
  | 'marketDeal'

export type DailyCommissionSlot = {
  id: string
  kind: DailyCommissionKind
  stationId?: StationId
  baseline: number
  target: number
  gold: number
  diamonds: number
  xp: number
}

export type DailyCommissionState = {
  seed: number
  nextId: number
  completedCount: number
  refreshReadyAtS: number
  slots: DailyCommissionSlot[]
}

export type MobilizeTarget =
  | { scene: 'bounty'; encounterId: string; mode: 'start' | 'reinforce' | 'loseReinforce' }
  | { scene: 'dungeon'; encounterId: string; mode: 'start' | 'reinforce' }
  | { scene: 'treasure'; mineId: string; kind: 'mine' | 'raid' | 'reinforce' }
  | { scene: 'herb'; plotIndex: number }
  | { scene: 'beast' }

export type MobilizationOrder = {
  id: string
  target: MobilizeTarget
  workerIds: string[]
  guests?: Worker[]
  runes?: Partial<Record<string, RuneItemId>>
  reservedItems?: Partial<Record<ItemId, number>>
  reservedVault?: Partial<Record<TreasureId, number>>
  createdAt: number
  readyHold?: boolean
}

export type BeastKind = 'boar' | 'wolf' | 'stag'

export type BeastReact = 'dodge' | 'interrupt' | 'cower'

export type BeastAttackSpec = {
  kind: 'normal' | 'heavy'
  aoe: boolean
  mul: number
  telegraphMs: number
  gapAfterMs: number
  /** 大于 0 时按目标 hpMax 的比例结算，不再乘攻击力。雷击用。 */
  hpFrac: number
}

export type BeastFightWorker = {
  id: string
  name: string
  hp: number
  hpMax: number
  atk: number
  spd: number
  accMs: number
  attrs: CombatAttrId[]
  /** 本场还没打出第一击。开战首击天赋用。旧档缺字段视为已经出过手。 */
  firstHitPending?: boolean
}

export type BeastTelegraph = {
  remainMs: number
  totalMs: number
  spec: BeastAttackSpec
}

export type BeastFight = {
  workers: BeastFightWorker[]
  /** 本场已经打了多久。 */
  elapsedMs: number
  normals: number
  gapMs: number
  goreMs: number
  lightningMs: number
  telegraph: BeastTelegraph | null
  dodgeNext: boolean
  /** 打断后，本场下一次攻击伤害 ×0.7。结算后清掉，不带到下一场。 */
  weakenNext: boolean
  /** 畏缩剩余毫秒。期间受到的伤害 ×0.5，打出的伤害 ×0.7。 */
  cowerMs: number
  openingMs: number
  auto: boolean
}

export type BeastRival = {
  id: string
  name: string
  avatarId: string
  damage: number
  nextFightAtS: number
  onlineUntilS: number | null
  nextOnlineAtS: number
  /** 下标是阶段。这一阶段已经用过打断、闪避或畏缩。 */
  reacts: Array<BeastReact | null>
}

export type BeastRecent = {
  atS: number
  text: string
}

export type BeastOfflineNote = {
  rankAtStart: number
  damage: number
  rewards: string[]
  lines: string[]
}

export type BeastPvpState = {
  /** 困兽自己的掷骰，不推进工坊 `rngState`。 */
  roll: number
  /** 北京时间日期 YYYY-MM-DD。跨过 0 点结算。时钟回拨不发奖。 */
  dayKey: string
  kind: BeastKind
  hp: number
  hpMax: number
  /** 五段长度，每段约 0.18–0.22，合计 1。 */
  segments: number[]
  /** 已经跨过的阶段线数，0–4。 */
  phase: number
  weakness: CombatAttrId
  killed: boolean
  stamina: number
  staminaAccS: number
  playerDamage: number
  /** 玩家每个阶段的打断 / 闪避 / 畏缩。跨场次保留，换阶段才空。 */
  reacts: Array<BeastReact | null>
  rivals: BeastRival[]
  onlineTarget: number
  targetUntilS: number
  recent: BeastRecent[]
  fight: BeastFight | null
  /** 右上角自动。自动只闪避，不打断、不畏缩。 */
  auto: boolean
  lastRewardText: string
  offline: BeastOfflineNote | null
  /** 当日玩家已发起困兽挑战的场次（跨日清零）。 */
  dayChallenges?: number
  /** 当日已领取的即时讨伐宝箱档位（1 / 2 / 3）。 */
  dayMilestonesClaimed?: number[]
}

export type EncounterQuality = 'gray' | 'green' | 'blue' | 'purple' | 'orange'

/** 工匠委托或酋长宴给整座工坊的临时产量加成。旧档缺 kind 当工匠加持。 */
export type WorkshopBuff = {
  mul: number
  endsAt: number
  kind?: 'artisan' | 'feast'
}

export type EncounterKind = 'enemy' | 'blackMerchant' | 'passerby' | 'pawn' | 'artisan' | 'bulkBuy'
/** @deprecated 旧名，等同 blackMerchant / passerby / pawn */
export type MerchantKind = 'blackMerchant' | 'passerby' | 'pawn'

export type EncounterNeedMap = Partial<Record<ItemId, number>>

type EncounterBase = {
  id: string
  label: string
  quality: EncounterQuality
  /** 商场限时单：过期墙钟。缺字段或已成交不当限时。 */
  timedUntil?: number | null
}

export type EnemyEncounter = EncounterBase & {
  kind: 'enemy'
  needs: EncounterNeedMap
  /** 战胜后点「战利品」发金币。与 lootDiamonds 互斥；钻石单为 0。 */
  lootGold: number
  /** 战胜后点「战利品」发钻石。与 lootGold 互斥；金币单或缺字段为 0。 */
  lootDiamonds?: number
  /** 旧两步流程残留。新档不写；仅 hydrate 用来让「已扣货未开战」免再扣。 */
  submitted?: boolean
  /** 成功开过战。统计用；主流程看 combat / lootClaimed。 */
  departed: boolean
  /** 旧行军墙钟。新档不写；hydrate 把「已出发未领奖」迁成胜可领。 */
  marchEndsAt?: number | null
  /** 当前/最近一场战斗。未开过为 null。 */
  combat: EnemyCombat | null
  lootClaimed: boolean
  /** 杂兵 / 精英 / 首领。决定弱点条数、超时与战斗倍率。 */
  enemyRank: EnemyRank
  /** 本章主线 Boss。领取战利品后进下一章。旧档 / 普通敌缺字段视为 false。 */
  chapterBoss?: boolean
  /** 真实弱点。卡面开战前按阶级预暴露（杂兵 2 / 精英 1 / 首领 0），命中未暴露项再揭示。 */
  weaknesses: CombatAttrId[]
  /** 已揭示弱点（含阶级初始暴露）。同一单交战中增援 / 战败后再增援仍保留；换新敌 / 刷掉本单清空。 */
  revealedWeaknesses: CombatAttrId[]
  /**
   * 钉死本单选目标规则。缺省则每次出手按阶级 + 品质权重表抽。
   * 旧档缺字段不补，开战现抽。
   */
  targetRuleId?: EnemyTargetRuleId
  /** 地牢单：下次轮转选目标规则的墙钟。 */
  targetRuleUntil?: number | null
  /** 主线地牢独立战，不进悬赏板。 */
  dungeon?: boolean
  dungeonPhase?: number
  dungeonPhaseReached?: number
  dungeonMechanic?: 'cleave' | 'workshopSmash' | 'enrage'
  dungeonPendingPhase?: boolean
  dungeonShieldBonus?: number
  /**
   * 悬赏敌人格词缀（与地牢共用词缀池，每卡 1 条）。商场单不写。
   * 探索刷新该格时重掷。旧档缺字段：非进行中的战斗卡 hydrate 补 1 条。
   */
  affixId?: DungeonAffixId
  /** 地牢单词缀，每单 2 条、互不重复。战斗与宝箱只读本单。 */
  affixIds?: DungeonAffixId[]
}

export type DungeonAffixId =
  | 'thickHide'
  | 'quickened'
  | 'heavyHands'
  | 'ironShield'
  | 'jagged'
  | 'richVein'
  | 'shortStun'
  | 'workshopRage'
  | 'slowReinforce'
  | 'dullEdge'

export type DungeonState = {
  day: number
  /** 日切刷新时锁定的主线章节。当日不随章节上涨重算。两单共享。 */
  chapter: number
  /** 固定 2 张：深渊狱卒（钻）、黑市掮客（金）。 */
  encounters: EnemyEncounter[]
  /** 每单当日开战次数。键为 encounter id。 */
  attemptsUsedById: Record<string, number>
}

export type BlackMerchantEncounter = EncounterBase & {
  kind: 'blackMerchant'
  buyGold: number
  buyOffers: EncounterNeedMap
  completed: boolean
}

/** 旧存档 kind。hydrate 会迁成 blackMerchant。 */
export type ShadyEncounter = BlackMerchantEncounter

export type PasserbyEncounter = EncounterBase & {
  kind: 'passerby'
  wants: EncounterNeedMap
  offers: EncounterNeedMap
  completed: boolean
}

export type PawnEncounter = EncounterBase & {
  kind: 'pawn'
  /** 可典当：玩家交出的物资。 */
  pawnWants: EncounterNeedMap
  /** 品质加成后的成交金。与 rewardDiamonds 互斥；钻石单为 0。 */
  rewardGold?: number
  /** 成交钻石。与 rewardGold 互斥；金币单或缺字段为 0。 */
  rewardDiamonds?: number
  completed: boolean
}

/** 旧存档 kind。hydrate 会迁成 pawn。 */
export type PawnshopEncounter = PawnEncounter

export type ArtisanEncounter = EncounterBase & {
  kind: 'artisan'
  wants: EncounterNeedMap
  /** 委托货币：与 rewardDiamonds 互斥。旧单多为 0（只给 buff）。 */
  rewardGold: number
  rewardDiamonds?: number
  buffMul: number
  buffDurationS: number
  completed: boolean
}

export type BulkBuyEncounter = EncounterBase & {
  kind: 'bulkBuy'
  wants: EncounterNeedMap
  rewardGold: number
  rewardDiamonds?: number
  completed: boolean
}

export type TradeEncounter =
  | BlackMerchantEncounter
  | PasserbyEncounter
  | PawnEncounter
  | ArtisanEncounter
  | BulkBuyEncounter

export type MerchantEncounter = BlackMerchantEncounter | PasserbyEncounter | PawnEncounter

export type Encounter = EnemyEncounter | TradeEncounter

export type Hint = {
  kind: 'bottleneck' | 'progress'
  text: string
}
