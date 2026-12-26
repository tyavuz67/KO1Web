// GitKo Living AI World Engine: 100 Smart Bots (50 Karus + 50 El Morad)
// Handles living Moradon merchants & upgraders, EXP grinding parties, Ronark Land/Ardream/Arena PK squads,
// smart player awareness (chat/buffs/heals/PMs/parties/trades), and dynamic world broadcasts.
(() => {
  const g = globalThis;

  // Verified OpenKO item numbers from assets/solo/items.json
  const GEAR_PRESETS = {
    warrior: [
      { slot: 1, item_num: 205003007 }, { slot: 4, item_num: 205001007 },
      { slot: 10, item_num: 205002007 }, { slot: 12, item_num: 205004007 },
      { slot: 13, item_num: 205005007 }, { slot: 6, item_num: 156210007 },
    ],
    warrior2: [
      { slot: 1, item_num: 205003008 }, { slot: 4, item_num: 205001008 },
      { slot: 10, item_num: 205002008 }, { slot: 12, item_num: 205004008 },
      { slot: 13, item_num: 205005008 }, { slot: 6, item_num: 149101227 },
    ],
    rogue: [
      { slot: 1, item_num: 245003007 }, { slot: 4, item_num: 245001007 },
      { slot: 10, item_num: 245002007 }, { slot: 12, item_num: 245004007 },
      { slot: 13, item_num: 245005007 }, { slot: 6, item_num: 111210007 },
      { slot: 8, item_num: 111110007 },
    ],
    archer: [
      { slot: 1, item_num: 245003007 }, { slot: 4, item_num: 245001007 },
      { slot: 10, item_num: 245002007 }, { slot: 12, item_num: 245004007 },
      { slot: 13, item_num: 245005007 }, { slot: 6, item_num: 168410007 },
    ],
    mage: [
      { slot: 1, item_num: 265003007 }, { slot: 4, item_num: 265001007 },
      { slot: 10, item_num: 265002007 }, { slot: 12, item_num: 265004007 },
      { slot: 13, item_num: 265005007 }, { slot: 6, item_num: 181110007 },
    ],
    priest: [
      { slot: 1, item_num: 285003007 }, { slot: 4, item_num: 285001007 },
      { slot: 10, item_num: 285002007 }, { slot: 12, item_num: 285004007 },
      { slot: 13, item_num: 285005007 }, { slot: 6, item_num: 146210007 },
      { slot: 8, item_num: 179101297 },
    ],
  };

  const MERCHANT_CATALOG = [
    [156210007, 45000000, 1], [156210008, 135000000, 1], [111210007, 48000000, 1],
    [111110007, 18000000, 1], [181110007, 36000000, 1], [168410007, 29000000, 1],
    [146210007, 34000000, 1], [149101227, 92000000, 1], [179101297, 68000000, 1],
    [205001007, 22000000, 1], [205002007, 19000000, 1], [205003007, 14000000, 1],
    [245001007, 24000000, 1], [245002007, 20000000, 1], [265001007, 15000000, 1],
    [285001007, 16000000, 1], [379021000, 1250000, 20], [379025000, 1350000, 10],
    [381001000, 45000, 25], [379099000, 9500, 30], [320310126, 250000000, 1],
    [340410109, 210000000, 1], [330110255, 190000000, 1],
  ];

  const KARUS_NAMES = [
    'KralWarrior', 'xShadowBlade', 'KarusMageTR', 'BufferBaba', 'AsasKral',
    'RebornOrc', 'BuzPrensi', 'KaosEfendisi', 'AnkaPriest', 'KaraSovalye',
    'TurkoAsas', 'EfendiWarr', 'DarkTuarek', 'ZehirOkcu', 'KanliBalta',
    'DeliKurian', 'OrkSamani', 'DemirYumruk', 'GeceAvcisi', 'AtesBuyucusu',
    'KuzeyKurtu', 'OlumMelegi', 'SertCocuk', 'VahsiOrk', 'PazarciEmmi',
    'TicaretUstasi', 'AnvilKrali', 'UygunFiyat', 'Kelepirci', 'NoahAvcisi',
    'BowlKrali', 'SpikeMaster', 'SupernovaTR', 'CansizPriest', 'TankBaba',
    'LufersonGenc', 'ApostleCisi', 'UrukAvcisi', 'EslantKrali', 'CzYamyami',
    'ArdreamBeyi', 'KurianTR', 'DarbeVuran', 'GaddarAsas', 'KeskinNisan',
    'BuyuUstasi', 'YikilmazWarr', 'KutsalSifa', 'KaraFirtina', 'SonSavasci',
  ];

  const ELMO_NAMES = [
    'SirArthur', 'HolyLight', 'ElmoAsas', 'NovaQueen', 'BladeMaster',
    'HealMePls', 'AresKing', 'EagleEyeTR', 'ValkyrieX', 'PaladinCan',
    'GoldenSword', 'LightMage', 'JusticeBow', 'SacredPriest', 'BraveHeart',
    'SilverArrow', 'StormKnight', 'PhoenixFlame', 'AngelTouch', 'AresLegend',
    'RoyalMerchant', 'ElmoTüccar', 'BuscuAbi', 'ChitinSatan', 'UpgradePro',
    'RaptorBayi', 'ItemCenneti', 'BowlAvcisi', 'KritikVurus', 'MeteorRain',
    'DbPriest', 'AsasGirl', 'OkcuKral', 'SovalyeBerk', 'KardelenTR',
    'ElMoradBeyi', 'KoboldAvci', 'AshKnightTR', 'DarkMarePro', 'EslantHeal',
    'ArdreamKing', 'PorutuGucu', 'DemirKalkan', 'YildirimMage', 'SifaciEce',
    'GokhanWar', 'CesurYurek', 'KutsalKilic', 'SonSovalye', 'AydinlikOk',
  ];

  const CLANS = {
    1: [
      { id: 101, name: 'OttomanEmpire', grade: 1, cape: 11 },
      { id: 102, name: 'BloodBrothers', grade: 2, cape: 14 },
      { id: 103, name: 'HellGuards', grade: 3, cape: 12 },
      { id: 104, name: 'ShadowsTR', grade: 4, cape: 16 },
      { id: 105, name: 'ChaosArmy', grade: 5, cape: 18 },
    ],
    2: [
      { id: 201, name: 'KnightsOfAres', grade: 1, cape: 10 },
      { id: 202, name: 'RoyalCrusade', grade: 2, cape: 13 },
      { id: 203, name: 'HolyTemplars', grade: 3, cape: 15 },
      { id: 204, name: 'PhoenixGuard', grade: 4, cape: 17 },
      { id: 205, name: 'ValkyrieClan', grade: 5, cape: 11 },
    ],
  };

  const SHOP_TITLES = [
    'WTS +7 Raptor / Shard / Chitin ucuz!',
    'BUS 1.25m & Upgrade Sc Satis',
    '+7/+8 Itemler Gel Vatandas',
    'Toptan Chitin & Crimson +7',
    'Unique Taki & Silah Pazari',
    'En Ucuz Scroll & Pot Burada',
    'Pazarlik Olur PM At Kral',
  ];

  const IDLE_CHATS = {
    merchant: [
      'Raptor +7 ve Shard +7 tezgahda gelin!',
      'BUS lazim olan ceksin 1.25m dip fiyat.',
      'Chitin +7 set parcalari pazarda beyler.',
      'Takas veya indirim icin PM atabilirsiniz.',
    ],
    anvil: [
      'Hadi bismillah +7 deniyorum!',
      'Anvil bugun cok yakiyor aman dikkat :(',
      'Kim +8 basti az once tebrikler!',
    ],
    city: [
      'Selamun aleykum Moradon ahalisi!',
      'CZ cikacak var mi pt kuralim?',
      'Bankaya ugrayip Eslant geciyorum.',
      'Pazarlar bayagi canli bugun.',
    ],
    exp: [
      'Moblar guzel exp veriyor seri devam!',
      'Priest canimiza yetisiyorsun kralsin.',
      'Drop duserse paylasiriz gencler.',
      'Pt +1 yer var mi diye soran yazsin!',
    ],
    pk: [
      'Bowl temiz degil dikkatli ilerleyin!',
      'Karsi irk cok kalabalik arkadan dolasalim.',
      'Tek yemeyin pot basin devam!',
      '1v1 gel korkma!',
    ],
    arena: [
      'Arenada vs atacak var mi?',
      'Guzel hasar cikti eline saglik!',
      'Pot basmak yok saf bilek vs!',
    ],
  };

  const hash = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  };
  const rand = (seed) => {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const pick = (arr, r) => arr[Math.floor(r * arr.length) % arr.length];
  const dist = (x1, z1, x2, z2) => Math.hypot(x1 - x2, z1 - z2);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function baseClassFor(cls) {
    const c = Number(cls) || 1;
    if (c >= 13) return 13;
    if (c <= 4) return c;
    return [0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4][c] || 1;
  }

  function buildBotRoster(getItemFn) {
    const bots = [];
    // Allocation per nation (total 50 Karus + 50 El Morad = 100):
    // 0..6   (7): Moradon Merchants
    // 7..8   (2): Moradon Anvil Upgraders
    // 9..10  (2): Moradon City Roamers
    // 11..13 (3): Moradon Arena Duelists
    // 14..28 (15): Ronark Land (freezone_b) PK Squad
    // 29..35 (7): Ardream (freezone) PK Squad
    // 36..41 (6): Eslant (eslantzone) EXP Party
    // 42..49 (8): Home Nation Zone (karus2004 / elmo2004) EXP Party & Town
    for (const nation of [1, 2]) {
      const names = nation === 1 ? KARUS_NAMES : ELMO_NAMES;
      const clans = CLANS[nation];
      const baseId = nation === 1 ? 2001 : 2051;

      for (let i = 0; i < 50; i++) {
        const id = baseId + i;
        const name = names[i];
        const r1 = rand(id * 3 + 1), r2 = rand(id * 5 + 7), r3 = rand(id * 11 + 13);

        // Determine role & zone
        let role = 'pk', zone = 'freezone_b', level = 72 + Math.floor(r1 * 12);
        let ax = 1020, az = 980, respawnX = 1020, respawnZ = 980;
        let partyId = null;

        if (i < 7) {
          role = 'merchant'; zone = 'moradon'; level = 55 + Math.floor(r1 * 25);
          const col = i % 7;
          ax = 322 + col * 7.2 + (r2 - 0.5) * 1.4;
          az = (nation === 1 ? 356 : 386) + (r3 - 0.5) * 2.5;
          respawnX = ax; respawnZ = az;
        } else if (i < 9) {
          role = 'anvil'; zone = 'moradon'; level = 60 + Math.floor(r1 * 20);
          ax = 303 + (i - 7) * 4 + (nation - 1) * 2;
          az = 351 + (nation - 1) * 4;
          respawnX = 320; respawnZ = 370;
        } else if (i < 11) {
          role = 'city'; zone = 'moradon'; level = 50 + Math.floor(r1 * 30);
          ax = 335 + (i - 9) * 15;
          az = 360 + (nation - 1) * 28;
          respawnX = 350; respawnZ = 370;
        } else if (i < 14) {
          role = 'arena'; zone = 'moradon'; level = 68 + Math.floor(r1 * 15);
          ax = 702 + (i - 11) * 8;
          az = nation === 1 ? 454 : 476;
          respawnX = ax; respawnZ = az;
        } else if (i < 29) {
          role = 'pk'; zone = 'freezone_b'; level = 70 + Math.floor(r1 * 14);
          const sq = i - 14;
          if (sq < 9) { // Bowl Squad
            ax = 975 + ((sq * 31) % 110);
            az = 935 + ((sq * 47) % 100);
          } else if (sq < 12) { // Gate patrol
            ax = nation === 1 ? 710 + (sq - 9) * 45 : 1420 - (sq - 9) * 45;
            az = nation === 1 ? 560 + (sq - 9) * 55 : 1240 - (sq - 9) * 55;
          } else { // Dark Mare Farm spot
            ax = 1755 + (sq - 12) * 18;
            az = 320 + nation * 12;
          }
          respawnX = nation === 1 ? 615 : 1465;
          respawnZ = nation === 1 ? 625 : 1320;
          partyId = nation === 1 ? 9001 : 9002;
        } else if (i < 36) {
          role = 'pk'; zone = 'freezone'; level = 55 + Math.floor(r1 * 5); // Ardream lv 55-59
          ax = 460 + ((i - 29) * 23) % 140;
          az = 400 + ((i - 29) * 37) % 140;
          respawnX = nation === 1 ? 430 : 620;
          respawnZ = nation === 1 ? 420 : 580;
          partyId = nation === 1 ? 9003 : 9004;
        } else if (i < 42) {
          role = 'exp'; zone = 'eslantzone'; level = 65 + Math.floor(r1 * 15);
          ax = nation === 1 ? 660 + (i - 36) * 14 : 180 + (i - 36) * 22;
          az = nation === 1 ? 355 + (i - 36) * 10 : 695 + (i - 36) * 6;
          respawnX = 510; respawnZ = 560;
          partyId = nation === 1 ? 9005 : 9006;
        } else {
          role = 'exp';
          zone = nation === 1 ? 'karus2004' : 'elmo2004';
          level = 45 + Math.floor(r1 * 20);
          ax = nation === 1 ? 1120 + (i - 42) * 18 : 1650 + (i - 42) * 16;
          az = nation === 1 ? 1740 + (i - 42) * 8 : 1785 + (i - 42) * 10;
          respawnX = nation === 1 ? 1079 : 1320;
          respawnZ = nation === 1 ? 999 : 410;
          partyId = nation === 1 ? 9007 : 9008;
        }

        // Assign class & race balanced per role (always ensure Priests/Warriors/Rogues/Mages in parties!)
        const roleSlot = i % 5; // 0=Warrior, 1=Rogue/Sin, 2=Archer, 3=Mage, 4=Priest
        const clsMap = [5, 7, 7, 9, 11];
        let cls = clsMap[roleSlot];
        if (i % 13 === 0) cls = 13; // occasional Kurian!
        const bCls = baseClassFor(cls);
        let race;
        if (nation === 1) {
          race = bCls === 13 ? 6 : bCls === 1 ? 1 : bCls === 3 ? 3 : bCls === 4 ? 4 : 2;
        } else {
          race = bCls === 13 ? 14 : bCls === 1 ? (r2 > 0.45 ? 11 : 12) : (r2 > 0.5 ? 12 : 13);
        }

        const isArcher = roleSlot === 2;
        const presetKey = bCls === 1 || bCls === 13 ? (level >= 76 ? 'warrior2' : 'warrior')
          : bCls === 2 ? (isArcher ? 'archer' : 'rogue')
          : bCls === 3 ? 'mage' : 'priest';
        const equipList = GEAR_PRESETS[presetKey].map((e) => ({ ...e, items: getItemFn ? getItemFn(e.item_num) : null }));

        const clan = clans[i % clans.length];
        const isClanLeader = i < 5;
        const maxHp = Math.round(900 + level * 52 + (bCls === 1 ? 900 : bCls === 4 ? 500 : 0));
        const maxMp = Math.round(400 + level * 28 + (bCls === 3 ? 1200 : bCls === 4 ? 900 : 0));
        const np = role === 'pk' ? Math.round(4500 + r2 * 45000) : Math.round(400 + r2 * 6000);

        bots.push({
          id,
          name,
          nation,
          race,
          cls,
          bCls,
          isArcher,
          face: Math.floor(r1 * 4),
          hair: Math.floor(r2 * 5),
          level,
          exp: Math.floor(r3 * 500000),
          zone,
          ax,
          az,
          respawnX,
          respawnZ,
          x: ax,
          y: 10,
          z: az,
          yaw: r1 * Math.PI * 2,
          vx: 0,
          vz: 0,
          clip: role === 'merchant' ? 'sit_breath' : 'breath',
          hp: maxHp,
          max_hp: maxHp,
          mp: maxMp,
          max_mp: maxMp,
          dead: false,
          deadUntil: 0,
          respawnShieldUntil: 0,
          stealthUntil: 0,
          potCdUntil: 0,
          atkCdUntil: 0,
          healCdUntil: 0,
          chatCdUntil: 0,
          mvSeq: 1,
          role,
          partyId,
          clan: clan.name,
          clanId: clan.id,
          clanGrade: clan.grade,
          clanLeader: isClanLeader,
          cape: clan.cape,
          np,
          equipList,
          gearCache: null,
          merchantTitle: role === 'merchant' ? pick(SHOP_TITLES, r2) : '',
          wpX: ax,
          wpZ: az,
          nextMoveAt: 0,
          targetKind: null, // 'mob' | 'bot' | 'player'
          targetId: null,
          joined: false,
          lastMvSent: '',
          seq: Date.now() + id * 10,
        });
      }
    }
    return bots;
  }

  function buildMerchantData(bots) {
    const stalls = [];
    const items = [];
    for (const b of bots) {
      if (b.role !== 'merchant') continue;
      stalls.push({
        char_id: b.id,
        name: b.name,
        zone: 'moradon',
        server_id: 1,
        x: b.x,
        z: b.z,
        yaw: b.yaw,
        baslik: b.merchantTitle,
        tur: 'sat',
        bakan: null,
      });
      const count = 4 + (b.id % 5); // 4 to 8 items per merchant
      for (let slot = 0; slot < count; slot++) {
        const entry = MERCHANT_CATALOG[(b.id * 3 + slot * 5) % MERCHANT_CATALOG.length];
        items.push({
          id: b.id * 100 + slot,
          char_id: b.id,
          idx: slot,
          item_num: entry[0],
          price: entry[1],
          count: entry[2],
          durability: 9000,
          kc: false,
        });
      }
    }
    return { stalls, items };
  }

  class GitKoBotEngine {
    constructor(opts) {
      this.opts = opts; // { getItem, getPlayerChars, getActivePlayer, getMobsForZone, onMobDamage, emitZone, emitPgChange, emitAnnouncement, emitPvpLog, saveHook }
      this.bots = buildBotRoster(opts.getItem);
      this.botById = new Map(this.bots.map((b) => [b.id, b]));
      const m = buildMerchantData(this.bots);
      this.merchantStalls = m.stalls;
      this.merchantItems = m.items;
      this.activeZone = null;
      this.subscribedZones = new Set();
      this.playerParties = new Map(); // partyId -> Set<botId> (bots that joined player's party)
      this.playerPartyId = null;
      this.simTimer = null;
      this.bgTimer = null;
      this.lastTick = Date.now();
    }

    start() {
      if (this.simTimer) return;
      if (typeof setInterval === 'function') {
        let dusuk = false;
        try { dusuk = localStorage.getItem('ko-dusuk-sistem') === '1' || /[?&]dusuk=1\b/.test(location.search); } catch {}
        this.simTimer = setInterval(() => this.tickActive(), dusuk ? 900 : 320);
        this.bgTimer = setInterval(() => this.tickBackground(), dusuk ? 8000 : 4000);
      }
    }

    stop() {
      if (this.simTimer) { clearInterval(this.simTimer); this.simTimer = null; }
      if (this.bgTimer) { clearInterval(this.bgTimer); this.bgTimer = null; }
    }

    onZoneSubscribed(zone) {
      this.activeZone = zone;
      this.subscribedZones.add(zone);
      // Reset joined flag so all bots in this zone introduce themselves cleanly to the newly loaded channel
      for (const b of this.bots) {
        if (b.zone === zone) {
          b.joined = false;
          b.gearCache = null;
        }
      }
      setTimeout(() => this.pushInitialZoneBots(zone), 350);
      setTimeout(() => this.refreshAllGear(), 1800);
    }

    onKimRequest(zone, targetId) {
      const b = this.botById.get(Number(targetId));
      if (!b || b.zone !== zone) return;
      this.sendBotMeta(b, false);
      this.sendBotPos(b, true);
      this.sendBotHp(b);
    }

    buildGearForBot(b) {
      if (b.gearCache && b.gearCache.length) return b.gearCache;
      try {
        const D = g.__ko?.state?.donanim;
        if (D?.gearCodes) {
          const eq = b.equipList.map((e) => ({
            slot: e.slot,
            org: e.items?.org_num || Math.floor(e.item_num / 1000) * 1000,
            num: e.item_num,
            el: 0,
            res: e.items?.model_res || 0,
            reb: 0,
            efekt: e.items?.efekt ?? null,
          }));
          const codes = D.gearCodes(eq);
          if (codes && codes.length) b.gearCache = codes;
          return codes || [];
        }
      } catch {}
      return b.gearCache || [];
    }

    refreshAllGear() {
      if (!this.activeZone) return;
      for (const b of this.bots) {
        if (b.zone !== this.activeZone) continue;
        const gArr = this.buildGearForBot(b);
        if (gArr.length) this.sendBotMeta(b, false);
      }
    }

    metaOf(b) {
      const gear = this.buildGearForBot(b);
      const now = Date.now();
      return {
        name: b.name,
        nation: b.nation,
        race: b.race,
        face: b.face,
        hair: b.hair,
        sr: null,
        cls: b.cls,
        level: b.level,
        gear,
        gmfx: false,
        gz: now < b.stealthUntil ? 1 : 0,
        gzs: now < b.stealthUntil ? Math.ceil((b.stealthUntil - now) / 1000) : 0,
        klan: b.clan,
        kl: b.clanLeader ? 1 : 0,
        pel: { k: b.clan, n: b.cape, u: 1, v: 1 },
        bo: 100,
        don: null,
        pt: null,
        gn: b.role === 'exp' ? 1 : 0,
        un: b.np > 25000 ? 'KareliDragon' : null,
        gm: 0,
        gg: 0,
        ck: null,
        gp: 0,
        yd: null,
        mv: `b${b.mvSeq}`,
      };
    }

    sendBotMeta(b, ilk = false) {
      const m = this.metaOf(b);
      this.opts.emitZone(b.zone, 'meta', { id: String(b.id), m, ...(ilk ? { ilk: 1 } : {}) });
    }

    sendBotPos(b, force = false) {
      try {
        const hAt = g.__ko?.state?.heightAt;
        if (typeof hAt === 'function') b.y = hAt(b.x, b.z) ?? b.y;
      } catch {}
      b.seq += 1;
      const pl = {
        id: String(b.id),
        s: b.seq,
        x: +b.x.toFixed(2),
        y: +b.y.toFixed(2),
        z: +b.z.toFixed(2),
        yaw: +b.yaw.toFixed(3),
        mv: `b${b.mvSeq}`,
      };
      if (Math.abs(b.vx) >= 0.05) pl.vx = +b.vx.toFixed(2);
      if (Math.abs(b.vz) >= 0.05) pl.vz = +b.vz.toFixed(2);
      if (b.clip && b.clip !== 'breath') pl.c = b.clip;
      if (Math.hypot(b.vx, b.vz) > 3.5) pl.r = 1;
      this.opts.emitZone(b.zone, 'pos', pl);
    }

    sendBotHp(b) {
      this.opts.emitZone(b.zone, 'hp', { id: String(b.id), hp: b.hp, max_hp: b.max_hp, dead: b.dead });
    }

    sendBotChat(b, text, shout = false) {
      if (!text) return;
      this.opts.emitZone(b.zone, 'chat', {
        id: b.id,
        name: b.name,
        nation: b.nation,
        text: String(text).slice(0, 180),
        x: +b.x.toFixed(1),
        z: +b.z.toFixed(1),
        ...(shout ? { b: 1 } : {}),
      });
    }

    pushInitialZoneBots(zone) {
      for (const b of this.bots) {
        if (b.zone !== zone) continue;
        b.joined = true;
        this.sendBotMeta(b, false);
        this.sendBotPos(b, true);
        this.sendBotHp(b);
      }
    }

    getAllAsCharacters() {
      return this.bots.map((b) => ({
        id: b.id,
        name: b.name,
        nation: b.nation,
        race: b.race,
        class: b.cls,
        face: b.face,
        hair: b.hair,
        level: b.level,
        exp: b.exp,
        zone: b.zone,
        x: b.x,
        y: b.y,
        z: b.z,
        yaw: b.yaw,
        hp: b.hp,
        max_hp: b.max_hp,
        mp: b.mp,
        max_mp: b.max_mp,
        dead: b.dead,
        ulus_puani: b.np,
        server_id: 1,
        gold: 50000000,
      }));
    }

    getClanLeaderboard(nation) {
      const list = CLANS[Number(nation)] || [];
      return list.map((c) => {
        const members = this.bots.filter((b) => b.clanId === c.id);
        const totalNp = members.reduce((s, m) => s + m.np, 0);
        return { id: c.id, ad: c.name, ulus: Number(nation), puan: totalNp, derece: c.grade };
      });
    }

    // Player clicks/buys from a bot merchant
    onPlayerBuyFromBot(botId, itemName) {
      const b = this.botById.get(Number(botId));
      if (!b || b.role !== 'merchant') return;
      if (Date.now() > b.chatCdUntil) {
        b.chatCdUntil = Date.now() + 5000;
        const replies = [
          `Eyvallah kral ${itemName || 'esya'} hayirli olsun!`,
          'Sagolasin, yine beklerim :)',
          'Baska lazim olan varsa sorabilirsin.',
        ];
        setTimeout(() => this.sendBotChat(b, replies[Math.floor(Math.random() * replies.length)]), 600);
      }
    }

    // Player sends All/Shout chat -> nearby smart bots react like real players / GTA NPCs
    onPlayerChat(text, zone, px, pz) {
      const t = String(text || '').trim().toLowerCase();
      if (!t || t.startsWith('/')) return;
      const nearby = this.bots
        .filter((b) => b.zone === zone && !b.dead && dist(b.x, b.z, px, pz) <= 45)
        .sort((a, b) => dist(a.x, a.z, px, pz) - dist(b.x, b.z, px, pz));
      if (!nearby.length) return;

      const player = this.opts.getActivePlayer();
      const sameNation = nearby.filter((b) => !player || Number(b.nation) === Number(player.nation));
      const responder = sameNation[0] || nearby[0];
      if (!responder) return;

      // Buff / Heal request
      if (/\b(buff|ac|heal|can|sifa|wolf|swift|sw)\b/i.test(t)) {
        const priest = sameNation.find((b) => b.bCls === 4) || sameNation.find((b) => b.bCls === 2);
        if (priest && player) {
          priest.wpX = px + 2; priest.wpZ = pz + 2;
          setTimeout(() => {
            this.castFriendlyBuffOnPlayer(priest, player);
            this.sendBotChat(priest, priest.bCls === 4 ? 'Attim buff + heal kral kolay gelsin!' : 'Swift / Wolf attim devam!');
          }, 700);
          return;
        }
      }

      // Greeting
      if (/\b(sa|selam|slm|merhaba|hi|hello|naber)\b/i.test(t)) {
        const rs = ['as hg', 'aleykum selam kral', 'slm hosgeldin', 'as iyidir senden naber'];
        setTimeout(() => this.sendBotChat(responder, rs[Math.floor(Math.random() * rs.length)]), 550 + Math.random() * 600);
        if (nearby[1]) {
          setTimeout(() => this.sendBotChat(nearby[1], 'as hosgeldin :)'), 1150 + Math.random() * 500);
        }
        return;
      }

      // Party request
      if (/\b(pt|party|parti)\b/i.test(t)) {
        const mate = sameNation[0];
        if (mate) {
          setTimeout(() => this.sendBotChat(mate, mate.role === 'merchant' ? 'Ben pazarda oturuyorum ama sag tiklayip digerlerine pt atabilirsin!' : 'Sag tikla parti at kral gelelim hemen!'), 650);
        }
        return;
      }

      // PvP / Duel
      if (/\b(vs|duel|pk|kapıs|kapis)\b/i.test(t)) {
        const fighter = nearby.find((b) => b.role === 'pk' || b.role === 'arena') || responder;
        setTimeout(() => this.sendBotChat(fighter, 'Gel arenaya veya CZ Bowl\'a atalim vs!'), 650);
        return;
      }

      // Price / Trade
      if (/\b(fiyat|kac|bus|chitin|raptor|shard|pazar|ucuz)\b/i.test(t)) {
        const merch = nearby.find((b) => b.role === 'merchant') || responder;
        setTimeout(() => this.sendBotChat(merch, 'Tabelaya tikla fiyatlara bak kral pazarlik yapariz!'), 650);
        return;
      }

      // Generic friendly acknowledgment ~35% chance
      if (Math.random() < 0.35) {
        const gen = ['aynen oyle', 'kolay gelsin', 'devamke', 'fena akiyor sunucu :)'];
        setTimeout(() => this.sendBotChat(responder, gen[Math.floor(Math.random() * gen.length)]), 800);
      }
    }

    castFriendlyBuffOnPlayer(bot, player) {
      if (!player) return;
      this.opts.emitZone(bot.zone, 'anim', { id: String(bot.id), n: 'spell', h: 0 });
      const fxId = bot.bCls === 4 ? 10011 : 10021;
      this.opts.emitZone(bot.zone, 'fx', { k: 'o', id: fxId, o: String(player.id), b: 0.9, e: 2.2 });
      const healAmt = bot.bCls === 4 ? 960 : 0;
      if (healAmt > 0 && !player.dead) {
        player.hp = Math.min(player.max_hp || 2000, (player.hp || 0) + healAmt);
        this.opts.saveHook();
      }
      this.opts.emitChannel('oyun:genel', 'dost', {
        id: String(player.id),
        from: String(bot.id),
        ad: bot.name,
        skill: bot.bCls === 4 ? 211005 : 207002,
        hp: player.hp,
        max_hp: player.max_hp,
      });
    }

    // Smart PM reply
    generatePmReply(botId, playerText) {
      const b = this.botById.get(Number(botId));
      if (!b) return null;
      const t = String(playerText || '').toLowerCase();
      if (/nerde|nere|zone|konum/.test(t)) {
        return `${b.zone} haritasindayim (${Math.round(b.x)}, ${Math.round(b.z)})!`;
      }
      if (/pt|party|parti|gel/.test(t)) {
        return b.role === 'merchant'
          ? 'Pazar bozmak istemiyorum knk ama PK/EXP tayfadan birine pt at direkt kabul eder.'
          : 'Ayni ulusdaysak sag tiklayip parti at hemen geleyim!';
      }
      if (/fiyat|sat|buy|item|bus|chitin|raptor|shard/.test(t)) {
        return b.role === 'merchant'
          ? `Tezgahim (${Math.round(b.x)}, ${Math.round(b.z)}) Moradon merkezde, ustumdeki tabelaya tikla alabilirsin.`
          : 'Moradon merkezdeki pazarci botlarda +7/+8 itemler ve BUS var oraya bak.';
      }
      if (/vs|pk|kapis/.test(t)) {
        return 'Moradon Arena veya CZ Bowl\'a gel bekliyorum!';
      }
      const roleMsg = {
        merchant: 'Moradon pazarda bekliyorum, lazim bir sey varsa soyle.',
        anvil: 'Anvil basindayim sansima +7 deniyorum dua et!',
        exp: `${b.zone} slotunda exp kasiyoruz, ortam sahane.`,
        pk: `${b.zone} haritasinda PK atiyoruz, karsi irki kovaliyoruz!`,
        arena: 'Moradon arenada antrenman yapiyorum.',
        city: 'Moradon\'da dolasiyorum, yeni gelenlere yardimci oluyorum.',
      };
      return roleMsg[b.role] || 'Selam! Oyuna hos geldin.';
    }

    // Handle player attacking a bot in PvP / Arena
    handlePlayerPvpHit(attacker, botId, baseDamage, skillObj = null) {
      const b = this.botById.get(Number(botId));
      if (!b) return { ok: false, reason: 'Target not found' };
      if (b.dead) return { ok: false, reason: 'ölü' };

      // Check PvP permission: PvP zones (opposite nation) OR Moradon Arena / Arena map
      const z = b.zone;
      const inPvpZone = ['freezone', 'freezone_a', 'freezone_b', 'freezone_c', 'war_a', 'battlezone', 'battlezone_b', 'battlezone_c', 'clanfight', 'clanfight_b', 'clanfight_c'].includes(z);
      const inMoradonArena = z === 'moradon' && b.x > 684 && b.x < 735 && ((b.z > 440 && b.z < 491) || (b.z > 360 && b.z < 411));
      const inArenaMap = z === 'arena';
      if (!inPvpZone && !inMoradonArena && !inArenaMap) {
        return { ok: false, reason: 'Target is in a safe zone.' };
      }
      if (inPvpZone && Number(attacker.nation) === Number(b.nation)) {
        return { ok: false, reason: 'Cannot attack same nation player.' };
      }

      const miss = Math.random() < 0.08;
      const dmg = miss ? 0 : Math.max(40, Math.round(baseDamage * (0.9 + Math.random() * 0.25)));
      b.hp = Math.max(0, b.hp - dmg);
      b.targetKind = 'player';
      b.targetId = attacker.id;
      b.stealthUntil = 0;

      // GTA-style immediate reaction from bot
      const now = Date.now();
      if (!miss && now > b.chatCdUntil) {
        b.chatCdUntil = now + 7000;
        if (b.hp > 0) {
          const reacts = b.hp < b.max_hp * 0.3
            ? ['Aga vurma canim kalmadi!', 'Pot yetismiyor help!', 'Kaciyorum ama donecem!']
            : ['Oooo daldi, gel bakalim!', 'Iyi vurdun ama simdi sira bende!', 'Kacma 1v1!'];
          setTimeout(() => this.sendBotChat(b, reacts[Math.floor(Math.random() * reacts.length)]), 250);
        }
      }

      let npGain = 0, npLoss = 0;
      if (b.hp <= 0) {
        b.dead = true;
        b.deadUntil = now + 6500;
        b.clip = 'dead';
        b.vx = 0; b.vz = 0;
        if (inPvpZone) {
          npGain = 50;
          npLoss = Math.min(b.np, 25);
          b.np -= npLoss;
          attacker.ulus_puani = (Number(attacker.ulus_puani) || 0) + npGain;
          this.opts.saveHook();
        }
        this.opts.emitZone(b.zone, 'anim', { id: String(b.id), n: 'dead', h: 1 });
        this.sendBotHp(b);
      } else {
        this.sendBotHp(b);
        // Smart pot check
        if (b.hp < b.max_hp * 0.55 && now > b.potCdUntil) {
          b.potCdUntil = now + 2200;
          b.hp = Math.min(b.max_hp, b.hp + 720);
          this.opts.emitZone(b.zone, 'fx', { k: 'b', id: 10001, om: 900, b: 0.7 });
          this.sendBotHp(b);
        }
      }

      return {
        ok: true,
        hedef: b.id,
        ad: b.name,
        damage: dmg,
        miss,
        hp: b.hp,
        max_hp: b.max_hp,
        dead: b.dead,
        np: npGain ? { kazanc: npGain, kayip: npLoss } : null,
      };
    }

    // Active zone simulation tick (~320ms)
    tickActive() {
      const now = Date.now();
      const dt = Math.min(0.6, Math.max(0.05, (now - this.lastTick) / 1000));
      this.lastTick = now;

      const z = this.activeZone;
      if (!z || !this.subscribedZones.has(z)) return;

      const player = this.opts.getActivePlayer();
      const px = Number(g.__ko?.player?.position?.x ?? player?.x ?? 0);
      const pz = Number(g.__ko?.player?.position?.z ?? player?.z ?? 0);
      const pDead = !!player?.dead;
      const zoneBots = this.bots.filter((b) => b.zone === z);
      if (!zoneBots.length) return;

      const isPvpZone = ['freezone', 'freezone_a', 'freezone_b', 'freezone_c', 'war_a', 'battlezone', 'battlezone_b', 'battlezone_c'].includes(z);
      const isMoradon = z === 'moradon' || z === 'moradon_xmas';
      const mobs = (this.opts.getMobsForZone(z) || []).filter((m) => m.hp > 0);

      for (const b of zoneBots) {
        if (!b.joined) {
          b.joined = true;
          this.sendBotMeta(b, false);
          this.sendBotPos(b, true);
          this.sendBotHp(b);
        }

        // Death & Respawn cycle
        if (b.dead) {
          if (now >= b.deadUntil) {
            b.dead = false;
            b.hp = b.max_hp;
            b.mp = b.max_mp;
            b.x = b.respawnX + (Math.random() - 0.5) * 10;
            b.z = b.respawnZ + (Math.random() - 0.5) * 10;
            b.vx = 0; b.vz = 0;
            b.clip = 'breath';
            b.targetKind = null; b.targetId = null;
            this.opts.emitZone(b.zone, 'anim', { id: String(b.id), n: 'stopx' });
            this.sendBotPos(b, true);
            this.sendBotHp(b);
            if (now > b.chatCdUntil) {
              b.chatCdUntil = now + 9000;
              this.sendBotChat(b, b.role === 'pk' ? 'Town dustum bufflayip donuyorum!' : 'Kalktim devam!');
            }
          }
          continue;
        }

        // Merchant stays seated unless interacting
        if (b.role === 'merchant') {
          b.clip = 'sit_breath';
          b.vx = 0; b.vz = 0;
          if (Math.random() < 0.012 && now > b.chatCdUntil) {
            b.chatCdUntil = now + 22000;
            const shout = Math.random() < 0.55;
            this.sendBotChat(b, IDLE_CHATS.merchant[Math.floor(Math.random() * IDLE_CHATS.merchant.length)], shout);
          }
          if (Math.random() < 0.08) this.sendBotPos(b, false);
          continue;
        }

        // Self-pot if injured
        if (b.hp < b.max_hp * 0.55 && now > b.potCdUntil) {
          b.potCdUntil = now + 2600;
          b.hp = Math.min(b.max_hp, b.hp + Math.round(b.max_hp * 0.25));
          this.opts.emitZone(b.zone, 'fx', { k: 'b', id: 10001, om: 800, b: 0.65 });
          this.sendBotHp(b);
        }

        // Priest bot AI: heal wounded party bots OR friendly player!
        if (b.bCls === 4 && now > b.healCdUntil) {
          const ally = zoneBots.find((o) => !o.dead && o.nation === b.nation && o.hp < o.max_hp * 0.72 && dist(b.x, b.z, o.x, o.z) <= 24);
          const pMate = player && !pDead && Number(player.nation) === b.nation && (this.isBotWithPlayer(b) || dist(b.x, b.z, px, pz) < 18) && (player.hp || 0) < (player.max_hp || 1000) * 0.78;
          if (pMate) {
            b.healCdUntil = now + 3000;
            this.castFriendlyBuffOnPlayer(b, player);
          } else if (ally) {
            b.healCdUntil = now + 2800;
            ally.hp = Math.min(ally.max_hp, ally.hp + Math.round(ally.max_hp * 0.35));
            this.opts.emitZone(b.zone, 'anim', { id: String(b.id), n: 'spell', h: 0 });
            this.opts.emitZone(b.zone, 'fx', { k: 'o', id: 10011, o: String(ally.id), b: 0.85, e: 2 });
            this.sendBotHp(ally);
          }
        }

        // Party follow: if bot is in player's party on the same zone, assist & stick near player
        if (this.isBotWithPlayer(b) && player) {
          if (dist(b.x, b.z, px, pz) > 12) {
            this.moveTowards(b, px + Math.cos(b.id) * 3.5, pz + Math.sin(b.id) * 3.5, 6.2, dt);
          } else {
            // Help attack nearest hostile mob near player
            const nearMob = mobs.find((m) => dist(px, pz, m.x, m.z) <= 18);
            if (nearMob) this.fightMob(b, nearMob, dt, now);
            else this.idleStep(b, dt);
          }
          continue;
        }

        // Anvil upgrader AI
        if (b.role === 'anvil') {
          const dAnv = dist(b.x, b.z, 305, 353);
          if (dAnv > 5.5) {
            this.moveTowards(b, 305 + (b.id % 3 - 1) * 2.2, 353 + ((b.id + 1) % 3 - 1) * 2.2, 4.4, dt);
          } else {
            b.vx = 0; b.vz = 0; b.clip = 'breath';
            b.yaw = Math.atan2(305 - b.x, 353 - b.z);
            if (now > b.nextMoveAt) {
              b.nextMoveAt = now + 9000 + Math.random() * 14000;
              const pass = Math.random() < 0.62;
              this.opts.emitZone(b.zone, 'fx', { k: 'ors', id: pass ? 10100 : 10101, x: 305, y: b.y + 1.2, z: 353 });
              if (Math.random() < 0.45) {
                const itNames = ['Raptor (+7)', 'Shard (+7)', 'Chitin Armor Pauldron (+7)', 'Iron Impact (+7)', 'Elixir Staff (+7)'];
                const itemN = itNames[Math.floor(Math.random() * itNames.length)];
                this.opts.emitAnnouncement({
                  tur: pass ? 'yuk_gecti' : 'yuk_yandi',
                  name: b.name,
                  ulus: b.nation,
                  text: itemN,
                  item_num: 156210007,
                });
                this.sendBotChat(b, pass ? `Gecti beee ${itemN}!!` : 'Off yine yandi anvil :(');
              }
            }
            this.sendBotPos(b, false);
          }
          continue;
        }

        // PK & Arena Combat AI
        if (b.role === 'pk' || b.role === 'arena') {
          const canPvpBot = (other) => {
            if (other.id === b.id || other.dead) return false;
            if (b.role === 'arena') {
              return other.role === 'arena' && dist(b.x, b.z, other.x, other.z) < 40;
            }
            return isPvpZone && other.nation !== b.nation && dist(b.x, b.z, other.x, other.z) < 46;
          };

          const canAttackPlayer = () => {
            if (!player || pDead || !g.__ko?.player) return false;
            if (b.role === 'arena') {
              const pInArena = px > 684 && px < 735 && ((pz > 440 && pz < 491) || (pz > 360 && pz < 411));
              return pInArena && dist(b.x, b.z, px, pz) < 35;
            }
            return isPvpZone && Number(player.nation) !== b.nation && dist(b.x, b.z, px, pz) < 36;
          };

          // Pick target: prioritize aggro player -> enemy player -> enemy bot
          let enemyBot = null, bestD = 999;
          for (const other of zoneBots) {
            if (!canPvpBot(other)) continue;
            const d = dist(b.x, b.z, other.x, other.z);
            if (d < bestD) { bestD = d; enemyBot = other; }
          }

          const pAggro = b.targetKind === 'player' && canAttackPlayer();
          const pDist = canAttackPlayer() ? dist(b.x, b.z, px, pz) : 999;

          if (pAggro || (pDist < bestD && pDist < 30)) {
            this.fightPlayer(b, player, px, pz, dt, now, isPvpZone);
            continue;
          }
          if (enemyBot) {
            this.fightEnemyBot(b, enemyBot, dt, now, isPvpZone);
            continue;
          }
        }

        // EXP Party Bot AI
        if (b.role === 'exp' && mobs.length) {
          let bestMob = null, bestD = 999;
          for (const m of mobs) {
            const d = dist(b.x, b.z, m.x, m.z);
            if (d < 55 && d < bestD) { bestD = d; bestMob = m; }
          }
          if (bestMob) {
            this.fightMob(b, bestMob, dt, now);
            continue;
          }
        }

        // Smart City Roamer / Patrol AI
        this.roamStep(b, dt, now, isMoradon);
      }
    }

    moveTowards(b, tx, tz, speed, dt) {
      const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz);
      if (d < 0.35) {
        b.vx = 0; b.vz = 0; b.clip = 'breath';
        this.sendBotPos(b, false);
        return true;
      }
      const step = Math.min(d, speed * dt);
      b.vx = (dx / d) * speed;
      b.vz = (dz / d) * speed;
      b.x += (dx / d) * step;
      b.z += (dz / d) * step;
      b.yaw = Math.atan2(dx, dz);
      b.clip = speed > 4 ? 'run' : 'walk';
      this.sendBotPos(b, false);
      return false;
    }

    idleStep(b, dt) {
      b.vx = 0; b.vz = 0; b.clip = 'breath';
      this.sendBotPos(b, false);
    }

    roamStep(b, dt, now, isMoradon) {
      if (now > b.nextMoveAt || dist(b.x, b.z, b.wpX, b.wpZ) < 1.2) {
        b.nextMoveAt = now + 3500 + Math.random() * 5500;
        if (isMoradon && b.role === 'city') {
          const spots = [[309, 398], [319, 431], [368, 424], [338, 318], [305, 353], [350, 380]];
          const s = spots[Math.floor(Math.random() * spots.length)];
          b.wpX = s[0] + (Math.random() - 0.5) * 8;
          b.wpZ = s[1] + (Math.random() - 0.5) * 8;
        } else {
          const r = b.role === 'pk' ? 35 : 18;
          b.wpX = b.ax + (Math.random() - 0.5) * r * 2;
          b.wpZ = b.az + (Math.random() - 0.5) * r * 2;
        }
      }
      const speed = b.role === 'pk' ? 6.0 : 3.2;
      this.moveTowards(b, b.wpX, b.wpZ, speed, dt);
      if (Math.random() < 0.008 && now > b.chatCdUntil) {
        b.chatCdUntil = now + 24000;
        const pool = IDLE_CHATS[b.role] || IDLE_CHATS.city;
        this.sendBotChat(b, pool[Math.floor(Math.random() * pool.length)]);
      }
    }

    attackRange(b) {
      return b.bCls === 3 ? 17 : b.isArcher ? 19 : 3.2;
    }

    fightMob(b, mob, dt, now) {
      const range = this.attackRange(b);
      const d = dist(b.x, b.z, mob.x, mob.z);
      if (d > range) {
        this.moveTowards(b, mob.x, mob.z, 6.2, dt);
        return;
      }
      b.vx = 0; b.vz = 0; b.clip = 'breath';
      b.yaw = Math.atan2(mob.x - b.x, mob.z - b.z);
      this.sendBotPos(b, false);
      if (now < b.atkCdUntil) return;
      b.atkCdUntil = now + (b.bCls === 3 ? 1800 : 1300);

      const dmg = Math.round(45 + b.level * 5.2 + Math.random() * 60);
      this.opts.emitZone(b.zone, 'anim', { id: String(b.id), n: b.bCls === 3 ? 'spell' : 'attack', h: 0 });
      if (b.bCls === 3) {
        this.opts.emitZone(b.zone, 'fx', { k: 'z', id: 10042, x: mob.x, y: b.y + 0.1, z: mob.z, m: mob.id, b: 0.9 });
      }
      this.opts.onMobDamage(b, mob, dmg);
    }

    fightEnemyBot(b, target, dt, now, isPvpZone) {
      const range = this.attackRange(b);
      const d = dist(b.x, b.z, target.x, target.z);

      // Assassin Stealth ambush
      if (b.bCls === 2 && !b.isArcher && d > 12 && d < 28 && now > b.stealthUntil + 12000 && Math.random() < 0.35) {
        b.stealthUntil = now + 5000;
        this.opts.emitZone(b.zone, 'fx', { k: 'gz', v: 1, s: 5, from: String(b.id) });
      }

      if (d > range) {
        this.moveTowards(b, target.x, target.z, 6.6, dt);
        return;
      }
      // Kite slightly if ranged & melee enemy right on top
      if ((b.bCls === 3 || b.isArcher) && d < 5.5 && Math.random() < 0.5) {
        const awayX = b.x - (target.x - b.x) / Math.max(0.5, d) * 8;
        const awayZ = b.z - (target.z - b.z) / Math.max(0.5, d) * 8;
        this.moveTowards(b, awayX, awayZ, 6.2, dt);
        return;
      }

      b.vx = 0; b.vz = 0; b.clip = 'breath';
      b.yaw = Math.atan2(target.x - b.x, target.z - b.z);
      this.sendBotPos(b, false);
      if (now < b.atkCdUntil) return;
      b.atkCdUntil = now + (b.bCls === 3 ? 1750 : 1200);

      if (b.stealthUntil > now) {
        b.stealthUntil = 0;
        this.opts.emitZone(b.zone, 'fx', { k: 'gz', v: 0, s: 0, from: String(b.id) });
      }

      const miss = Math.random() < 0.12;
      const dmg = miss ? 0 : Math.round(140 + b.level * 4.5 + Math.random() * 180);
      target.hp = Math.max(0, target.hp - dmg);
      target.targetKind = 'bot';
      target.targetId = b.id;

      this.opts.emitZone(b.zone, 'anim', { id: String(b.id), n: b.bCls === 3 ? 'spell' : 'attack', h: 0 });
      if (b.bCls === 3 && !miss) {
        this.opts.emitZone(b.zone, 'fx', { k: 'o', id: 10042, o: String(target.id), b: 0.75, e: 1.8 });
      } else if (!miss) {
        this.opts.emitZone(b.zone, 'fx', { k: 'o', id: 10031, o: String(target.id), b: 0.5, e: 1.2 });
      }

      if (target.hp <= 0) {
        target.dead = true;
        target.deadUntil = now + 7000;
        target.clip = 'dead';
        target.vx = 0; target.vz = 0;
        if (isPvpZone) {
          b.np += 50;
          target.np = Math.max(0, target.np - 25);
        }
        this.opts.emitZone(b.zone, 'anim', { id: String(target.id), n: 'dead', h: 1 });
        if (Math.random() < 0.45 && now > b.chatCdUntil) {
          b.chatCdUntil = now + 8000;
          this.sendBotChat(b, isPvpZone ? `${target.name} dustu, +50 NP!` : 'gg wp!');
        }
      }

      this.opts.emitZone(b.zone, 'pvp', {
        from: String(b.id),
        hedef: String(target.id),
        damage: dmg,
        miss,
        hp: target.hp,
        max_hp: target.max_hp,
        dead: target.dead,
        ad: b.name,
        an: b.nation,
        npk: isPvpZone && target.dead ? 25 : 0,
      });
      this.sendBotHp(target);
    }

    fightPlayer(b, player, px, pz, dt, now, isPvpZone) {
      const range = this.attackRange(b);
      const d = dist(b.x, b.z, px, pz);
      if (d > range) {
        this.moveTowards(b, px, pz, 6.5, dt);
        return;
      }
      b.vx = 0; b.vz = 0; b.clip = 'breath';
      b.yaw = Math.atan2(px - b.x, pz - b.z);
      this.sendBotPos(b, false);
      if (now < b.atkCdUntil) return;
      b.atkCdUntil = now + 1500;

      const miss = Math.random() < 0.14;
      const dmg = miss ? 0 : Math.max(45, Math.round(95 + b.level * 3.2 + Math.random() * 110));
      player.hp = Math.max(0, (Number(player.hp) || 0) - dmg);
      if (player.hp <= 0) player.dead = true;
      if (isPvpZone && player.dead) {
        b.np += 50;
        player.ulus_puani = Math.max(0, (Number(player.ulus_puani) || 0) - 25);
      }
      this.opts.saveHook();

      this.opts.emitZone(b.zone, 'anim', { id: String(b.id), n: b.bCls === 3 ? 'spell' : 'attack', h: 0 });
      if (!miss) {
        this.opts.emitZone(b.zone, 'fx', { k: 'o', id: b.bCls === 3 ? 10042 : 10031, o: String(player.id), b: 0.6, e: 1.4 });
      }
      this.opts.emitZone(b.zone, 'pvp', {
        from: String(b.id),
        hedef: String(player.id),
        damage: dmg,
        miss,
        hp: player.hp,
        max_hp: player.max_hp,
        dead: !!player.dead,
        ad: b.name,
        an: b.nation,
        npk: isPvpZone && player.dead ? 25 : 0,
      });
      if (player.dead) {
        b.targetKind = null; b.targetId = null;
        this.sendBotChat(b, 'Guzel savasti, eline saglik!');
      }
    }

    // Background world progression for non-active zones (keeps rankings & NP alive)
    tickBackground() {
      for (const b of this.bots) {
        if (b.zone === this.activeZone) continue;
        if (b.role === 'exp') {
          b.exp += 850 + Math.floor(Math.random() * 1400);
          if (b.exp > 300000 && b.level < 83) { b.level++; b.exp = 0; }
        } else if (b.role === 'pk' && Math.random() < 0.25) {
          b.np = Math.max(100, b.np + (Math.random() < 0.6 ? 50 : -25));
        }
      }
    }

    // Party helpers so the player can invite bots cleanly
    inviteBot(playerChar, botId) {
      const b = this.botById.get(Number(botId));
      if (!b) return { ok: false, reason: 'Bot not found.' };
      if (Number(b.nation) !== Number(playerChar.nation)) {
        return { ok: false, reason: 'You cannot invite a player of the opposite nation.' };
      }
      if (b.role === 'merchant') {
        setTimeout(() => this.sendBotChat(b, 'Pazarda bekliyorum kral pt giremem kusura bakma!'), 500);
        return { ok: false, reason: `${b.name} is busy with a merchant stall.` };
      }
      if (!this.playerPartyId) this.playerPartyId = 5000 + Number(playerChar.id);
      if (!this.playerParties.has(this.playerPartyId)) this.playerParties.set(this.playerPartyId, new Set());
      const set = this.playerParties.get(this.playerPartyId);
      if (set.size >= 7) return { ok: false, reason: 'Party is full.' };
      set.add(b.id);
      setTimeout(() => this.sendBotChat(b, 'Partiye katildim kral, yanina geliyorum!'), 450);
      return { ok: true, partyId: this.playerPartyId, bot: b };
    }

    isBotWithPlayer(b) {
      if (!this.playerPartyId) return false;
      return this.playerParties.get(this.playerPartyId)?.has(b.id) || false;
    }

    leavePlayerParty(botId = null) {
      if (!this.playerPartyId) return;
      if (botId == null) {
        this.playerParties.delete(this.playerPartyId);
        this.playerPartyId = null;
      } else {
        this.playerParties.get(this.playerPartyId)?.delete(Number(botId));
      }
    }

    getPartyState(playerChar) {
      if (!this.playerPartyId) return null;
      const botsSet = this.playerParties.get(this.playerPartyId);
      if (!botsSet || !botsSet.size) return null;
      const list = [{
        id: playerChar.id,
        ad: playerChar.name,
        sv: playerChar.level,
        ulus: playerChar.nation,
        sinif: playerChar.class,
        irk: playerChar.race,
        hp: playerChar.hp,
        max_hp: playerChar.max_hp,
        mp: playerChar.mp,
        max_mp: playerChar.max_mp,
        zone: playerChar.zone,
      }];
      for (const bid of botsSet) {
        const b = this.botById.get(bid);
        if (!b) continue;
        list.push({
          id: b.id,
          ad: b.name,
          sv: b.level,
          ulus: b.nation,
          sinif: b.cls,
          irk: b.race,
          hp: b.hp,
          max_hp: b.max_hp,
          mp: b.mp,
          max_mp: b.max_mp,
          zone: b.zone,
        });
      }
      return { parti: this.playerPartyId, lider: playerChar.id, uyeler: list };
    }
  }

  g.GitKoBotEngine = GitKoBotEngine;
})();
