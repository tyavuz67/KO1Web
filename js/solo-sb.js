// Offline Solo / GitHub Pages Supabase Emulator for GitKo (v1298 OpenKO Data + 100 Smart AI Bots)
// Provides window.supabase.createClient(...) backed by localStorage + IndexedDB + ./assets/solo/*.json
(() => {
  const g = globalThis;
  if (typeof location !== 'undefined' && /[?&]online=1\b/.test(location.search)) return;
  if (g.supabase && !g.__koRealSupabase) g.__koRealSupabase = g.supabase;

  const STORAGE_KEY = 'knightko-solo-v1';
  const LEGACY_STORAGE_KEY = 'ko-solo-v1';
  const SAVED_LOGIN_KEY = 'gitko-saved-login';
  const IDB_NAME = 'GitKoDB';
  const IDB_STORE = 'kv';
  const ASSET_BASE = (() => {
    try { return new URL('../', (document.currentScript?.src) || location.href).href.replace(/\/$/, ''); }
    catch { return '.'; }
  })();

  const ITEM_DEFAULTS = {
    num: 0, name: '', kind: 0, slot: 0, race: 0, class: 0, damage: 0, delay: 100, range: 10,
    weight: 0, duration: 0, buy_price: 0, sell_price: 0, ac: 0, countable: 0,
    effect1: 0, effect2: 0, req_level: 0, req_level_max: 99, req_rank: 0, req_title: 0,
    req_str: 0, req_sta: 0, req_dex: 0, req_intel: 0, req_cha: 0, selling_group: 0,
    item_type: 0, hitrate: 0, evasionrate: 0, dagger_ac: 0, sword_ac: 0, mace_ac: 0,
    axe_ac: 0, spear_ac: 0, bow_ac: 0, fire_damage: 0, ice_damage: 0,
    lightning_damage: 0, poison_damage: 0, hp_drain: 0, mp_damage: 0, mp_drain: 0,
    mirror_damage: 0, droprate: 0, str_b: 0, sta_b: 0, dex_b: 0, intel_b: 0, cha_b: 0,
    max_hp_b: 0, max_mp_b: 0, fire_r: 0, cold_r: 0, lightning_r: 0, magic_r: 0,
    poison_r: 0, curse_r: 0, org_num: 0, kaynak_num: 0, icon_key: '', model_res: 0,
    efekt: null, custom: false, silindi: false, category: null,
  };

  function hydrateItem(raw) {
    if (!raw) return null;
    const it = { ...ITEM_DEFAULTS, ...raw };
    if (!it.org_num) it.org_num = it.num;
    return it;
  }

  let dataPromise = null;
  let DATA = null; // { db, items, magic, gorev, mobsByZone, spawnersByZone }
  let botEngine = null;
  let nextBoxId = 1000;
  let nextMobInstId = 1;
  let nextPmId = 1;
  const lootBoxes = new Map(); // id -> row
  const zoneMobInstances = new Map(); // zone -> Array<mob_instance>
  const mobInstanceById = new Map(); // id -> mob_instance
  const channelListeners = new Set();

  function emitChannel(channelName, event, payload) {
    for (const ch of channelListeners) {
      if (ch.name !== channelName) continue;
      for (const l of ch._bcListeners || []) {
        if (l.event && l.event !== '*' && l.event !== event) continue;
        queueMicrotask(() => {
          try { l.cb({ event, type: 'broadcast', payload }); } catch { }
        });
      }
    }
  }

  function emitZone(zone, event, payload) {
    emitChannel(`bolge:${resolveZoneId(zone)}:k1`, event, payload);
  }

  function ensureBotEngine() {
    if (botEngine || !DATA || !g.GitKoBotEngine) return botEngine;
    const store = loadStore();
    botEngine = new g.GitKoBotEngine({
      getItem,
      getPlayerChars: () => loadStore().characters,
      getActivePlayer: () => {
        const s = loadStore();
        let activeId = null;
        try { activeId = Number(g.sessionStorage?.getItem('ko_char_id') || new URLSearchParams(g.location?.search || '').get('karakter')) || null; } catch { }
        if (!activeId) {
          try { activeId = Number(JSON.parse(lsGet(SAVED_LOGIN_KEY) || '{}').lastCharId) || null; } catch { }
        }
        return (activeId && s.characters.find((c) => Number(c.id) === activeId)) || s.characters[0] || null;
      },
      getMobsForZone: (z) => getZoneMobInstances(z),
      onMobDamage: (bot, mobInst, rawDmg) => {
        const mon = DATA.db.monsters[mobInst.sid];
        if (!mon || mobInst.hp <= 0) return;
        mobInst.hp = Math.max(0, Number(mobInst.hp) - Math.max(1, Math.round(rawDmg)));
        if (mobInst.hp <= 0) {
          const regenMs = Math.max(6000, ((DATA.db.spawners.find((s) => s.id === mobInst.spawner_id)?.regen_sec) || 15) * 1000);
          mobInst.dead_until = new Date(Date.now() + regenMs).toISOString();
          const xp = Math.max(15, Math.round((mon.exp || 20) * 1.8));
          bot.exp += xp;
          if (bot.exp > expNextFor(bot.level) && bot.level < 83) { bot.level++; bot.exp = 0; }
          // If bot is in player's party, share EXP and Noah with the player!
          const p = botEngine?.isBotWithPlayer(bot) ? loadStore().characters.find((c) => c.zone === mobInst.zone) : null;
          if (p) {
            const pXp = Math.max(10, Math.round(xp * 0.7));
            const goldShare = Math.max(5, Math.round((mon.money || 20) * 0.6));
            const lvUp = grantExpAndLevelUp(p, pXp);
            p.gold = (p.gold || 0) + goldShare;
            saveStore();
            const pid = botEngine.playerPartyId;
            emitChannel(`parti-${pid}`, 'exp', { liste: [{ id: p.id, exp: pXp, up: lvUp }] });
            emitChannel(`parti-${pid}`, 'noah', { kimden: bot.id });
          }
          setTimeout(() => {
            mobInst.hp = mon.max_hp;
            mobInst.dead_until = null;
            emitPgChange('mob_instances', 'UPDATE', { ...mobInst });
          }, regenMs);
        }
        emitPgChange('mob_instances', 'UPDATE', { ...mobInst });
      },
      emitZone,
      emitChannel,
      emitPgChange,
      emitAnnouncement: (row) => emitPgChange('announcements', 'INSERT', row),
      saveHook: () => saveStore(),
    });
    if (Array.isArray(store.botStates) && store.botStates.length) {
      const m = new Map(store.botStates.map((s) => [s.id, s]));
      for (const b of botEngine.bots) {
        const sv = m.get(b.id);
        if (sv) { b.level = sv.level ?? b.level; b.np = sv.np ?? b.np; }
      }
    }
    botEngine.start();
    g.__koBotEngine = botEngine;
    return botEngine;
  }

  async function fetchJson(rel, fallback = null) {
    try {
      const res = await fetch(`${ASSET_BASE}/${rel}`);
      if (!res.ok) return fallback;
      return await res.json();
    } catch {
      return fallback;
    }
  }

  async function ensureData() {
    if (DATA) return DATA;
    if (!dataPromise) {
      dataPromise = (async () => {
        const [db, itemsRaw, magicRaw, gorevRaw] = await Promise.all([
          fetchJson('assets/solo/db.json', null),
          fetchJson('assets/solo/items.json', {}),
          fetchJson('assets/yetenek/magic.json', {}),
          fetchJson('assets/gorev/gorevler.json', []),
        ]);
        if (!db) throw new Error('Could not load assets/solo/db.json');
        const magicByNum = new Map((magicRaw?.magic || []).map((m) => [Number(m.magicnum), m]));
        const type1 = new Map((magicRaw?.magic_type1 || []).map((m) => [Number(m.inum), m]));
        const type2 = new Map((magicRaw?.magic_type2 || []).map((m) => [Number(m.inum), m]));
        const type3 = new Map((magicRaw?.magic_type3 || []).map((m) => [Number(m.inum), m]));
        const type4 = new Map((magicRaw?.magic_type4 || []).map((m) => [Number(m.inum), m]));
        const type5 = new Map((magicRaw?.magic_type5 || []).map((m) => [Number(m.inum), m]));
        const type7 = new Map((magicRaw?.magic_type7 || []).map((m) => [Number(m.nindex), m]));
        const type8 = new Map((magicRaw?.magic_type8 || []).map((m) => [Number(m.inum), m]));
        const type9 = new Map((magicRaw?.magic_type9 || []).map((m) => [Number(m.inum), m]));
        const levelExpMap = new Map((db.level_up || []).map((r) => [Number(r.level), Number(r.exp)]));
        const zoneMap = new Map((db.zones || []).map((z) => [z.id, z]));
        const spawnersByZone = new Map();
        for (const sp of db.spawners || []) {
          if (!spawnersByZone.has(sp.zone)) spawnersByZone.set(sp.zone, []);
          spawnersByZone.get(sp.zone).push(sp);
        }
        const shopByNpc = new Map();
        for (const s of db.npc_shop || []) {
          if (!shopByNpc.has(s.npc_id)) shopByNpc.set(s.npc_id, []);
          shopByNpc.get(s.npc_id).push({ num: s.item_num, price: s.price, sira: s.sira });
        }
        DATA = {
          db, itemsRaw: itemsRaw || {}, levelExpMap, zoneMap, spawnersByZone, shopByNpc,
          magicByNum, type1, type2, type3, type4, type5, type7, type8, type9,
          gorev: Array.isArray(gorevRaw) ? gorevRaw : (gorevRaw?.gorevler || []),
        };
        ensureBotEngine();
        return DATA;
      })();
    }
    return dataPromise;
  }

  const PUS_EXTRA = {
    // PUS Premiums & Scrolls & Cospre & Special
    399281685: { num: 399281685, name: 'DC Premium', kind: 255, slot: 0, icon_key: '3_9928_10_0', countable: 0, duration: 1, item_type: 4 },
    399282686: { num: 399282686, name: 'EXP Premium', kind: 255, slot: 0, icon_key: '3_9928_20_0', countable: 0, duration: 1, item_type: 4 },
    399292764: { num: 399292764, name: 'WAR Premium', kind: 255, slot: 0, icon_key: '3_9929_20_0', countable: 0, duration: 1, item_type: 4 },
    399295859: { num: 399295859, name: 'Switching Premium', kind: 255, slot: 0, icon_key: '3_9929_60_0', countable: 0, duration: 1, item_type: 4 },
    800080000: { num: 800080000, name: 'Gold Premium', kind: 255, slot: 0, icon_key: '3_9921_00_0', countable: 0, duration: 1, item_type: 4 },
    800880000: { num: 800880000, name: 'Platinum Premium', kind: 255, slot: 0, icon_key: '3_9928_60_0', countable: 0, duration: 1, item_type: 4 },
    900771000: { num: 900771000, name: 'Bronze Premium', kind: 255, slot: 0, icon_key: '3_9920_00_0', countable: 0, duration: 1, item_type: 4 },
    810378000: { num: 810378000, name: 'Spirit of Genie (10ea)', kind: 255, slot: 0, icon_key: '8_1022_60_0', countable: 0, duration: 10, item_type: 5 },
    810227000: { num: 810227000, name: 'Genie Hammer', kind: 255, slot: 0, icon_key: '8_1022_60_0', countable: 0, duration: 30, item_type: 5 },
    900071000: { num: 900071000, name: 'Premium Potion HP (5000)', kind: 255, slot: 0, icon_key: '3_8907_00_0', countable: 0, duration: 5000, effect1: 490000, effect2: 720, item_type: 4 },
    900072000: { num: 900072000, name: 'Premium Potion MP (5000)', kind: 255, slot: 0, icon_key: '3_8913_00_0', countable: 0, duration: 5000, effect1: 490000, effect2: 1920, item_type: 4 },
    379258000: { num: 379258000, name: 'Tears of Karivdis', kind: 98, slot: 0, icon_key: '3_7925_80_0', countable: 1, duration: 1, item_type: 5 },
    800442000: { num: 800442000, name: 'VIP Vault Key [30days]', kind: 255, slot: 0, icon_key: '8_0044_20_0', countable: 0, duration: 1, item_type: 4 },
    800440000: { num: 800440000, name: 'Voucher for Magic Bag', kind: 172, slot: 0, icon_key: '8_0044_00_0', countable: 0, duration: 1, item_type: 4 },
    900386000: { num: 900386000, name: 'Oreads Voucher (30D)', kind: 170, slot: 0, icon_key: '9_0038_60_0', countable: 0, duration: 1, item_type: 4, org_num: 900386000 },
    900387000: { num: 900387000, name: 'Dryad Voucher (30D)', kind: 170, slot: 0, icon_key: '9_0038_50_0', countable: 0, duration: 1, item_type: 4, org_num: 900387000 },
    800450000: { num: 800450000, name: 'Automatic Pet Looting', kind: 170, slot: 0, icon_key: '8_0045_00_0', countable: 0, duration: 1, item_type: 4, org_num: 800450000 },
    810164000: { num: 810164000, name: 'Dragons Wing', kind: 171, slot: 0, icon_key: '8_1016_40_0', countable: 0, duration: 1, item_type: 4, org_num: 810164000, model_res: 81016400 },
    810165000: { num: 810165000, name: 'Hero Wing [30Days]', kind: 171, slot: 0, icon_key: '8_1016_40_0', countable: 0, duration: 1, item_type: 4, org_num: 810165000, model_res: 81016500 },
    810166000: { num: 810166000, name: 'Alencia Wing [30Days]', kind: 171, slot: 0, icon_key: '8_1016_40_0', countable: 0, duration: 1, item_type: 4, org_num: 810166000, model_res: 81016600 },
    814663000: { num: 814663000, name: 'War Tattoo Voucher [30D]', kind: 171, slot: 0, icon_key: '8_0013_00_0', countable: 0, duration: 1, item_type: 4 },
    800180000: { num: 800180000, name: 'Valkyrie Armor Certificate', kind: 171, slot: 0, icon_key: '8_0018_00_0', countable: 0, duration: 1, item_type: 4, org_num: 800180000, model_res: 50800100, max_hp_b: 200, ac: 35 },
    800181000: { num: 800181000, name: 'Valkyrie Helmet Certificate', kind: 171, slot: 0, icon_key: '8_0018_00_0', countable: 0, duration: 1, item_type: 4, org_num: 800181000, model_res: 50800106, max_hp_b: 100, ac: 20 },
    800182000: { num: 800182000, name: 'Gryphon Armor Certificate', kind: 171, slot: 0, icon_key: '8_0019_00_0', countable: 0, duration: 1, item_type: 4, org_num: 800182000, model_res: 50847100, max_hp_b: 200, ac: 35 },
    800183000: { num: 800183000, name: 'Bahamut Armor Certificate', kind: 171, slot: 0, icon_key: '8_0020_00_0', countable: 0, duration: 1, item_type: 4, org_num: 800183000, model_res: 50800100, max_hp_b: 200, ac: 35 },
    800184000: { num: 800184000, name: 'Dual Pathos Glove', kind: 171, slot: 0, icon_key: '8_0011_00_0', countable: 0, duration: 1, item_type: 4, org_num: 800184000, model_res: 90048100, damage: 25, ac: 30 },
    800185000: { num: 800185000, name: 'Minerva Armor Certificate', kind: 171, slot: 0, icon_key: '8_0018_00_0', countable: 0, duration: 1, item_type: 4, org_num: 800185000, model_res: 50800100, max_hp_b: 200, ac: 35 },
    800186000: { num: 800186000, name: 'Minerva Helmet Certificate', kind: 171, slot: 0, icon_key: '8_0018_00_0', countable: 0, duration: 1, item_type: 4, org_num: 800186000, model_res: 50800106, max_hp_b: 100, ac: 20 },
    // Starter Pack, Tattoos, Emblems, KC Certs, Enchants & Specials
    900900000: { num: 900900000, name: 'Starter Package', kind: 255, slot: 0, icon_key: '3_7910_00_0', countable: 0, duration: 1, item_type: 4 },
    900901000: { num: 900901000, name: 'Voucher of Genie (15 Days)', kind: 255, slot: 0, icon_key: '8_1022_60_0', countable: 0, duration: 1, item_type: 4 },
    900902000: { num: 900902000, name: 'Job Change (Master)', kind: 255, slot: 0, icon_key: '8_1052_00_0', countable: 0, duration: 1, item_type: 4 },
    900903000: { num: 900903000, name: 'Nimbus Tattoo Voucher', kind: 171, slot: 0, icon_key: '8_0013_00_0', countable: 0, duration: 1, item_type: 4, ac: 30, damage: 20 },
    900904000: { num: 900904000, name: 'Stellar Tattoo Voucher', kind: 171, slot: 0, icon_key: '8_0013_20_0', countable: 0, duration: 1, item_type: 4, ac: 30, damage: 20 },
    900905000: { num: 900905000, name: 'Lunar Tattoo Voucher', kind: 171, slot: 0, icon_key: '8_0013_30_0', countable: 0, duration: 1, item_type: 4, ac: 30, damage: 20 },
    900906000: { num: 900906000, name: 'Solar Tattoo Voucher', kind: 171, slot: 0, icon_key: '8_0013_00_0', countable: 0, duration: 1, item_type: 4, ac: 35, damage: 25 },
    900907000: { num: 900907000, name: 'Voucher of Extra Inventory', kind: 172, slot: 0, icon_key: '8_0044_00_0', countable: 0, duration: 1, item_type: 4 },
    900908000: { num: 900908000, name: 'Voucher of Offline Merchant', kind: 255, slot: 0, icon_key: '8_1016_00_0', countable: 0, duration: 1, item_type: 4 },
    900909000: { num: 900909000, name: "Voucher of Merchant's Eye", kind: 255, slot: 0, icon_key: '8_1016_00_0', countable: 0, duration: 1, item_type: 4 },
    900910000: { num: 900910000, name: 'Voucher of Infinite Cure (15D)', kind: 255, slot: 0, icon_key: '3_8907_00_0', countable: 0, duration: 1, item_type: 4 },
    900911000: { num: 900911000, name: 'Hyper Noah', kind: 250, slot: 0, icon_key: '9_0001_00_0', countable: 1, duration: 10, item_type: 5 },
    900912000: { num: 900912000, name: 'Certificate 100 Knight Cash', kind: 255, slot: 0, icon_key: '8_0010_00_0', countable: 1, duration: 1, item_type: 4 },
    900913000: { num: 900913000, name: 'Certificate 350 Knight Cash', kind: 255, slot: 0, icon_key: '8_0010_00_0', countable: 1, duration: 1, item_type: 4 },
    900914000: { num: 900914000, name: 'Certificate 700 Knight Cash', kind: 255, slot: 0, icon_key: '8_0010_00_0', countable: 1, duration: 1, item_type: 4 },
    900915000: { num: 900915000, name: 'Certificate 1200 Knight Cash', kind: 255, slot: 0, icon_key: '8_0010_10_0', countable: 1, duration: 1, item_type: 4 },
    900916000: { num: 900916000, name: 'Certificate 2100 Knight Cash', kind: 255, slot: 0, icon_key: '8_0010_10_0', countable: 1, duration: 1, item_type: 4 },
    900917000: { num: 900917000, name: 'Certificate 10000 Knight Cash', kind: 255, slot: 0, icon_key: '8_0010_10_0', countable: 1, duration: 1, item_type: 4 },
    900918000: { num: 900918000, name: "Accessory Trina's Piece", kind: 98, slot: 0, icon_key: '3_7925_80_0', countable: 1, duration: 1, item_type: 5 },
    900919000: { num: 900919000, name: 'Shadow Piece', kind: 98, slot: 0, icon_key: '3_7925_80_0', countable: 1, duration: 1, item_type: 5 },
    900920000: { num: 900920000, name: 'Emblem of Honor', kind: 171, slot: 0, icon_key: '8_1030_10_0', countable: 0, duration: 1, item_type: 4, max_hp_b: 150, ac: 25 },
    900921000: { num: 900921000, name: 'Royal Emblem', kind: 171, slot: 0, icon_key: '8_1030_20_0', countable: 0, duration: 1, item_type: 4, max_hp_b: 200, ac: 30 },
    900922000: { num: 900922000, name: 'Gold Star Voucher (30 Days)', kind: 171, slot: 0, icon_key: '8_1030_30_0', countable: 0, duration: 1, item_type: 4, max_hp_b: 50, damage: 15 },
    900923000: { num: 900923000, name: 'Make Over Coupon', kind: 255, slot: 0, icon_key: '8_1052_00_0', countable: 0, duration: 1, item_type: 4 },
    900924000: { num: 900924000, name: 'Premium Potion HP (1000)', kind: 255, slot: 0, icon_key: '3_8907_00_0', countable: 0, duration: 1000, effect1: 490000, effect2: 720, item_type: 4 },
    900925000: { num: 900925000, name: 'Premium Potion MP (1000)', kind: 255, slot: 0, icon_key: '3_8913_00_0', countable: 0, duration: 1000, effect1: 490000, effect2: 1920, item_type: 4 },
    900926000: { num: 900926000, name: 'Remote Merchant', kind: 255, slot: 0, icon_key: '8_1016_00_0', countable: 0, duration: 1, item_type: 4 },
    900927000: { num: 900927000, name: 'Superior Cape Exchange', kind: 255, slot: 0, icon_key: '8_1030_40_0', countable: 0, duration: 1, item_type: 4 },
    900928000: { num: 900928000, name: "Merchant's Concentration", kind: 250, slot: 0, icon_key: '8_1016_00_0', countable: 1, duration: 10, item_type: 5 },
    900929000: { num: 900929000, name: 'NP Increase Item', kind: 250, slot: 0, icon_key: '8_0007_40_0', countable: 1, duration: 30, item_type: 5 },
    900930000: { num: 900930000, name: 'Mount Scroll - %50 EXP', kind: 250, slot: 0, icon_key: '3_7902_20_0', countable: 1, duration: 5, item_type: 5 },
    900931000: { num: 900931000, name: 'Prayer of Kratos Power', kind: 250, slot: 0, icon_key: '8_0007_50_0', countable: 1, duration: 30, item_type: 5 },
    900932000: { num: 900932000, name: 'Weapon Enchant Scroll', kind: 250, slot: 0, icon_key: '3_7902_20_0', countable: 1, duration: 30, item_type: 5 },
    900933000: { num: 900933000, name: 'Armor Enchant Scroll', kind: 250, slot: 0, icon_key: '3_7902_30_0', countable: 1, duration: 30, item_type: 5 },
    800076000: { num: 800076000, name: 'Scroll of Armor 350', kind: 250, slot: 0, icon_key: '8_0007_60_0', countable: 1, duration: 30, item_type: 5 },
    800078000: { num: 800078000, name: '2000 Health+ Scroll', kind: 250, slot: 0, icon_key: '8_0007_80_0', countable: 1, duration: 30, item_type: 5 },
    810116000: { num: 810116000, name: 'MP Maestro Voucher', kind: 97, slot: 0, icon_key: '8_0027_00_0', countable: 0, duration: 1, item_type: 4 },
    810117000: { num: 810117000, name: 'HP Maestro Voucher', kind: 97, slot: 0, icon_key: '8_0026_00_0', countable: 0, duration: 1, item_type: 4 },
    800111000: { num: 800111000, name: 'Character Seal Scroll', kind: 253, slot: 0, icon_key: '8_0011_10_0', countable: 1, duration: 1, item_type: 4 },
    810163000: { num: 810163000, name: 'Menicias Official List', kind: 255, slot: 0, icon_key: '8_1016_00_0', countable: 0, duration: 1, item_type: 4 },
    810594000: { num: 810594000, name: 'Gender Change', kind: 250, slot: 0, icon_key: '8_1052_00_0', countable: 1, duration: 1, item_type: 4 },
    810323000: { num: 810323000, name: 'Clan Contribution Cert.', kind: 255, slot: 0, icon_key: '8_1030_10_0', countable: 1, duration: 1, item_type: 4 },
    // Custom +8 Weapons / Shields & +1 Accessories for Moradon 1-Coin NPC
    910181008: { num: 910181008, name: 'Scorching Staff (+8)', kind: 110, slot: 3, damage: 131, delay: 195, range: 10, weight: 35, duration: 14000, req_level: 70, req_intel: 160, req_cha: 112, fire_damage: 96, item_type: 4, icon_key: '1_8950_10_0' },
    910182008: { num: 910182008, name: 'Chaotic Staff (+8)', kind: 110, slot: 3, damage: 131, delay: 195, range: 10, weight: 35, duration: 14000, req_level: 70, req_intel: 160, req_cha: 112, lightning_damage: 96, item_type: 4, icon_key: '1_8950_40_0' },
    910183008: { num: 910183008, name: 'Elysium (+8)', kind: 110, slot: 3, damage: 126, delay: 195, range: 10, weight: 35, duration: 14000, req_level: 70, req_intel: 160, req_cha: 112, fire_damage: 88, item_type: 4, icon_key: '1_8910_20_0' },
    910184008: { num: 910184008, name: 'Garp (+8)', kind: 110, slot: 3, damage: 126, delay: 195, range: 10, weight: 35, duration: 14000, req_level: 70, req_intel: 160, req_cha: 112, lightning_damage: 88, item_type: 4, icon_key: '1_8930_20_0' },
    910185008: { num: 910185008, name: 'Oasis Staff (+8)', kind: 110, slot: 3, damage: 131, delay: 195, range: 10, weight: 35, duration: 14000, req_level: 70, req_intel: 160, req_cha: 112, ice_damage: 96, item_type: 4, icon_key: '1_8920_20_0' },
    910171008: { num: 910171008, name: 'Scorpion Shield (+8)', kind: 60, slot: 2, delay: 100, range: 20, weight: 65, duration: 14000, ac: 195, req_level: 65, req_str: 90, fire_r: 30, cold_r: 30, lightning_r: 30, poison_r: 30, item_type: 4, icon_key: '1_7910_20_0' },
    910172008: { num: 910172008, name: 'Dread Shield (+8)', kind: 60, slot: 2, delay: 100, range: 20, weight: 70, duration: 16000, ac: 235, req_level: 70, req_str: 90, fire_r: 35, cold_r: 35, lightning_r: 35, magic_r: 20, item_type: 4, icon_key: '1_7920_20_0' },
    933001001: { num: 933001001, name: "Hero's Valor(+1)", kind: 93, slot: 12, delay: 100, range: 10, duration: 1, ac: 25, req_level: 1, item_type: 4, str_b: 12, sta_b: 10, max_hp_b: 120, fire_r: 18, cold_r: 18, lightning_r: 18, icon_key: '3_3011_20_0' },
    931001001: { num: 931001001, name: "Minotaur's Earring(+1)", kind: 91, slot: 10, delay: 100, range: 10, duration: 1, ac: 18, req_level: 1, item_type: 4, str_b: 12, max_hp_b: 150, fire_r: 15, lightning_r: 15, icon_key: '3_1031_00_0' },
    931002001: { num: 931002001, name: 'Priest Earring(+1)', kind: 91, slot: 10, delay: 100, range: 10, duration: 1, ac: 18, req_level: 1, item_type: 4, sta_b: 10, intel_b: 10, max_hp_b: 120, fire_r: 15, cold_r: 15, lightning_r: 15, icon_key: '3_1031_00_0' },
  };
  function getItem(num) {
    if (!DATA || !num) return null;
    const raw = DATA.itemsRaw[String(num)] || PUS_EXTRA[Number(num)];
    return raw ? hydrateItem(raw) : null;
  }

  // Persistent state in localStorage + IndexedDB mirror (with memory fallback)
  let storeCache = null;
  const memStorage = new Map();
  function lsGet(k) {
    try { return g.localStorage ? g.localStorage.getItem(k) : memStorage.get(k) || null; }
    catch { return memStorage.get(k) || null; }
  }
  function lsSet(k, v) {
    try { if (g.localStorage) g.localStorage.setItem(k, v); else memStorage.set(k, v); }
    catch { memStorage.set(k, v); }
  }

  let idbPromise = null;
  function openIdb() {
    if (idbPromise || typeof g.indexedDB === 'undefined') return idbPromise;
    idbPromise = new Promise((resolve) => {
      try {
        const req = g.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch { resolve(null); }
    });
    return idbPromise;
  }

  async function idbWrite(key, val) {
    const db = await openIdb();
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(val, key);
    } catch { }
  }

  // Restore backup from IndexedDB if localStorage was cleared
  if (typeof g.indexedDB !== 'undefined' && !lsGet(STORAGE_KEY) && !lsGet(LEGACY_STORAGE_KEY)) {
    openIdb().then((db) => {
      if (!db) return;
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(STORAGE_KEY);
        req.onsuccess = () => {
          if (req.result && typeof req.result === 'string' && !lsGet(STORAGE_KEY)) {
            lsSet(STORAGE_KEY, req.result);
            storeCache = null;
          }
        };
      } catch { }
    });
  }

  function defaultStore() {
    const uid = 'solo-user-1';
    return {
      version: 2,
      nextCharId: 101,
      users: [
        { id: uid, email: 'solo@gitko.local', account: 'solo', password: 'solo123' },
      ],
      sessionUserId: uid,
      characters: [],
      inventory: {}, // charId -> Array<{ slot, item_num, count, durability, sure_sn, bitis, kiralik, kilit_hash }>
      warehouse: {}, // userId -> { gold: 0, items: [] }
      repurchase: {}, // charId -> Array<{ id, item_num, count, price, at }>
      quests: {}, // charId -> Array<...>
      gmDamage: {},
      pms: [],
      botStates: [],
    };
  }

  function loadStore() {
    if (storeCache) return storeCache;
    try {
      let raw = lsGet(STORAGE_KEY);
      if (!raw) {
        raw = lsGet(LEGACY_STORAGE_KEY);
        if (raw) lsSet(STORAGE_KEY, raw);
      }
      storeCache = raw ? JSON.parse(raw) : defaultStore();
    } catch {
      storeCache = defaultStore();
    }
    if (!Array.isArray(storeCache.users) || !storeCache.users.length) {
      storeCache.users = defaultStore().users;
    }
    if (!storeCache.characters) storeCache.characters = [];
    if (!storeCache.inventory) storeCache.inventory = {};
    if (!storeCache.warehouse) storeCache.warehouse = {};
    if (!storeCache.repurchase) storeCache.repurchase = {};
    if (!Array.isArray(storeCache.pms)) storeCache.pms = [];
    if (!lsGet(SAVED_LOGIN_KEY) && storeCache.users[0]) {
      lsSet(SAVED_LOGIN_KEY, JSON.stringify({
        id: storeCache.users[0].account,
        email: storeCache.users[0].email,
        password: storeCache.users[0].password || 'solo123',
      }));
    }
    return storeCache;
  }

  function saveStore() {
    if (!storeCache) return;
    if (botEngine) {
      storeCache.botStates = botEngine.bots.map((b) => ({ id: b.id, level: b.level, np: b.np }));
    }
    try {
      const json = JSON.stringify(storeCache);
      lsSet(STORAGE_KEY, json);
      idbWrite(STORAGE_KEY, json);
    } catch { }
  }

  const authListeners = new Set();
  function makeSession(user) {
    if (!user) return null;
    return {
      access_token: `solo-tok-${user.id}`,
      refresh_token: `solo-ref-${user.id}`,
      token_type: 'bearer',
      expires_in: 86400 * 365,
      user: {
        id: user.id,
        email: user.email,
        user_metadata: { account: user.account },
      },
    };
  }

  function getActiveUser(store) {
    if (!store.sessionUserId) return null;
    return store.users.find((u) => u.id === store.sessionUserId) || null;
  }

  function notifyAuth(event, session) {
    for (const cb of authListeners) {
      try { cb(event, session); } catch { }
    }
  }

  function emitPgChange(table, eventType, newRow, oldRow = null) {
    for (const ch of channelListeners) {
      for (const l of ch._pgListeners) {
        if (l.table !== table) continue;
        if (l.event !== '*' && l.event !== eventType) continue;
        if (l.filter) {
          const m = /^(\w+)=eq\.(.+)$/.exec(l.filter);
          if (m) {
            const val = String((newRow || oldRow || {})[m[1]] ?? '');
            if (val !== m[2]) continue;
          }
        }
        queueMicrotask(() => {
          try { l.cb({ eventType, table, schema: 'public', new: newRow || {}, old: oldRow || {} }); } catch { }
        });
      }
    }
  }

  function resolveZoneId(z) {
    if (!z) return 'moradon';
    if (DATA?.zoneMap.has(z)) return z;
    for (const row of DATA?.db?.zones || []) {
      if (row.aliases?.includes(z)) return row.id;
    }
    return 'moradon';
  }

  function getZoneMobInstances(zoneRaw) {
    const zone = resolveZoneId(zoneRaw);
    if (zoneMobInstances.has(zone)) return zoneMobInstances.get(zone);
    const sps = DATA?.spawnersByZone.get(zone) || [];
    const list = [];
    for (const sp of sps) {
      const mon = DATA.db.monsters[sp.sid];
      if (!mon) continue;
      const cnt = Math.min(sp.count || 1, 6);
      for (let i = 0; i < cnt; i++) {
        const ang = (i / Math.max(1, cnt)) * Math.PI * 2;
        const dist = cnt > 1 ? Math.min(sp.radius || 8, 12) * 0.65 : 0;
        const mx = Math.round((sp.x + Math.cos(ang) * dist) * 10) / 10;
        const mz = Math.round((sp.z + Math.sin(ang) * dist) * 10) / 10;
        const inst = {
          id: nextMobInstId++,
          zone,
          spawner_id: sp.id,
          sid: sp.sid,
          x: mx,
          z: mz,
          hp: mon.max_hp,
          dead_until: null,
          last_hit_at: null,
          dot: null,
        };
        list.push(inst);
        mobInstanceById.set(inst.id, inst);
      }
    }
    zoneMobInstances.set(zone, list);
    return list;
  }

  function expNextFor(level) {
    return DATA?.levelExpMap.get(Number(level)) || Math.max(50, Number(level) * Number(level) * 50);
  }

  function baseClassCode(cls) {
    const c = Number(cls) || 101;
    return c < 100 ? c : c % 100;
  }

  function findChar(id) {
    const store = loadStore();
    return store.characters.find((c) => Number(c.id) === Number(id)) || null;
  }

  function getCharInv(charId) {
    const store = loadStore();
    if (!store.inventory[charId]) store.inventory[charId] = [];
    return store.inventory[charId];
  }

  function ensureActiveBuffs(ch) {
    const now = Date.now();
    const b = ch.buffs && typeof ch.buffs === 'object' ? { ...ch.buffs } : {};
    let changed = false;
    for (const [k, v] of Object.entries(b)) {
      if (v?.bitis && new Date(v.bitis).getTime() <= now) {
        delete b[k];
        changed = true;
      }
    }
    if (changed) { ch.buffs = b; saveStore(); }
    return b;
  }

  function computeCharStats(ch) {
    if (!ch) return null;
    ensureActiveBuffs(ch);
    const inv = getCharInv(ch.id);
    const eqItems = inv.filter((r) => r.slot >= 0 && (r.slot <= 13 || (r.slot >= 42 && r.slot <= 51) || r.slot === 91 || r.slot === 92)).map((r) => ({ row: r, it: getItem(r.item_num) })).filter((x) => x.it);

    let totalWeight = 0;
    for (const r of inv) {
      const it = getItem(r.item_num);
      if (it) totalWeight += (it.weight || 0) * (it.countable > 0 ? (r.count || 1) : 1);
    }

    let strB = 0, staB = 0, dexB = 0, intB = 0, chaB = 0;
    let hpB = 0, mpB = 0, acB = 0, weapDmg = 0;
    let mainWeapon = null;
    let fireR = 0, coldR = 0, lightR = 0, magicR = 0, poisonR = 0, curseR = 0;
    let daggerAc = 0, swordAc = 0, maceAc = 0, axeAc = 0, spearAc = 0, bowAc = 0;

    for (const { row, it } of eqItems) {
      const broken = !(it.countable > 0) && (it.duration || 0) > 1 && row.durability === 0;
      if (broken) continue;
      strB += it.str_b || 0;
      staB += it.sta_b || 0;
      dexB += it.dex_b || 0;
      intB += it.intel_b || 0;
      chaB += it.cha_b || 0;
      hpB += it.max_hp_b || 0;
      mpB += it.max_mp_b || 0;
      acB += it.ac || 0;
      fireR += it.fire_r || 0;
      coldR += it.cold_r || 0;
      lightR += it.lightning_r || 0;
      magicR += it.magic_r || 0;
      poisonR += it.poison_r || 0;
      curseR += it.curse_r || 0;
      daggerAc += it.dagger_ac || 0;
      swordAc += it.sword_ac || 0;
      maceAc += it.mace_ac || 0;
      axeAc += it.axe_ac || 0;
      spearAc += it.spear_ac || 0;
      bowAc += it.bow_ac || 0;

      if (row.slot === 6) {
        mainWeapon = it;
        weapDmg += (it.damage || 0) + (it.fire_damage || 0) + (it.ice_damage || 0) + (it.lightning_damage || 0) + (it.poison_damage || 0);
      } else if (row.slot === 8 && (it.damage || 0) > 0) {
        weapDmg += Math.floor(((it.damage || 0) + (it.fire_damage || 0) + (it.ice_damage || 0) + (it.lightning_damage || 0) + (it.poison_damage || 0)) * 0.5);
      }
    }

    // Apply buff bonuses
    let hpPct = 100, mpPct = 100, acPct = 100, atkPct = 100, buffAc = 0, buffHp = 0, buffMp = 0;
    for (const v of Object.values(ch.buffs || {})) {
      if (!v) continue;
      if (v.ac) buffAc += Number(v.ac) || 0;
      if (v.acpct && v.acpct !== 100) acPct = Math.max(acPct, Number(v.acpct));
      if (v.maxhp) buffHp += Number(v.maxhp) || 0;
      if (v.maxhppct && v.maxhppct !== 100) hpPct = Math.max(hpPct, Number(v.maxhppct));
      if (v.maxmp) buffMp += Number(v.maxmp) || 0;
      if (v.attack && v.attack !== 100) atkPct = Math.max(atkPct, Number(v.attack));
      if (v.str) strB += Number(v.str) || 0;
      if (v.sta) staB += Number(v.sta) || 0;
      if (v.dex) dexB += Number(v.dex) || 0;
      if (v.intel) intB += Number(v.intel) || 0;
      if (v.cha) chaB += Number(v.cha) || 0;
    }

    const lv = Number(ch.level) || 1;
    const totStr = (Number(ch.str) || 50) + strB;
    const totSta = (Number(ch.sta) || 50) + staB;
    const totDex = (Number(ch.dex) || 50) + dexB;
    const totInt = (Number(ch.intel) || 50) + intB;
    const totCha = (Number(ch.cha) || 50) + chaB;

    const cc = DATA?.db?.coef?.[ch.class] || DATA?.db?.coef?.[101] || { hp: 0.0015, mp: 0.001, sp: 0.0015, ac: 1, sword: 0.00013 };
    const clsSub = baseClassCode(ch.class);
    const isRogue = [2, 7, 8].includes(clsSub);
    const isMage = [3, 9, 10].includes(clsSub);
    const isPriest = [4, 11, 12].includes(clsSub);

    const maxHp = Math.max(60, Math.round((80 + lv * 18 + totSta * (2.5 + (cc.hp || 0.001) * 400) + hpB + buffHp) * (hpPct / 100)));
    const maxMp = Math.max(50, Math.round((60 + lv * 12 + (isMage || isPriest ? totInt : totSta) * 2.2 + mpB + buffMp) * (mpPct / 100)));

    const statForAp = isRogue ? totDex : isMage ? totInt : totStr;
    const gmBonus = Number(ch.gm_damage) || 0;
    const baseAp = Math.max(12, Math.round((statForAp * 0.75 + weapDmg * (1 + statForAp / 220) + lv * 2.5 + gmBonus) * (atkPct / 100)));
    const baseAc = Math.max(10, Math.round((totSta * 0.45 + lv * 1.6 + acB + buffAc) * (acPct / 100)));
    const maxWeight = Math.max(3000, Math.round((totStr + 50) * 35));

    ch.max_hp = maxHp;
    ch.max_mp = maxMp;
    ch.hp = Math.min(maxHp, Math.max(0, ch.dead ? 0 : (ch.hp ?? maxHp)));
    ch.mp = Math.min(maxMp, Math.max(0, ch.mp ?? maxMp));

    const premAktif = ch.premium && (!ch.premium.bitis || new Date(ch.premium.bitis).getTime() > Date.now());
    return {
      level: lv,
      exp: Number(ch.exp) || 0,
      exp_next: expNextFor(lv),
      hp: ch.hp,
      max_hp: maxHp,
      mp: ch.mp,
      max_mp: maxMp,
      gold: Number(ch.gold) || 0,
      cash: Number(ch.cash) || 0,
      tl: Number(ch.tl) || 0,
      np: Number(ch.ulus_puani) || 0,
      np_ay: Number(ch.ay_np) || 0,
      premium: premAktif ? ch.premium.ad : null,
      str: Number(ch.str) || 50,
      sta: Number(ch.sta) || 50,
      dex: Number(ch.dex) || 50,
      intel: Number(ch.intel) || 50,
      cha: Number(ch.cha) || 50,
      points: Number(ch.points) || 0,
      ability: {
        str: totStr, sta: totSta, dex: totDex, intel: totInt, cha: totCha,
        str_b: strB, sta_b: staB, dex_b: dexB, intel_b: intB, cha_b: chaB,
        ap: baseAp,
        ac: baseAc,
        weight: totalWeight,
        max_weight: maxWeight,
        fire_r: fireR, cold_r: coldR, lightning_r: lightR, magic_r: magicR, poison_r: poisonR, curse_r: curseR,
        dagger_ac: daggerAc, sword_ac: swordAc, mace_ac: maceAc, axe_ac: axeAc, spear_ac: spearAc, bow_ac: bowAc,
      },
    };
  }

  function giveStarterGear(charId, nation, clsSub) {
    const store = loadStore();
    const list = (store.inventory[charId] = []);
    const add = (slot, num, count = 1) => {
      const it = getItem(num);
      list.push({
        slot,
        item_num: num,
        count,
        durability: it ? (it.duration || 1000) : 1000,
        sure_sn: null,
        bitis: null,
        kiralik: false,
        kilit_hash: null,
      });
    };
    // 65 Lv. her job için +8 Chitin/Crimson set, +1 takılar, +7 silahlar (+7 Dual Shard, +7 IB, +7 Raptor, +7 Elixir, +7 Impact)
    // Donanım yuvaları: 0=Sağ Küpe, 1=Kask, 2=Sol Küpe, 3=Kolye, 4=Göğüslük, 6=Sağ El, 7=Kemer, 8=Sol El, 9=Sağ Yüzük, 10=Altlık, 11=Sol Yüzük, 12=Eldiven, 13=Bot
    add(3, 320310411); // Iron Necklace (+1)
    add(7, 340610371); // Iron Belt (+1)
    if (clsSub === 2) {
      // Rogue: +8 Rogue Chitin Set, +7 Dual Shard, çantada +7 Iron Bow + Ok, +1 Rogue Earring, +1 Ring of Life
      add(0, 310310411); add(2, 310310411);
      add(9, 330150321); add(11, 330150321);
      add(1, 245003008); add(4, 245001008); add(10, 245002008); add(12, 245004008); add(13, 245005008);
      add(6, 111210007); add(8, 111210007); // Dual Shard (+7)
      add(14, 168410007); // Iron Bow (+7)
      add(15, 391010000, 500); // Arrows x500
    } else if (clsSub === 3) {
      // Magician: +8 Crimson Set, +7 Elixir Staff, +1 Mage Earring, +1 Ring of Life
      add(0, 310310431); add(2, 310310431);
      add(9, 330150321); add(11, 330150321);
      add(1, 265003008); add(4, 265001008); add(10, 265002008); add(12, 265004008); add(13, 265005008);
      add(6, 181110007); // Elixir Staff (+7)
    } else if (clsSub === 4) {
      // Priest: +8 Priest Chitin Set, +7 Impact, Dread Shield, +1 Cleric Earring, +1 Ring of Life
      add(0, 310310421); add(2, 310310421);
      add(9, 330150321); add(11, 330150321);
      add(1, 285003008); add(4, 285001008); add(10, 285002008); add(12, 285004008); add(13, 285005008);
      add(6, 141110007); add(8, 910172008); // Impact (+7) + Dread Shield
    } else {
      // Warrior / Kurian: +8 Chitin Set, +7 Raptor, +1 Warrior Earring, +1 Ring of Courage
      add(0, 310310401); add(2, 310310401);
      add(9, 330110301); add(11, 330110301);
      add(1, 205003008); add(4, 205001008); add(10, 205002008); add(12, 205004008); add(13, 205005008);
      add(6, 156210007); // Raptor (+7)
    }
    // Starter HP / MP potions & Upgrade Scroll in bag
    add(16, 389010000, 100); // Holy water
    add(17, 389016000, 100); // Potion of spirit
    add(18, 379016000, 10);  // Upgrade Scroll
    add(19, 379021000, 10);  // Blessed Upgrade Scroll
  }

  function grantExpAndLevelUp(ch, amount) {
    let exp = (Number(ch.exp) || 0) + Math.max(0, Math.round(amount));
    let lv = Number(ch.level) || 1;
    let levelup = false;
    while (lv < 83) {
      const req = expNextFor(lv);
      if (exp < req) break;
      exp -= req;
      lv++;
      ch.points = (Number(ch.points) || 0) + 3;
      const sp = (ch.skill_points ||= { serbest: 0, 5: 0, 6: 0, 7: 0, 8: 0 });
      if (lv >= 10) sp.serbest = (Number(sp.serbest) || 0) + 2;
      levelup = true;
    }
    ch.level = lv;
    ch.exp = exp;
    if (levelup) {
      const st = computeCharStats(ch);
      ch.hp = st.max_hp;
      ch.mp = st.max_mp;
    }
    return levelup;
  }

  function rollMonsterLoot(ch, mobInst, mon) {
    const goldBase = Math.max(10, Math.round((mon.money || mon.level * 15) * (0.8 + Math.random() * 0.4)));
    const drops = [];
    const dt = DATA?.db?.drop_tables?.[mon.drop_index] || [];
    for (const d of dt) {
      if (!d || !d.item || !d.pct) continue;
      // Generous solo drop roll (OpenKO pct is out of 10000; boost slightly for fun solo feel)
      const roll = Math.random() * 10000;
      if (roll <= Math.min(10000, d.pct * 1.5)) {
        let itemNum = d.item;
        if (itemNum < 100000) {
          const grp = DATA.db.item_groups?.[itemNum];
          if (grp?.length) itemNum = grp[Math.floor(Math.random() * grp.length)];
          else itemNum = 0;
        }
        const it = getItem(itemNum);
        if (it && drops.length < 4) {
          drops.push({ num: it.num, count: 1, name: it.name });
        }
      }
    }
    const id = nextBoxId++;
    const box = {
      id,
      zone: mobInst.zone,
      x: mobInst.x,
      z: mobInst.z,
      owner: ch.id,
      items: drops,
      gold: goldBase,
      mob_name: mon.name,
      mob_id: mobInst.id,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 90000).toISOString(),
    };
    lootBoxes.set(id, box);
    emitPgChange('loot_boxes', 'INSERT', box);
    setTimeout(() => {
      if (lootBoxes.has(id)) {
        lootBoxes.delete(id);
        emitPgChange('loot_boxes', 'DELETE', null, box);
      }
    }, 91000);
    return box;
  }

  function killMob(ch, mobInst, mon) {
    mobInst.hp = 0;
    const regenMs = Math.max(6000, ((DATA.db.spawners.find((s) => s.id === mobInst.spawner_id)?.regen_sec) || 15) * 1000);
    mobInst.dead_until = new Date(Date.now() + regenMs).toISOString();
    const premAktif = ch.premium && (!ch.premium.bitis || new Date(ch.premium.bitis).getTime() > Date.now()) ? String(ch.premium.ad || '') : '';
    const expBuff = Object.values(ch.buffs || {}).some((v) => v?.exp_pct) ? 1.5 : 1;
    const expMult = (/exp|switching|platinum/i.test(premAktif) ? 2.5 : premAktif ? 1.5 : 1) * expBuff;
    const xpGain = Math.max(10, Math.round((mon.exp || 20) * 2 * expMult));
    const levelup = grantExpAndLevelUp(ch, xpGain);
    const box = rollMonsterLoot(ch, mobInst, mon);
    const noahBuff = Object.values(ch.buffs || {}).some((v) => v?.noah_pct) ? 2 : 1;
    if (box?.gold) box.gold = Math.round(box.gold * (/dc|switching|gold/i.test(premAktif) ? 1.8 : 1) * noahBuff);

    // Schedule respawn
    setTimeout(() => {
      mobInst.hp = mon.max_hp;
      mobInst.dead_until = null;
      emitPgChange('mob_instances', 'UPDATE', { ...mobInst });
    }, regenMs);

    emitPgChange('mob_instances', 'UPDATE', { ...mobInst });
    return { xpGain, levelup, box, regenMs };
  }

  function applyDamageToMob(ch, mobInst, mon, rawDmg) {
    const damage = Math.max(1, Math.round(rawDmg));
    mobInst.hp = Math.max(0, Number(mobInst.hp) - damage);
    mobInst.last_hit_at = new Date().toISOString();
    if (mobInst.hp <= 0) {
      const { xpGain, levelup, box } = killMob(ch, mobInst, mon);
      return {
        ok: true,
        hit: true,
        damage,
        mob_hp: 0,
        killed: true,
        gained: xpGain,
        levelup,
        respawn_at: mobInst.dead_until,
        box: box.id,
        box_x: box.x,
        box_z: box.z,
        box_gold: box.gold,
        drops: box.items,
        hp: ch.hp,
        max_hp: ch.max_hp,
        mp: ch.mp,
        max_mp: ch.max_mp,
        exp: ch.exp,
        level: ch.level,
        gold: ch.gold,
      };
    }
    emitPgChange('mob_instances', 'UPDATE', { ...mobInst });
    return {
      ok: true,
      hit: true,
      damage,
      mob_hp: mobInst.hp,
      killed: false,
      gained: 0,
      levelup: false,
      hp: ch.hp,
      max_hp: ch.max_hp,
      mp: ch.mp,
      max_mp: ch.max_mp,
      exp: ch.exp,
      level: ch.level,
      gold: ch.gold,
    };
  }

  function findFreeBagSlot(inv, countableNum = 0) {
    if (countableNum) {
      const existing = inv.find((r) => ((r.slot >= 14 && r.slot <= 41) || (r.slot >= 54 && r.slot <= 90 && r.slot !== 78)) && r.item_num === countableNum && (r.count || 1) < 9999);
      if (existing) return existing;
    }
    const used = new Set(inv.map((r) => r.slot));
    for (let s = 14; s <= 41; s++) if (!used.has(s)) return s;
    const bagSlots = [[52, 54, 65], [53, 66, 77], [78, 79, 90]];
    for (const [bagKey, a, b] of bagSlots) {
      if (inv.some((r) => r.slot === bagKey)) {
        for (let s = a; s <= b; s++) if (!used.has(s)) return s;
      }
    }
    return null;
  }

  function canEquipInSlot(ch, it, toSlot) {
    if (!it) return false;
    const st = computeCharStats(ch);
    const ab = st.ability;
    if ((it.req_level || 0) > (ch.level || 1)) return false;
    if ((it.req_str || 0) > ab.str) return false;
    if ((it.req_sta || 0) > ab.sta) return false;
    if ((it.req_dex || 0) > ab.dex) return false;
    if ((it.req_intel || 0) > ab.intel) return false;
    if ((it.req_cha || 0) > ab.cha) return false;
    if (toSlot > 13 && toSlot < 42) return true;
    const s = Number(it.slot);
    // Weapon/Shield slots (6 right, 8 left), Armor (1 chest, 4 head, 10 pads, 12 glove, 13 boots), Jewelry (0 ear, 2 neck, 3/5 ring, 7/9 belt)
    if (toSlot === 6 && [0, 1, 2, 3, 4].includes(s) && (it.damage > 0 || it.kind < 90)) return true;
    if (toSlot === 8 && [0, 1, 2, 3, 4].includes(s)) return true;
    if (toSlot === s) return true;
    if ((toSlot === 0 || toSlot === 2) && s === 10) return true; // earrings
    if ((toSlot === 1 || toSlot === 4) && [1, 4].includes(s)) return true;
    if (toSlot === 3 && s === 11) return true; // necklace
    if ((toSlot === 5 || toSlot === 7) && s === 12) return true; // rings
    if (toSlot === 9 && s === 14) return true; // belt
    if (toSlot >= 42) return true;
    return false;
  }

  // Row filtering helper matching Supabase PostgREST operators
  function applyFilters(rows, filters) {
    return rows.filter((row) => {
      for (const f of filters) {
        const val = row?.[f.col];
        if (f.op === 'eq' && val != f.val) return false;
        if (f.op === 'neq' && val == f.val) return false;
        if (f.op === 'gt' && !(val > f.val)) return false;
        if (f.op === 'gte' && !(val >= f.val)) return false;
        if (f.op === 'lt' && !(val < f.val)) return false;
        if (f.op === 'lte' && !(val <= f.val)) return false;
        if (f.op === 'in' && !(Array.isArray(f.val) ? f.val : []).some((x) => x == val)) return false;
        if (f.op === 'is') {
          if (f.val === null && val != null) return false;
          if (f.val !== null && val !== f.val) return false;
        }
        if (f.op === 'ilike') {
          const pat = String(f.val).replace(/^%|%$/g, '').toLowerCase();
          if (!String(val || '').toLowerCase().includes(pat)) return false;
        }
        if (f.op === 'not') {
          if (f.subOp === 'in') {
            const arr = String(f.val).replace(/[()]/g, '').split(',').map((x) => x.trim());
            if (arr.some((x) => String(val) === x)) return false;
          }
        }
        if (f.op === 'or') {
          const clauses = String(f.expr || '').split(/\s*,\s*(?=(?:[^()]*\([^()]*\))*[^()]*$)/);
          const matched = clauses.some((cl) => {
            const inner = /^and\((.+)\)$/.exec(cl.trim());
            const parts = (inner ? inner[1] : cl).split(',').map((s) => s.trim());
            return parts.every((p) => {
              const m = /^(\w+)\.(eq|neq|gt|gte|lt|lte)\.(.+)$/.exec(p);
              if (!m) return true;
              const rv = row?.[m[1]], tv = m[3];
              if (m[2] === 'eq') return String(rv) === tv;
              if (m[2] === 'neq') return String(rv) !== tv;
              return true;
            });
          });
          if (!matched) return false;
        }
      }
      return true;
    });
  }

  function buildTableQuery(table) {
    const q = {
      table,
      action: 'select',
      cols: '*',
      opts: {},
      filters: [],
      orders: [],
      limitVal: null,
      rangeFrom: null,
      rangeTo: null,
      singleMode: null,
      payload: null,
    };

    const builder = {
      select(cols = '*', opts = {}) { if (q.action === 'select') q.cols = cols; q.opts = opts || {}; return builder; },
      insert(rows) { q.action = 'insert'; q.payload = rows; return builder; },
      update(vals) { q.action = 'update'; q.payload = vals; return builder; },
      upsert(vals) { q.action = 'upsert'; q.payload = vals; return builder; },
      delete() { q.action = 'delete'; return builder; },
      eq(col, val) { q.filters.push({ op: 'eq', col, val }); return builder; },
      neq(col, val) { q.filters.push({ op: 'neq', col, val }); return builder; },
      gt(col, val) { q.filters.push({ op: 'gt', col, val }); return builder; },
      gte(col, val) { q.filters.push({ op: 'gte', col, val }); return builder; },
      lt(col, val) { q.filters.push({ op: 'lt', col, val }); return builder; },
      lte(col, val) { q.filters.push({ op: 'lte', col, val }); return builder; },
      in(col, val) { q.filters.push({ op: 'in', col, val }); return builder; },
      is(col, val) { q.filters.push({ op: 'is', col, val }); return builder; },
      ilike(col, val) { q.filters.push({ op: 'ilike', col, val }); return builder; },
      or(expr) { q.filters.push({ op: 'or', expr }); return builder; },
      not(col, subOp, val) { q.filters.push({ op: 'not', col, subOp, val }); return builder; },
      order(col, { ascending = true } = {}) { q.orders.push({ col, ascending }); return builder; },
      limit(n) { q.limitVal = n; return builder; },
      range(from, to) { q.rangeFrom = from; q.rangeTo = to; return builder; },
      single() { q.singleMode = 'single'; return builder; },
      maybeSingle() { q.singleMode = 'maybe'; return builder; },
      then(resolve, reject) { return execQuery(q).then(resolve, reject); },
      catch(reject) { return execQuery(q).catch(reject); },
      finally(fn) { return execQuery(q).finally(fn); },
    };
    return builder;
  }

  async function execQuery(q) {
    await ensureData();
    const store = loadStore();

    if (q.action === 'update' && q.table === 'characters') {
      const rows = applyFilters(store.characters, q.filters);
      for (const r of rows) {
        if (q.payload.zone) q.payload.zone = resolveZoneId(q.payload.zone);
        Object.assign(r, q.payload);
      }
      saveStore();
      return { data: q.singleMode ? (rows[0] || null) : rows, error: null };
    }

    if (q.action === 'delete' && q.table === 'characters') {
      const before = store.characters.length;
      const toDel = applyFilters(store.characters, q.filters);
      const ids = new Set(toDel.map((c) => c.id));
      store.characters = store.characters.filter((c) => !ids.has(c.id));
      for (const id of ids) delete store.inventory[id];
      saveStore();
      return { data: before !== store.characters.length ? toDel : [], error: null };
    }

    let source = [];
    switch (q.table) {
      case 'zones':
        source = DATA.db.zones.map((z) => ({ ...z }));
        break;
      case 'level_up':
        source = DATA.db.level_up;
        break;
      case 'race_bases':
        source = DATA.db.race_bases;
        break;
      case 'servers':
        source = [{ id: 1, name: 'Ares (Solo)', is_open: true, sort: 1, channels: 1 }];
        break;
      case 'giris_duyuru':
        source = [
          { baslik: 'Solo Offline Mode (OpenKO v1298)', metin: 'Playing locally with all 21 zones & OpenKO database — works without Supabase on localhost & GitHub Pages.', sira: 1 },
        ];
        break;
      case 'profiles':
        source = store.users.map((u) => ({ id: u.id, account: u.account, email: u.email }));
        break;
      case 'characters': {
        const be = ensureBotEngine();
        source = be ? [...store.characters, ...be.getAllAsCharacters()] : store.characters;
        break;
      }
      case 'gms':
        source = store.characters.filter((c) => !!c.gm_aktif).map((c) => ({ char_id: c.id }));
        break;
      case 'ranking': {
        const be = ensureBotEngine();
        const bots = be ? be.bots.map((b) => ({
          id: b.id, name: b.name, nation: b.nation, class: b.cls, level: b.level,
          np: b.np || 0, server_id: 1,
        })) : [];
        source = [
          ...store.characters.map((c) => ({
            id: c.id, name: c.name, nation: c.nation, class: c.class, level: c.level,
            np: c.ulus_puani || 0, server_id: c.server_id || 1,
          })),
          ...bots,
        ];
        break;
      }
      case 'merchant_stalls': {
        const be = ensureBotEngine();
        source = [...(store.playerStalls || []), ...(be ? be.merchantStalls : [])];
        break;
      }
      case 'merchant_items': {
        const be = ensureBotEngine();
        source = [...(store.playerStallItems || []), ...(be ? be.merchantItems : [])];
        break;
      }
      case 'pm_mesaj':
        source = store.pms || [];
        break;
      case 'kral':
      case 'muhafizlar':
      case 'towers':
      case 'dunya_objeleri':
      case 'ozel_harita':
      case 'reklam_alanlari':
      case 'alim_items':
      case 'sertifika':
      case 'kostum_bonus':
      case 'esya_ayar':
      case 'pelerin_tbl':
      case 'kupon_takas':
      case 'takas':
      case 'arazi_parca':
      case 'oyun_saati':
        source = [];
        break;
      case 'ayar_standart':
        source = [];
        break;
      case 'npc_placements':
        source = DATA.db.npc_placements;
        break;
      case 'npc_ozel':
        source = [];
        break;
      case 'npc_shop':
        source = DATA.db.npc_shop;
        break;
      case 'spawners': {
        const zf = q.filters.find((f) => f.col === 'zone' && f.op === 'eq');
        const rows = zf ? (DATA.spawnersByZone.get(resolveZoneId(zf.val)) || []) : DATA.db.spawners;
        source = rows.map((s) => ({ ...s, monsters: DATA.db.monsters[s.sid] || null }));
        break;
      }
      case 'monsters':
        source = Object.values(DATA.db.monsters);
        break;
      case 'monster_drops':
        source = DATA.db.monster_drops;
        break;
      case 'mob_instances': {
        const zf = q.filters.find((f) => f.col === 'zone' && f.op === 'eq');
        const idf = q.filters.find((f) => f.col === 'id' && f.op === 'eq');
        if (zf) {
          source = getZoneMobInstances(zf.val).map((inst) => ({ ...inst, monsters: DATA.db.monsters[inst.sid] || null }));
        } else if (idf) {
          const inst = mobInstanceById.get(Number(idf.val));
          source = inst ? [{ ...inst, monsters: DATA.db.monsters[inst.sid] || null }] : [];
        } else {
          source = [];
        }
        break;
      }
      case 'loot_boxes':
        source = [...lootBoxes.values()];
        break;
      case 'inventory': {
        const cf = q.filters.find((f) => f.col === 'char_id' && (f.op === 'eq' || f.op === 'in'));
        const cIds = cf ? (cf.op === 'in' ? cf.val : [cf.val]) : store.characters.map((c) => c.id);
        for (const cid of cIds) {
          for (const r of getCharInv(cid)) {
            source.push({
              ...r,
              char_id: Number(cid),
              kilit: r.kilit_hash || null,
              items: getItem(r.item_num),
            });
          }
        }
        break;
      }
      case 'items': {
        const eqNum = q.filters.find((f) => f.col === 'num' && f.op === 'eq');
        const inNums = q.filters.find((f) => f.col === 'num' && f.op === 'in');
        if (eqNum) {
          const it = getItem(eqNum.val);
          source = it ? [it] : [];
        } else if (inNums) {
          source = (inNums.val || []).map((n) => getItem(n)).filter(Boolean);
        } else {
          source = Object.keys(DATA.itemsRaw).slice(0, 2000).map((k) => getItem(k));
        }
        break;
      }
      case 'kapi_nokta':
        source = DATA.db.kapi_nokta;
        break;
      case 'kapi_warp':
        source = DATA.db.kapi_warp;
        break;
      default:
        source = [];
    }

    // Rewrite zone filter eq to resolved alias on tables storing zone ids
    const adjFilters = q.filters.map((f) => {
      if (f.col === 'zone' && f.op === 'eq') return { ...f, val: resolveZoneId(f.val) };
      if (f.col === 'zone' && f.op === 'in') return { ...f, val: (f.val || []).map(resolveZoneId) };
      return f;
    });

    let result = applyFilters(source, adjFilters);
    const totalCount = result.length;

    if (q.orders.length) {
      result = [...result].sort((a, b) => {
        for (const o of q.orders) {
          const va = a?.[o.col], vb = b?.[o.col];
          if (va === vb) continue;
          const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va ?? '').localeCompare(String(vb ?? ''));
          return o.ascending ? cmp : -cmp;
        }
        return 0;
      });
    }

    if (q.rangeFrom != null && q.rangeTo != null) {
      result = result.slice(q.rangeFrom, q.rangeTo + 1);
    } else if (q.limitVal != null) {
      result = result.slice(0, q.limitVal);
    }

    if (q.opts?.head) {
      return { data: null, error: null, count: q.opts.count ? totalCount : null };
    }
    if (q.singleMode === 'single') {
      return result.length ? { data: result[0], error: null } : { data: null, error: { message: 'Row not found' } };
    }
    if (q.singleMode === 'maybe') {
      return { data: result[0] || null, error: null };
    }
    return { data: result, error: null, count: q.opts?.count ? totalCount : null };
  }

  async function execRpc(fn, args = {}) {
    await ensureData();
    const store = loadStore();

    switch (fn) {
      // ---- Auth / Portal / Server ----
      case 'account_available': {
        const acc = String(args.p_account || '').trim().toLowerCase();
        return { data: !store.users.some((u) => u.account.toLowerCase() === acc), error: null };
      }
      case 'giris_eposta': {
        const id = String(args.p_id || '').trim().toLowerCase();
        const pwIn = String(args.p_sifre || '');
        let u = store.users.find((x) => x.account.toLowerCase() === id || x.email.toLowerCase() === id);
        if (!u) {
          // Auto-create local offline account if logging in with a new username!
          u = { id: 'solo-user-' + (store.users.length + 1), account: args.p_id.trim(), email: `${id}@gitko.local`, password: pwIn };
          store.users.push(u);
          saveStore();
        } else if (u.password && pwIn !== u.password && !(u.account === 'solo' && (pwIn === 'solo' || pwIn === 'solo123'))) {
          return { data: null, error: { message: 'Incorrect password for local account.' } };
        }
        return { data: u.email, error: null };
      }
      case 'web_gm_mi':
      case 'bakim_giris':
        return { data: fn === 'bakim_giris' ? { gm: true } : true, error: null };
      case 'bakim_durum':
        return { data: false, error: null };
      case 'launcher_dosyalar':
        return { data: [], error: null };
      case 'server_doluluk':
        return { data: [{ id: 1, doluluk: 2 }], error: null };
      case 'kral_durum':
      case 'kral_sunucu':
        return { data: { k1: 'KralWarrior', k2: 'SirArthur' }, error: null };
      case 'ceza_durum':
      case 'session_durum':
      case 'baglanti_ping':
      case 'session_claim':
      case 'session_ping2':
      case 'session_release':
      case 'koruma_baslat':
      case 'mg_bildir':
      case 'mg_istemci':
        return { data: { ok: true }, error: null };
      case 'etkinlik_liste':
      case 'oto_duyuru_liste':
      case 'heykel_liste':
      case 'rutbe_sembol':
      case 'klan_bilezik':
      case 'gm_esya_kat_liste':
      case 'esya_silinenler':
      case 'gunluk_sira_liste':
        return { data: [], error: null };
      case 'klan_ilk5': {
        const be = ensureBotEngine();
        return { data: be ? be.getClanLeaderboard(args.p_ulus || 1) : [], error: null };
      }
      case 'web_siralama': {
        const be = ensureBotEngine();
        let all = [
          ...store.characters.map((c) => ({ id: c.id, name: c.name, nation: c.nation, class: c.class, level: c.level, np: c.ulus_puani || 0 })),
          ...(be ? be.bots.map((b) => ({ id: b.id, name: b.name, nation: b.nation, class: b.cls, level: b.level, np: b.np || 0 })) : []),
        ];
        if (args.p_ulus) all = all.filter((r) => Number(r.nation) === Number(args.p_ulus));
        if (args.p_sinif) all = all.filter((r) => baseClassCode(r.class) === Number(args.p_sinif));
        if (args.p_ara) { const q = String(args.p_ara).toLowerCase(); all = all.filter((r) => r.name.toLowerCase().includes(q)); }
        all.sort((a, b) => args.p_olcut === 'np' ? (b.np - a.np) : (b.level - a.level || b.np - a.np));
        return { data: all.slice(0, Number(args.p_limit) || 50), error: null };
      }
      case 'klan_pelerin_bilgi':
        return { data: {}, error: null };
      case 'oyun_saati':
        return { data: { saat: 12 }, error: null };

      // ---- Character Create / Appearance ----
      case 'create_character': {
        const user = getActiveUser(store) || store.users[0];
        const name = String(args.p_name || '').trim();
        if (!name) return { data: null, error: { message: 'Character name is required.' } };
        if (store.characters.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
          return { data: null, error: { message: 'A character with this name already exists.' } };
        }
        const race = Number(args.p_race) || 12;
        const nation = race <= 6 ? 1 : 2;
        const clsSub = Number(args.p_class) || 1;
        const classCode = nation * 100 + clsSub;
        const id = store.nextCharId++;
        const ch = {
          id,
          owner: user.id,
          server_id: Number(args.p_server) || 1,
          slot: Number(args.p_slot) || 0,
          name,
          nation,
          race,
          class: classCode,
          face: Number(args.p_face) || 0,
          hair: Number(args.p_hair) || 0,
          sac_renk: null,
          level: 65,
          exp: 0,
          points: 192,
          str: Number(args.p_str) || 60,
          sta: Number(args.p_sta) || 60,
          dex: Number(args.p_dex) || 60,
          intel: Number(args.p_int) || 50,
          cha: Number(args.p_cha) || 50,
          hp: 250,
          max_hp: 250,
          mp: 180,
          max_mp: 180,
          gold: 10000000,
          cash: 999999,
          tl: 0,
          ulus_puani: 0,
          ay_np: 0,
          zone: 'moradon',
          x: 306,
          y: 0,
          z: 352,
          yaw: 0,
          dead: false,
          buffs: {},
          skill_points: { serbest: 120, 5: 0, 6: 0, 7: 0, 8: 0 },
          gm_damage: 0,
          gm_olumsuz: false,
          gm_aktif: false,
        };
        store.characters.push(ch);
        giveStarterGear(id, nation, clsSub);
        computeCharStats(ch);
        ch.hp = ch.max_hp;
        ch.mp = ch.max_mp;
        saveStore();
        return { data: id, error: null };
      }
      case 'irk_gorunum': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        ch.race = Number(args.p_race) || ch.race;
        ch.face = Number(args.p_face) || 0;
        ch.hair = Number(args.p_hair) || 0;
        saveStore();
        return { data: { ok: true }, error: null };
      }
      case 'sac_renk_ayarla': {
        const ch = findChar(args.p_char);
        if (ch) { ch.sac_renk = args.p_rgb >= 0 ? args.p_rgb : null; saveStore(); }
        return { data: { ok: true }, error: null };
      }

      // ---- Stats / Skills / Reset ----
      case 'char_stats': {
        const ch = findChar(args.p_char);
        return { data: computeCharStats(ch), error: null };
      }
      case 'add_stat': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: null, error: { message: 'Character not found.' } };
        const n = Math.max(1, Number(args.p_n) || 1);
        const k = args.p_stat;
        if (!['str', 'sta', 'dex', 'intel', 'cha'].includes(k)) return { data: null, error: { message: 'Invalid stat.' } };
        if ((ch.points || 0) < n) return { data: null, error: { message: 'Not enough stat points.' } };
        ch.points -= n;
        ch[k] = (Number(ch[k]) || 50) + n;
        const st = computeCharStats(ch);
        saveStore();
        return { data: st, error: null };
      }
      case 'reset_ucret_bilgi': {
        const ch = findChar(args.p_char);
        const lv = Number(ch?.level) || 1;
        return { data: { level: lv, restat: lv * 1000, reskill: lv * 1000 }, error: null };
      }
      case 'stat_reset': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, mesaj: 'Character not found.' }, error: null };
        const inv = getCharInv(ch.id);
        if (inv.some((r) => r.slot >= 0 && r.slot <= 13)) {
          return { data: { ok: false, mesaj: 'Unequip all items before resetting stats.' }, error: null };
        }
        const base = DATA.db.race_bases.find((b) => b.race === ch.race) || { str: 60, sta: 60, dex: 60, intel: 50, cha: 50, free: 10 };
        const totalUsed = (ch.str + ch.sta + ch.dex + ch.intel + ch.cha + (ch.points || 0))
          - (base.str + base.sta + base.dex + base.intel + base.cha);
        ch.str = base.str; ch.sta = base.sta; ch.dex = base.dex; ch.intel = base.intel; ch.cha = base.cha;
        ch.points = Math.max(0, totalUsed);
        const st = computeCharStats(ch);
        saveStore();
        return { data: { ok: true, mesaj: 'Your stats have been reset.', stats: st }, error: null };
      }
      case 'skill_info': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: null, error: null };
        const sp = (ch.skill_points ||= { serbest: 0, 5: 0, 6: 0, 7: 0, 8: 0 });
        const sub = baseClassCode(ch.class);
        const meslek = ![1, 2, 3, 4, 13].includes(sub);
        const toplam = (sp.serbest || 0) + (sp[5] || 0) + (sp[6] || 0) + (sp[7] || 0) + (sp[8] || 0);
        return { data: { sinif: ch.class, meslek, toplam, ...sp }, error: null };
      }
      case 'skill_open': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, mesaj: 'Character not found.' }, error: null };
        if ((ch.level || 1) < 10) return { data: { ok: false, mesaj: 'You must be at least level 10 to unlock your job specialty.' }, error: null };
        const nat = Math.floor(ch.class / 100) * 100 || 100;
        const sub = baseClassCode(ch.class);
        const promo = { 1: 5, 2: 7, 3: 9, 4: 11, 13: 14, 5: 6, 7: 8, 9: 10, 11: 12, 14: 15 };
        if (promo[sub] && ((sub < 5 || sub === 13) || (ch.level || 1) >= 60)) {
          ch.class = nat + promo[sub];
          const sp = (ch.skill_points ||= { serbest: 0, 5: 0, 6: 0, 7: 0, 8: 0 });
          const expected = Math.max(0, ((ch.level || 1) - 9) * 2);
          const cur = (sp.serbest || 0) + (sp[5] || 0) + (sp[6] || 0) + (sp[7] || 0) + (sp[8] || 0);
          if (expected > cur) sp.serbest = (sp.serbest || 0) + (expected - cur);
          saveStore();
          return { data: { ok: true, class: ch.class, mesaj: 'Congratulations! Your class and skill trees have been unlocked.' }, error: null };
        }
        return { data: { ok: true, class: ch.class, mesaj: 'Your skills are already unlocked.' }, error: null };
      }
      case 'skill_point_add': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: null, error: { message: 'Character not found.' } };
        const sp = (ch.skill_points ||= { serbest: 0, 5: 0, 6: 0, 7: 0, 8: 0 });
        const tab = Number(args.p_tab);
        if (![5, 6, 7, 8].includes(tab)) return { data: null, error: { message: 'Invalid tab.' } };
        if ((sp.serbest || 0) <= 0) return { data: null, error: { message: 'Not enough skill points.' } };
        sp.serbest--;
        sp[tab] = (Number(sp[tab]) || 0) + 1;
        saveStore();
        return execRpc('skill_info', { p_char: ch.id });
      }
      case 'skill_reset': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, mesaj: 'Character not found.' }, error: null };
        const sp = (ch.skill_points ||= { serbest: 0, 5: 0, 6: 0, 7: 0, 8: 0 });
        const tot = (sp.serbest || 0) + (sp[5] || 0) + (sp[6] || 0) + (sp[7] || 0) + (sp[8] || 0);
        ch.skill_points = { serbest: tot, 5: 0, 6: 0, 7: 0, 8: 0 };
        saveStore();
        return { data: { ok: true, gold: ch.gold, mesaj: 'All skill points have been refunded.' }, error: null };
      }

      // ---- Inventory ----
      case 'inv_move': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: null, error: { message: 'Character not found.' } };
        const from = Number(args.p_from), to = Number(args.p_to);
        const inv = getCharInv(ch.id);
        const aIdx = inv.findIndex((r) => r.slot === from);
        if (aIdx < 0) return { data: null, error: { message: 'Item not found.' } };
        const a = inv[aIdx];
        const bIdx = inv.findIndex((r) => r.slot === to);
        const b = bIdx >= 0 ? inv[bIdx] : null;
        const itA = getItem(a.item_num);
        if (to <= 13 && !canEquipInSlot(ch, itA, to)) {
          return { data: null, error: { message: 'Eşya kuşanılmaz (level / stat / class yetersiz).' } };
        }
        if (b && from <= 13 && !canEquipInSlot(ch, getItem(b.item_num), from)) {
          return { data: null, error: { message: 'Eşyalar yer değiştiremez.' } };
        }
        if (b && a.item_num === b.item_num && (itA?.countable || 0) > 0 && from >= 14 && to >= 14) {
          b.count = (b.count || 1) + (a.count || 1);
          inv.splice(aIdx, 1);
        } else {
          a.slot = to;
          if (b) b.slot = from;
        }
        const st = computeCharStats(ch);
        saveStore();
        return { data: st, error: null };
      }
      case 'inv_destroy': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: null, error: { message: 'Character not found.' } };
        const inv = getCharInv(ch.id);
        const idx = inv.findIndex((r) => r.slot === Number(args.p_slot));
        if (idx >= 0) {
          const [rem] = inv.splice(idx, 1);
          const rep = (store.repurchase[ch.id] ||= []);
          const it = getItem(rem.item_num);
          rep.unshift({ id: Date.now(), item_num: rem.item_num, name: it?.name || 'Item', count: rem.count || 1, fiyat: Math.max(100, it?.buy_price || 100) });
          if (rep.length > 30) rep.length = 30;
        }
        const st = computeCharStats(ch);
        saveStore();
        return { data: st, error: null };
      }
      case 'inv_sirala': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: null, error: { message: 'Character not found.' } };
        const inv = getCharInv(ch.id);
        const eq = inv.filter((r) => r.slot < 14 || r.slot >= 42);
        const bag = inv.filter((r) => r.slot >= 14 && r.slot <= 41).sort((a, b) => a.item_num - b.item_num);
        bag.forEach((r, i) => { r.slot = 14 + i; });
        store.inventory[ch.id] = [...eq, ...bag];
        const st = computeCharStats(ch);
        saveStore();
        return { data: st, error: null };
      }
      case 'esya_kullan': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        const inv = getCharInv(ch.id);
        const idx = inv.findIndex((r) => r.slot === Number(args.p_slot));
        if (idx < 0) return { data: { ok: false, reason: 'Item not found.' }, error: null };
        const row = inv[idx];
        const num = Number(row.item_num);
        const it = getItem(num);
        if (!it) return { data: { ok: false, reason: 'Invalid item.' }, error: null };
        computeCharStats(ch);
        const nm = String(it.name || '').toLowerCase();
        const PREM_MAP = {
          399295859: 'Switching Premium', 399281685: 'DC Premium', 399282686: 'EXP Premium',
          399292764: 'WAR Premium', 800880000: 'Platinum Premium', 800080000: 'Gold Premium', 900771000: 'Bronze Premium',
        };
        const COS_SLOT = {
          800181000: [42, 'cos_kask', { maxhp: 100, ac: 20 }],
          800186000: [42, 'cos_kask', { maxhp: 100, ac: 20 }],
          800180000: [43, 'cos_armor', { maxhp: 200, ac: 35 }],
          800182000: [43, 'cos_armor', { maxhp: 200, ac: 35 }],
          800183000: [43, 'cos_armor', { maxhp: 200, ac: 35 }],
          800185000: [43, 'cos_armor', { maxhp: 200, ac: 35 }],
          810164000: [47, 'cos_wing', { maxhp: 300, ac: 50 }],
          810165000: [47, 'cos_wing', { maxhp: 300, ac: 50 }],
          810166000: [47, 'cos_wing', { maxhp: 300, ac: 50 }],
          900386000: [48, 'cos_peri', {}],
          900387000: [48, 'cos_peri', {}],
          800450000: [48, 'cos_peri', {}],
          814663000: [49, 'cos_tattoo', { attack: 20, ac: 30 }],
          900903000: [49, 'cos_tattoo', { attack: 20, ac: 30 }],
          900904000: [49, 'cos_tattoo', { attack: 20, ac: 30 }],
          900905000: [49, 'cos_tattoo', { attack: 20, ac: 30 }],
          900906000: [49, 'cos_tattoo', { attack: 25, ac: 35 }],
          800184000: [50, 'cos_pathos', { attack: 25, ac: 30 }],
          900920000: [92, 'cos_emblem', { maxhp: 150, ac: 25 }],
          900921000: [92, 'cos_emblem', { maxhp: 200, ac: 30 }],
          900922000: [91, 'cos_star', { maxhp: 50, attack: 15 }],
        };
        const SCROLL_BUFF = {
          800078000: ['hp2000', '2000 Health+ Scroll', { maxhp: 2000 }],
          800076000: ['ac350', 'Scroll of Armor 350', { ac: 350 }],
          800010000: ['ac300', 'Scroll of Armor 300', { ac: 300 }],
          800014000: ['ap20', 'Attack Damage+ 20%', { attack: 40 }],
          800015000: ['swift', 'Speed+ Potion', { hiz: 150 }],
          800005000: ['dex', 'DEX+ Scroll', { dex: 15 }],
          900911000: ['hypernoah', 'Hyper Noah (+100% Coin)', { noah_pct: 100 }],
          900929000: ['npinc', 'NP Increase (+5 NP)', { np_bonus: 5 }],
          900930000: ['mountexp', 'Mount Scroll (+50% EXP)', { exp_pct: 50 }],
          900931000: ['kratos', 'Prayer of Kratos Power', { attack: 25 }],
          900932000: ['wepenchant', 'Weapon Enchant Scroll', { attack: 30 }],
          900933000: ['armenchant', 'Armor Enchant Scroll', { ac: 100 }],
        };
        if (num === 900901000) {
          ch.genie_sure = 7200;
          inv.splice(idx, 1);
          saveStore();
          return { data: { ok: true, kalan: 0, ad: it.name, mesaj: 'Genie 15 Days activated!', yenile: true }, error: null };
        }
        if (PREM_MAP[num]) {
          ch.premium = { ad: PREM_MAP[num], bitis: new Date(Date.now() + 30 * 86400000).toISOString() };
          inv.splice(idx, 1);
          saveStore();
          return { data: { ok: true, kalan: 0, ad: it.name, mesaj: `${PREM_MAP[num]} activated (30 days)!`, yenile: true }, error: null };
        }
        if (num === 800440000 || num === 900907000) {
          const bagSlot = [52, 53, 78].find((s) => !inv.some((r) => r.slot === s));
          if (bagSlot == null) return { data: { ok: false, reason: 'All 3 Magic Bag slots are already active.' }, error: null };
          inv.splice(idx, 1);
          inv.push({ slot: bagSlot, item_num: num, count: 1, durability: 1, sure_sn: 30 * 86400, bitis: new Date(Date.now() + 30 * 86400000).toISOString(), kiralik: false, kilit_hash: null });
          saveStore();
          return { data: { ok: true, kalan: 0, ad: it.name, mesaj: 'Magic Bag activated (+12 slots)!', yenile: true }, error: null };
        }
        if (COS_SLOT[num]) {
          const [tSlot, bKey, bStats] = COS_SLOT[num];
          const oldIdx = inv.findIndex((r) => r.slot === tSlot);
          if (oldIdx >= 0) {
            const free = findFreeBagSlot(inv, 0);
            if (free == null) return { data: { ok: false, reason: 'Inventory is full.' }, error: null };
            inv[oldIdx].slot = free;
          }
          const moved = inv.splice(idx, 1)[0];
          moved.slot = tSlot;
          moved.bitis = new Date(Date.now() + 30 * 86400000).toISOString();
          inv.push(moved);
          ch.buffs = { ...(ch.buffs || {}), [bKey]: { ad: it.name, id: num, ...bStats, bitis: moved.bitis } };
          computeCharStats(ch);
          saveStore();
          return { data: { ok: true, kalan: 0, ad: it.name, mesaj: `${it.name} equipped & activated!`, yenile: true, hp: ch.hp, mp: ch.mp, max_hp: ch.max_hp, max_mp: ch.max_mp }, error: null };
        }
        if (SCROLL_BUFF[num]) {
          const [bKey, bAd, bStats] = SCROLL_BUFF[num];
          const bitis = new Date(Date.now() + 1800 * 1000).toISOString();
          ch.buffs = { ...(ch.buffs || {}), [bKey]: { ad: bAd, id: num, ...bStats, bitis } };
          const rem = (row.durability > 1 ? row.durability : row.count) - 1;
          let kalan = 0;
          if (row.durability > 1) { row.durability = rem; kalan = row.count; }
          else { row.count = Math.max(0, (row.count || 1) - 1); kalan = row.count; if (kalan <= 0) inv.splice(idx, 1); }
          computeCharStats(ch);
          saveStore();
          return { data: { ok: true, kalan, hak: row.durability, ad: it.name, buff: { key: bKey, ad: bAd, sure: 1800 }, hp: ch.hp, mp: ch.mp, max_hp: ch.max_hp, max_mp: ch.max_mp }, error: null };
        }
        if (it.effect1 >= 490000) {
          const isMp = /spirit|intelligence|sagacity|wisdom|soul|\bmp\b|mana/.test(nm);
          const amt = Math.max(45, (it.effect2 || 0) > 1000 ? 720 : (it.effect2 || 0) > 100 ? it.effect2 : 180);
          if (isMp) ch.mp = Math.min(ch.max_mp, (ch.mp || 0) + amt);
          else ch.hp = Math.min(ch.max_hp, (ch.hp || 0) + amt);
        }
        row.count = (row.count || 1) - 1;
        const kalan = Math.max(0, row.count);
        if (kalan <= 0) inv.splice(idx, 1);
        saveStore();
        return { data: { ok: true, kalan, hp: ch.hp, mp: ch.mp, max_hp: ch.max_hp, max_mp: ch.max_mp, ad: it.name }, error: null };
      }
      case 'cash_sertifika': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        const inv = getCharInv(ch.id);
        const idx = inv.findIndex((r) => r.slot === Number(args.p_slot));
        if (idx < 0) return { data: { ok: false, reason: 'Item not found.' }, error: null };
        const KC_MAP = { 900912000: 100, 900913000: 350, 900914000: 700, 900915000: 1200, 900916000: 2100, 900917000: 10000 };
        const miktar = KC_MAP[Number(inv[idx].item_num)] || 100;
        inv.splice(idx, 1);
        ch.cash = (Number(ch.cash) || 0) + miktar;
        saveStore();
        return { data: { ok: true, miktar, cash: ch.cash }, error: null };
      }
      case 'starter_pack_ac': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        const inv = getCharInv(ch.id);
        const idx = inv.findIndex((r) => r.slot === Number(args.p_slot) && Number(r.item_num) === 900900000);
        if (idx < 0) return { data: { ok: false, reason: 'Starter Package not found.' }, error: null };
        inv.splice(idx, 1);
        const GIFTS = [
          [800880000, 1], [900901000, 1], [900906000, 1], [800182000, 1], [800186000, 1], [900922000, 1],
          [800440000, 1], [800440000, 1], [800442000, 1], [800450000, 1], [900071000, 1], [900072000, 1],
          [900930000, 5], [900931000, 1], [800015000, 1], [900932000, 1], [900933000, 1], [810166000, 1],
          [900915000, 1], [900929000, 1], [810227000, 1],
        ];
        const freeSlots = [];
        const used = new Set(inv.map((r) => r.slot));
        for (let s = 14; s <= 41; s++) if (!used.has(s)) freeSlots.push(s);
        for (let s = 54; s <= 77; s++) if (!used.has(s)) freeSlots.push(s);
        let added = 0;
        for (const [gNum, gCnt] of GIFTS) {
          const it = getItem(gNum);
          const sl = freeSlots.shift();
          if (sl == null || !it) continue;
          inv.push({ slot: sl, item_num: gNum, count: gCnt, durability: it.duration || 1, sure_sn: null, bitis: null, kiralik: false, kilit_hash: null });
          added++;
        }
        saveStore();
        return { data: { ok: true, added }, error: null };
      }
      case 'sure_baslat':
        return { data: { ok: true, bitis: new Date(Date.now() + 86400 * 30 * 1000).toISOString() }, error: null };
      case 'esyadb_al':
      case 'gm_give_item': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: null, error: { message: 'Character not found.' } };
        const inv = getCharInv(ch.id);
        const num = Number(args.p_num);
        const cnt = Math.max(1, Number(args.p_count) || 1);
        const it = getItem(num);
        if (!it) return { data: null, error: { message: 'Item not found in local DB.' } };
        const target = findFreeBagSlot(inv, it.countable > 0 ? num : 0);
        if (target == null) return { data: null, error: { message: 'Inventory is full.' } };
        if (typeof target === 'object') target.count = (target.count || 1) + cnt;
        else inv.push({ slot: target, item_num: num, count: it.countable > 0 ? cnt : 1, durability: it.duration || 1000, sure_sn: null, bitis: null, kiralik: false, kilit_hash: null });
        saveStore();
        return { data: { ok: true, num, name: it.name, count: cnt }, error: null };
      }

      // ---- Regen, Revive, Combat, Skills ----
      case 'regen': {
        const ch = findChar(args.p_char);
        if (!ch || ch.dead) return { data: { ok: false }, error: null };
        const st = computeCharStats(ch);
        ch.hp = Math.min(st.max_hp, (ch.hp || 0) + Math.max(8, Math.round(st.max_hp * 0.05)));
        ch.mp = Math.min(st.max_mp, (ch.mp || 0) + Math.max(8, Math.round(st.max_mp * 0.06)));
        saveStore();
        return { data: { ok: true, hp: ch.hp, mp: ch.mp, max_hp: st.max_hp, max_mp: st.max_mp }, error: null };
      }
      case 'dinlen_tick': {
        const ch = findChar(args.p_char);
        if (!ch || ch.dead) return { data: { ok: false }, error: null };
        const st = computeCharStats(ch);
        ch.hp = Math.min(st.max_hp, (ch.hp || 0) + Math.max(15, Math.round(st.max_hp * 0.12)));
        ch.mp = Math.min(st.max_mp, (ch.mp || 0) + Math.max(15, Math.round(st.max_mp * 0.12)));
        saveStore();
        return { data: { ok: true, hp: ch.hp, mp: ch.mp }, error: null };
      }
      case 'revive': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false }, error: null };
        ch.dead = false;
        const st = computeCharStats(ch);
        ch.hp = st.max_hp;
        ch.mp = st.max_mp;
        const z = DATA.zoneMap.get(resolveZoneId(ch.zone)) || DATA.zoneMap.get('moradon');
        ch.x = Number(ch.nation) === 2 ? (z.elmo_x ?? z.start_x) : (z.karus_x ?? z.start_x);
        ch.z = Number(ch.nation) === 2 ? (z.elmo_z ?? z.start_z) : (z.karus_z ?? z.start_z);
        saveStore();
        return { data: { ok: true, hp: ch.hp, mp: ch.mp, x: ch.x, z: ch.z, zone: ch.zone }, error: null };
      }
      case 'buff_remove': {
        const ch = findChar(args.p_char);
        if (ch?.buffs) { delete ch.buffs[args.p_key]; saveStore(); }
        return { data: { ok: true }, error: null };
      }
      case 'mob_eve_dondu': {
        const m = mobInstanceById.get(Number(args.p_mob));
        const mon = m && DATA.db.monsters[m.sid];
        if (m && mon) { m.hp = mon.max_hp; emitPgChange('mob_instances', 'UPDATE', { ...m }); }
        return { data: { ok: !!m, hp: m?.hp || 0 }, error: null };
      }
      case 'mob_attack': {
        const ch = findChar(args.p_char);
        const m = mobInstanceById.get(Number(args.p_mob));
        const mon = m && DATA.db.monsters[m.sid];
        if (!ch) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        if (ch.dead) return { data: { ok: false, reason: 'ölü' }, error: null };
        if (!m || !mon || m.hp <= 0) return { data: { ok: false, reason: 'Target is already dead.' }, error: null };
        const st = computeCharStats(ch);
        const inv = getCharInv(ch.id);
        const weaponRow = inv.find((r) => r.slot === 6);
        const weapon = weaponRow ? getItem(weaponRow.item_num) : null;
        let okKalan = null;
        if (weapon && [70, 71].includes(Number(weapon.kind))) {
          const arr = inv.find((r) => r.slot >= 14 && getItem(r.item_num)?.kind === 70 && r.num !== weapon.num) || inv.find((r) => r.item_num === 391010000);
          if (arr) {
            arr.count = Math.max(0, (arr.count || 1) - 1);
            okKalan = arr.count;
            if (arr.count <= 0) inv.splice(inv.indexOf(arr), 1);
          }
        }
        const mit = Math.max(0.25, 100 / (100 + Math.max(0, (mon.ac || 20) * 0.45)));
        const dmg = st.ability.ap * mit * (0.9 + Math.random() * 0.25);
        const res = applyDamageToMob(ch, m, mon, dmg);
        if (okKalan != null) res.ok_kalan = okKalan;
        saveStore();
        return { data: res, error: null };
      }
      case 'mob_strike': {
        const ch = findChar(args.p_char);
        const m = mobInstanceById.get(Number(args.p_mob));
        const mon = m && DATA.db.monsters[m.sid];
        if (!ch || ch.dead || !m || !mon || m.hp <= 0) return { data: { ok: false }, error: null };
        const st = computeCharStats(ch);
        const raw = Math.max(1, (mon.damage || 10) * (0.85 + Math.random() * 0.3));
        const hitDmg = ch.gm_olumsuz ? 0 : Math.max(1, Math.round(raw * (80 / (80 + st.ability.ac * 0.5))));
        ch.hp = Math.max(0, (ch.hp || 0) - hitDmg);
        const dead = ch.hp <= 0;
        if (dead) ch.dead = true;
        saveStore();
        return { data: { ok: true, damage: hitDmg, hp: ch.hp, max_hp: st.max_hp, dead }, error: null };
      }
      case 'mob_dot_tik': {
        const ch = findChar(args.p_char);
        const m = mobInstanceById.get(Number(args.p_mob));
        const mon = m && DATA.db.monsters[m.sid];
        if (!ch || !m || !mon || m.hp <= 0 || !m.dot || m.dot.ticks <= 0) return { data: { ok: false, bitti: true }, error: null };
        m.dot.ticks--;
        const res = applyDamageToMob(ch, m, mon, m.dot.dmg);
        if (m.dot.ticks <= 0) m.dot = null;
        res.bitti = !m.dot;
        saveStore();
        return { data: res, error: null };
      }
      case 'skill_use': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        if (ch.dead) return { data: { ok: false, reason: 'ölü' }, error: null };
        const sid = Number(args.p_skill);
        const mg = DATA.magicByNum.get(sid);
        if (!mg) return { data: { ok: false, reason: 'Unknown skill.' }, error: null };
        const st = computeCharStats(ch);
        const msp = Number(mg.msp) || 0;
        if (msp > 0 && ch.mp < msp) return { data: { ok: false, reason: 'Not enough MP/SP.' }, error: null };
        if (msp > 0) ch.mp = Math.max(0, ch.mp - msp);

        const t1 = DATA.type1.get(sid), t2 = DATA.type2.get(sid), t3 = DATA.type3.get(sid), t4 = DATA.type4.get(sid), t5 = DATA.type5.get(sid), t7 = DATA.type7.get(sid), t8 = DATA.type8.get(sid), t9 = DATA.type9.get(sid);
        const sonuc = [];

        if (mg.type1 === 4 && t4) {
          const key = `s_${t4.bufftype}_${sid % 100}`;
          const dur = Math.max(5, Number(t4.duration) || 30);
          ch.buffs = {
            ...(ch.buffs || {}),
            [key]: {
              ad: mg.enname, id: sid, tip: t4.bufftype,
              ac: t4.ac, acpct: t4.acpct, attack: t4.attack, maxhp: t4.maxhp, maxhppct: t4.maxhppct,
              str: t4.str, sta: t4.sta, dex: t4.dex, intel: t4.intel, cha: t4.cha,
              hiz: t4.speed || 100,
              bitis: new Date(Date.now() + dur * 1000).toISOString(),
            },
          };
          sonuc.push({ buff: key, sure: dur, hiz: t4.speed || 100 });
        } else if (mg.type1 === 9 && t9) {
          const key = `stealth_${sid}`;
          const dur = Math.max(5, Number(t9.duration) || 30);
          sonuc.push({ buff: key, sure: dur, ozel: 9, durum: t9.statechange || 2 });
        } else if (mg.type1 === 3 && t3 && Number(t3.firstdamage || 0) > 0) {
          // Healing spell (positive firstdamage in MAGIC_TYPE3!)
          const heal = Math.round(Number(t3.firstdamage) + st.ability.intel * 1.5);
          ch.hp = Math.min(st.max_hp, (ch.hp || 0) + heal);
          sonuc.push({ heal });
        } else if (mg.type1 === 5 && t5) {
          sonuc.push({ temizle: true });
        } else if (mg.type1 === 8 && t8 && args.p_mx != null) {
          ch.x = Number(args.p_mx); ch.z = Number(args.p_mz);
          sonuc.push({ isinlan: true, x: ch.x, z: ch.z });
        } else {
          // Offensive skill (type 1, 2, or negative type 3)
          const targets = [];
          const primary = args.p_mob != null ? mobInstanceById.get(Number(args.p_mob)) : null;
          if (primary && primary.hp > 0) targets.push(primary);
          const rad = Number(t3?.radius) || Number(mg.range) || 0;
          if (rad > 0 && args.p_mx != null) {
            for (const m of getZoneMobInstances(ch.zone)) {
              if (m.hp > 0 && m !== primary && Math.hypot(m.x - args.p_mx, m.z - args.p_mz) <= rad + 2) {
                targets.push(m);
              }
            }
          }
          for (const m of targets.slice(0, 12)) {
            const mon = DATA.db.monsters[m.sid];
            if (!mon) continue;
            let raw = st.ability.ap;
            if (t1) raw = st.ability.ap * ((t1.hit || 100) / 100) + (t1.adddamage || 0);
            else if (t2) raw = st.ability.ap * ((t2.hitrate || 100) / 100) + (t2.adddamage || 0);
            else if (t3) raw = Math.abs(Number(t3.firstdamage) || 50) + st.ability.intel * 1.8 + st.ability.ap * 0.4;
            const mit = Math.max(0.25, 100 / (100 + Math.max(0, (mon.ac || 20) * 0.35)));
            const r = applyDamageToMob(ch, m, mon, raw * mit * (0.92 + Math.random() * 0.16));
            r.mob = m.id;
            if (t3 && Number(t3.timedamage) < 0 && Number(t3.duration) > 0 && !r.killed) {
              m.dot = { ticks: Math.max(1, Math.floor(t3.duration / 2)), dmg: Math.max(5, Math.abs(t3.timedamage)) };
              r.dot = { adet: m.dot.ticks };
            }
            if (t7 && Number(t7.bytargetchange) === 1) r.kiskirt = true;
            sonuc.push(r);
          }
        }
        const stAfter = computeCharStats(ch);
        saveStore();
        return {
          data: {
            ok: true,
            tip: mg.type1,
            hp: ch.hp,
            max_hp: stAfter.max_hp,
            mp: ch.mp,
            max_mp: stAfter.max_mp,
            bekleme: (mg.recasttime || 10) / 10,
            genel: Math.max(0.4, (mg.casttime || 6) / 10),
            sonuc,
          },
          error: null,
        };
      }

      // ---- Loot ----
      case 'loot_take_num': {
        const ch = findChar(args.p_char);
        const box = lootBoxes.get(Number(args.p_box));
        if (!ch || !box) return { data: { ok: false, reason: 'Chest no longer exists.' }, error: null };
        const pnum = Number(args.p_num);
        if (pnum === -1) {
          const amt = Number(box.gold) || 0;
          if (amt <= 0) {
            if (!box.items.some(Boolean)) { lootBoxes.delete(box.id); emitPgChange('loot_boxes', 'DELETE', null, box); }
            return { data: { ok: false, reason: 'Coins already taken.' }, error: null };
          }
          box.gold = 0;
          ch.gold = (Number(ch.gold) || 0) + amt;
          saveStore();
          if (!box.gold && !box.items.some(Boolean)) { lootBoxes.delete(box.id); emitPgChange('loot_boxes', 'DELETE', null, box); }
          return { data: { ok: true, gold: amt, total_gold: ch.gold }, error: null };
        }
        const idx = box.items.findIndex((x) => x && Number(x.num) === pnum);
        if (idx < 0) return { data: { ok: false, reason: 'Item already taken.' }, error: null };
        const entry = box.items[idx];
        const it = getItem(entry.num);
        const inv = getCharInv(ch.id);
        const slotTarget = findFreeBagSlot(inv, (it?.countable || 0) > 0 ? entry.num : 0);
        if (slotTarget == null) return { data: { ok: false, reason: 'Your inventory is full.' }, error: null };
        box.items.splice(idx, 1);
        if (typeof slotTarget === 'object') slotTarget.count = (slotTarget.count || 1) + (entry.count || 1);
        else inv.push({ slot: slotTarget, item_num: entry.num, count: entry.count || 1, durability: it?.duration || 1000, sure_sn: null, bitis: null, kiralik: false, kilit_hash: null });
        saveStore();
        if (!box.gold && !box.items.length) { lootBoxes.delete(box.id); emitPgChange('loot_boxes', 'DELETE', null, box); }
        return { data: { ok: true, name: it?.name || entry.name || 'Item', alici: ch.id, alici_ad: ch.name }, error: null };
      }
      case 'loot_cop': {
        const box = lootBoxes.get(Number(args.p_box));
        if (!box) return { data: { ok: false }, error: null };
        const rem = box.items.splice(Number(args.p_idx), 1)[0];
        if (!box.gold && !box.items.length) { lootBoxes.delete(box.id); emitPgChange('loot_boxes', 'DELETE', null, box); }
        return { data: { ok: true, name: rem?.name || 'Item' }, error: null };
      }

      case 'gm_durum_ayarla': {
        const ch = findChar(args.p_char);
        if (ch) { ch.gm_aktif = !!args.p_acik; saveStore(); }
        return { data: { ok: true, gm: !!ch?.gm_aktif }, error: null };
      }
      case 'genie_tik': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false }, error: null };
        if (ch.genie_sure == null) ch.genie_sure = 7200;
        if (args.p_calisiyor) ch.genie_sure = Math.max(0, Number(ch.genie_sure) - 30);
        saveStore();
        return { data: { ok: true, kalan: ch.genie_sure }, error: null };
      }
      case 'genie_spirit': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        const inv = getCharInv(ch.id);
        const idx = inv.findIndex((r) => r.slot === Number(args.p_slot));
        if (idx < 0) return { data: { ok: false, reason: 'Spirit of Genie not found.' }, error: null };
        const row = inv[idx];
        row.durability = Math.max(0, (Number(row.durability) || 10) - 1);
        const hak = row.durability;
        if (hak <= 0) inv.splice(idx, 1);
        ch.genie_sure = 7200;
        saveStore();
        return { data: { ok: true, kalan: ch.genie_sure, hak }, error: null };
      }
      case 'genie_hammer': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        const inv = getCharInv(ch.id);
        const idx = inv.findIndex((r) => r.slot === Number(args.p_slot));
        if (idx < 0) return { data: { ok: false, reason: 'Genie Hammer not found.' }, error: null };
        const row = inv[idx];
        let adet = 0;
        for (const r of inv) {
          if (r.slot <= 13) {
            const it = getItem(r.item_num);
            if (it && (it.duration || 0) > 1 && r.durability < it.duration) {
              r.durability = it.duration;
              adet++;
            }
          }
        }
        row.durability = Math.max(0, (Number(row.durability) || 30) - 1);
        const hak = row.durability;
        if (hak <= 0) inv.splice(idx, 1);
        saveStore();
        return { data: { ok: true, adet, hak }, error: null };
      }
      case 'genie_kupon': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        const inv = getCharInv(ch.id);
        const idx = inv.findIndex((r) => r.slot === Number(args.p_slot));
        if (idx < 0) return { data: { ok: false, reason: 'Voucher not found.' }, error: null };
        inv.splice(idx, 1);
        const free = findFreeBagSlot(inv, 0);
        if (free != null) inv.push({ slot: free, item_num: 810378000, count: 1, durability: 10, sure_sn: null, bitis: null, kiralik: false, kilit_hash: null });
        saveStore();
        return { data: { ok: true }, error: null };
      }
      // ---- NPC Shop / Warehouse / Repair / Anvil / Warp ----
      case 'shop_list': {
        const npcId = Number(args.p_npc);
        if (npcId === 900099) {
          const GEAR8 = [
            // Warrior: FP (+8), Chitin (+8), Shell (+8) + Weapons
            204001008, 204002008, 204003008, 204004008, 204005008,
            205001008, 205002008, 205003008, 205004008, 205005008,
            206001008, 206002008, 206003008, 206004008, 206005008,
            156210008, 146210008, 149101228,
            // Rogue: FP (+8), Chitin (+8), Shell (+8) + Weapons
            244001008, 244002008, 244003008, 244004008, 244005008,
            245001008, 245002008, 245003008, 245004008, 245005008,
            246001008, 246002008, 246003008, 246004008, 246005008,
            111210008, 119101208,
            // Mage: Paper (+9), Crimson (+9), Complete (+8) + Staffs (+8)
            261001009, 261002009, 261003009, 261004009, 261005009,
            265001009, 265002009, 265003009, 265004009, 265005009,
            266001008, 266002008, 266003008, 266004008, 266005008,
            180110008, 189101308, 910181008, 180110288, 910182008,
            189301278, 910183008, 910184008, 189201268, 910185008, 181110008,
            // Priest: Paper (+9), FP (+8), Chitin (+8), Shell (+8) + Shields (+8)
            281001009, 281002009, 281003009, 281004009, 281005009,
            284001008, 284002008, 284003008, 284004008, 284005008,
            285001008, 285002008, 285003008, 285004008, 285005008,
            286001008, 286002008, 286003008, 286004008, 286005008,
            910171008, 910172008,
            // Accessories (+1)
            330110301, 330150321, 933001001, 310410241, 310310401,
            310310431, 310310421, 931002001, 931001001, 310410261,
            310610271, 310510291, 320310411, 320110311, 320610341,
            320510351, 320510381, 320510331, 340610371, 340410391, 340410451,
          ].filter((n) => !!getItem(n));
          return { data: GEAR8.map((num, sira) => ({ num, price: 1, sira })), error: null };
        }
        return { data: DATA.shopByNpc.get(npcId) || [], error: null };
      }
      case 'shop_buy': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        const num = Number(args.p_item), cnt = Math.max(1, Number(args.p_count) || 1);
        const it = getItem(num);
        if (!it) return { data: { ok: false, reason: 'Item not found.' }, error: null };
        const price = (Number(args.p_npc) === 900099 ? 1 : (it.buy_price || 100)) * cnt;
        if ((ch.gold || 0) < price) return { data: { ok: false, reason: 'Not enough Noah.' }, error: null };
        const inv = getCharInv(ch.id);
        const slotTarget = findFreeBagSlot(inv, (it.countable || 0) > 0 ? num : 0);
        if (slotTarget == null) return { data: { ok: false, reason: 'Inventory is full.' }, error: null };
        ch.gold -= price;
        if (typeof slotTarget === 'object') slotTarget.count = (slotTarget.count || 1) + cnt;
        else inv.push({ slot: slotTarget, item_num: num, count: it.countable > 0 ? cnt : 1, durability: it.duration || 1000, sure_sn: null, bitis: null, kiralik: false, kilit_hash: null });
        saveStore();
        return { data: { ok: true, name: it.name, count: cnt, tutar: price, vergi: 0, gold: ch.gold }, error: null };
      }
      case 'shop_sell': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        const inv = getCharInv(ch.id);
        const idx = inv.findIndex((r) => r.slot === Number(args.p_slot));
        if (idx < 0) return { data: { ok: false, reason: 'Item not found.' }, error: null };
        const row = inv[idx], it = getItem(row.item_num);
        const sellCnt = Math.min(row.count || 1, Math.max(1, Number(args.p_count) || 1));
        const unit = (it?.sell_price === 1 ? it.buy_price : Math.floor((it?.buy_price || 6) / 6));
        const tutar = Math.max(1, unit) * sellCnt;
        ch.gold = (Number(ch.gold) || 0) + tutar;
        if (sellCnt >= (row.count || 1)) inv.splice(idx, 1);
        else row.count -= sellCnt;
        const rep = (store.repurchase[ch.id] ||= []);
        rep.unshift({ id: Date.now(), item_num: row.item_num, name: it?.name || 'Item', count: sellCnt, fiyat: tutar * 2 });
        if (rep.length > 30) rep.length = 30;
        saveStore();
        return { data: { ok: true, name: it?.name || 'Item', count: sellCnt, tutar, gold: ch.gold }, error: null };
      }
      case 'kaishan_geri_liste':
        return { data: store.repurchase[args.p_char] || [], error: null };
      case 'kaishan_geri_al': {
        const ch = findChar(args.p_char);
        const rep = store.repurchase[ch?.id] || [];
        const i = rep.findIndex((x) => x.id === args.p_id);
        if (i < 0) return { data: { ok: false, mesaj: 'Item no longer available.' }, error: null };
        const gItem = rep[i];
        if ((ch.gold || 0) < gItem.fiyat) return { data: { ok: false, mesaj: 'Not enough Noah.' }, error: null };
        const inv = getCharInv(ch.id);
        const slot = findFreeBagSlot(inv, 0);
        if (slot == null || typeof slot === 'object') return { data: { ok: false, mesaj: 'Inventory is full.' }, error: null };
        ch.gold -= gItem.fiyat;
        rep.splice(i, 1);
        const it = getItem(gItem.item_num);
        inv.push({ slot, item_num: gItem.item_num, count: gItem.count || 1, durability: it?.duration || 1000, sure_sn: null, bitis: null, kiralik: false, kilit_hash: null });
        saveStore();
        return { data: { ok: true, gold: ch.gold, mesaj: `Repurchased ${gItem.name}.` }, error: null };
      }
      case 'npc_repair': {
        const ch = findChar(args.p_char);
        const inv = ch ? getCharInv(ch.id) : [];
        let adet = 0, tutar = 0;
        for (const r of inv) {
          if (r.slot > 13) continue;
          const it = getItem(r.item_num);
          const max = it?.duration || 0;
          if (!it || it.countable > 0 || max <= 1 || r.durability >= max) continue;
          adet++;
          tutar += Math.ceil(((max - r.durability) * Math.max(it.buy_price || 0, 1)) / Math.max(max, 1) / 10);
          if (args.p_onay) r.durability = max;
        }
        if (args.p_onay && ch) {
          if ((ch.gold || 0) < tutar) return { data: { ok: false, reason: 'Not enough Noah.' }, error: null };
          ch.gold -= tutar;
          saveStore();
        }
        return { data: { ok: true, adet, tutar, gold: ch?.gold || 0 }, error: null };
      }
      case 'npc_repair_slot': {
        const ch = findChar(args.p_char);
        const inv = ch ? getCharInv(ch.id) : [];
        const r = inv.find((x) => x.slot === Number(args.p_slot));
        const it = r && getItem(r.item_num);
        if (!ch || !r || !it) return { data: { ok: false, reason: 'Item not found.' }, error: null };
        const max = it.duration || 1000;
        const tutar = r.durability < max ? Math.ceil(((max - r.durability) * Math.max(it.buy_price || 0, 1)) / Math.max(max, 1) / 10) : 0;
        if (ch.gold < tutar) return { data: { ok: false, reason: 'Not enough Noah.' }, error: null };
        ch.gold -= tutar;
        r.durability = max;
        saveStore();
        return { data: { ok: true, name: it.name, tutar, durability: max, gold: ch.gold }, error: null };
      }
      case 'npc_heal': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false }, error: null };
        const st = computeCharStats(ch);
        ch.hp = st.max_hp; ch.mp = st.max_mp;
        saveStore();
        return { data: { ok: true, hp: ch.hp, mp: ch.mp, max_hp: st.max_hp, max_mp: st.max_mp }, error: null };
      }
      case 'depo_list': {
        const ch = findChar(args.p_char);
        const wh = (store.warehouse[ch?.owner] ||= { gold: 0, items: [] });
        return { data: { gold: wh.gold, items: wh.items }, error: null };
      }
      case 'depo_noah': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false }, error: null };
        const wh = (store.warehouse[ch.owner] ||= { gold: 0, items: [] });
        const m = Number(args.p_miktar) || 0;
        if (m > 0 && ch.gold >= m) { ch.gold -= m; wh.gold += m; }
        else if (m < 0 && wh.gold >= -m) { wh.gold += m; ch.gold -= m; }
        else return { data: { ok: false, reason: 'Insufficient Noah.' }, error: null };
        saveStore();
        return { data: { ok: true, gold: ch.gold, depo_gold: wh.gold }, error: null };
      }
      case 'depo_koy':
      case 'depo_koy2': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false }, error: null };
        const inv = getCharInv(ch.id);
        const wh = (store.warehouse[ch.owner] ||= { gold: 0, items: [] });
        const idx = inv.findIndex((r) => r.slot === Number(args.p_slot));
        if (idx < 0) return { data: { ok: false, reason: 'Item not found.' }, error: null };
        const row = inv[idx], it = getItem(row.item_num);
        const n = Math.min(row.count || 1, Math.max(1, Number(args.p_count) || (row.count || 1)));
        const used = new Set(wh.items.map((x) => x.slot));
        let ds = args.p_dslot != null && !used.has(Number(args.p_dslot)) ? Number(args.p_dslot) : null;
        if (ds == null) for (let s = 0; s < 192; s++) if (!used.has(s)) { ds = s; break; }
        if (ds == null) return { data: { ok: false, reason: 'Warehouse is full.' }, error: null };
        wh.items.push({ slot: ds, num: row.item_num, count: n, durability: row.durability, kilit: row.kilit_hash });
        if (n >= (row.count || 1)) inv.splice(idx, 1); else row.count -= n;
        saveStore();
        return { data: { ok: true, name: it?.name || 'Item', count: n }, error: null };
      }
      case 'depo_al':
      case 'depo_al2': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false }, error: null };
        const inv = getCharInv(ch.id);
        const wh = (store.warehouse[ch.owner] ||= { gold: 0, items: [] });
        const idx = wh.items.findIndex((r) => r.slot === Number(args.p_dslot));
        if (idx < 0) return { data: { ok: false, reason: 'Item not found in warehouse.' }, error: null };
        const w = wh.items[idx], it = getItem(w.num);
        const n = Math.min(w.count || 1, Math.max(1, Number(args.p_count) || (w.count || 1)));
        const slot = args.p_hedef != null ? Number(args.p_hedef) : findFreeBagSlot(inv, 0);
        if (slot == null || typeof slot === 'object') return { data: { ok: false, reason: 'Inventory is full.' }, error: null };
        inv.push({ slot, item_num: w.num, count: n, durability: w.durability || 1000, sure_sn: null, bitis: null, kiralik: false, kilit_hash: w.kilit || null });
        if (n >= (w.count || 1)) wh.items.splice(idx, 1); else w.count -= n;
        saveStore();
        return { data: { ok: true, name: it?.name || 'Item', count: n }, error: null };
      }
      case 'depo_tasi': {
        const ch = findChar(args.p_char);
        const wh = (store.warehouse[ch?.owner] ||= { gold: 0, items: [] });
        const a = wh.items.find((x) => x.slot === Number(args.p_from));
        const b = wh.items.find((x) => x.slot === Number(args.p_to));
        if (a) a.slot = Number(args.p_to);
        if (b) b.slot = Number(args.p_from);
        saveStore();
        return { data: { ok: true }, error: null };
      }
      case 'ors_yukselt': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        const inv = getCharInv(ch.id);
        const rIdx = inv.findIndex((r) => r.slot === Number(args.p_slot));
        if (rIdx < 0) return { data: { ok: false, reason: 'Item not found.' }, error: null };
        const row = inv[rIdx];
        const curNum = Number(row.item_num);
        const nextNum = curNum + 1;
        const nextIt = getItem(nextNum);
        if (!nextIt) return { data: { ok: false, reason: 'This item cannot be upgraded further.' }, error: null };
        const curPlus = curNum % 10;
        const trina = (args.p_mats || []).some((sl) => inv.find((r) => r.slot === sl)?.item_num === 700002000);
        const sans = Math.min(100, Math.max(15, 100 - curPlus * 10 + (trina ? 20 : 0)));
        if (args.p_onizle) {
          return { data: { ok: true, num: nextIt.num, name: nextIt.name, sans, ucret: 5000 }, error: null };
        }
        // Consume scrolls used in p_mats
        for (const ms of args.p_mats || []) {
          const mi = inv.findIndex((r) => r.slot === ms);
          if (mi >= 0) {
            inv[mi].count = (inv[mi].count || 1) - 1;
            if (inv[mi].count <= 0) inv.splice(mi, 1);
          }
        }
        const ok = Math.random() * 100 <= sans;
        const oldName = getItem(curNum)?.name || 'Item';
        if (ok) {
          row.item_num = nextIt.num;
          row.durability = nextIt.duration || row.durability;
        } else {
          const ri = inv.indexOf(row);
          if (ri >= 0) inv.splice(ri, 1);
        }
        saveStore();
        return { data: { ok: true, basari: ok, num: nextIt.num, name: nextIt.name, eski: oldName, gold: ch.gold }, error: null };
      }

      // ---- Warping & GM ----
      case 'town': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false }, error: null };
        const z = DATA.zoneMap.get(resolveZoneId(ch.zone)) || DATA.zoneMap.get('moradon');
        const x = Number(ch.nation) === 2 ? (z.elmo_x ?? z.start_x) : (z.karus_x ?? z.start_x);
        const pz = Number(ch.nation) === 2 ? (z.elmo_z ?? z.start_z) : (z.karus_z ?? z.start_z);
        ch.x = x; ch.z = pz;
        saveStore();
        return { data: { ok: true, x, z: pz, bolge_degisti: false }, error: null };
      }
      case 'warp_git':
      case 'kapi_git':
      case 'eslant_kapi': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false }, error: null };
        let zone = 'moradon', x = 306, z = 352, ad = 'Moradon', ucret = 0;
        if (fn === 'kapi_git') {
          const w = DATA.db.kapi_warp.find((k) => Number(k.id) === Number(args.p_warp));
          if (w) { zone = w.hedef_zone; x = w.x; z = w.z; ad = w.ad; ucret = w.ucret || 0; }
        } else if (fn === 'eslant_kapi') {
          zone = Number(ch.nation) === 2 ? 'elmo2004' : 'karus2004';
          const zr = DATA.zoneMap.get(zone);
          x = zr.start_x; z = zr.start_z; ad = zr.name;
        } else {
          const mapH = {
            moradon: ['moradon', 306, 352, 'Moradon', 3000],
            folk: ['moradon', 100, 120, 'Folk Village', 3000],
            elmo: ['elmo2004', 1595, 412, 'El Morad Castle', 10000],
            luferson: ['karus2004', 441, 1625, 'Luferson Castle', 10000],
            ardream: ['freezone', 512, 512, 'Ardream', 10000],
            ronark: ['freezone_b', 1024, 1024, 'Colony Zone', 10000],
            eslant: ['eslantzone', 527, 543, 'Eslant', 10000],
            delos: ['war_a', 505, 837, 'Delos', 10000],
          }[args.p_hedef];
          if (mapH) [zone, x, z, ad, ucret] = mapH;
        }
        ch.gold = Math.max(0, (ch.gold || 0) - ucret);
        ch.zone = zone; ch.x = x; ch.z = z;
        saveStore();
        return { data: { ok: true, zone, x, z, ad, ucret, gold: ch.gold }, error: null };
      }
      case 'gm_teleport': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false }, error: null };
        const zId = resolveZoneId(args.p_zone);
        const zRow = DATA.zoneMap.get(zId) || DATA.zoneMap.get('moradon');
        ch.zone = zRow.id;
        ch.x = Number(ch.nation) === 2 ? (zRow.elmo_x ?? zRow.start_x) : (zRow.karus_x ?? zRow.start_x);
        ch.z = Number(ch.nation) === 2 ? (zRow.elmo_z ?? zRow.start_z) : (zRow.karus_z ?? zRow.start_z);
        saveStore();
        return { data: { ok: true, zone: ch.zone, x: ch.x, z: ch.z, name: zRow.name }, error: null };
      }
      case 'gm_cash_ver': {
        const ch = store.characters.find((c) => c.name.toLowerCase() === String(args.p_ad || '').toLowerCase()) || findChar(args.p_char);
        if (!ch) return { data: null, error: { message: 'Character not found.' } };
        ch.cash = (ch.cash || 0) + (Number(args.p_miktar) || 0);
        saveStore();
        return { data: { ok: true, cash: ch.cash }, error: null };
      }
      case 'gm_noah_ver':
      case 'gm_para_ver': {
        const ch = findChar(args.p_char);
        if (ch) { ch.gold = (ch.gold || 0) + (Number(args.p_miktar || args.p_n) || 100000); saveStore(); }
        return { data: { ok: true, gold: ch?.gold || 0 }, error: null };
      }
      case 'gm_seviye_ver':
      case 'gm_level': {
        const ch = findChar(args.p_char);
        if (ch) { ch.level = Math.max(1, Math.min(83, Number(args.p_seviye || args.p_level) || 83)); ch.exp = 0; computeCharStats(ch); ch.hp = ch.max_hp; ch.mp = ch.max_mp; saveStore(); }
        return { data: { ok: true }, error: null };
      }
      case 'gm_dayaniklilik':
        return execRpc('npc_repair', { p_char: args.p_char, p_onay: true });
      case 'gm_mobkill': {
        const ch = findChar(args.p_char);
        if (ch) {
          for (const m of getZoneMobInstances(ch.zone)) {
            if (m.hp > 0) killMob(ch, m, DATA.db.monsters[m.sid] || { max_hp: 100, exp: 10, money: 10, name: 'Mob' });
          }
          saveStore();
        }
        return { data: { ok: true }, error: null };
      }
      case 'esya_ara': {
        const q = String(args.p_q || '').toLowerCase().trim();
        if (!q) return { data: [], error: null };
        const out = [];
        for (const k of Object.keys(DATA.itemsRaw)) {
          const it = DATA.itemsRaw[k];
          if (String(it.name || '').toLowerCase().includes(q) || String(it.num).includes(q)) {
            out.push(hydrateItem(it));
            if (out.length >= 60) break;
          }
        }
        return { data: out, error: null };
      }
      // ---- 100 Bot World: Equipment, Info, Merchant Buy, PvP, Party & PM ----
      case 'oyuncu_ekipman': {
        const be = ensureBotEngine();
        const tid = Number(args.p_hedef);
        const bot = be?.botById.get(tid);
        if (bot) {
          const esyalar = bot.equipList.map((e) => ({
            slot: e.slot,
            item_num: e.item_num,
            count: 1,
            durability: 9000,
            items: getItem(e.item_num),
          }));
          return {
            data: {
              ok: true,
              name: bot.name,
              nation: bot.nation,
              race: bot.race,
              face: bot.face,
              hair: bot.hair,
              sr: null,
              class: bot.cls,
              level: bot.level,
              esyalar,
            },
            error: null,
          };
        }
        const ch = findChar(tid);
        if (!ch) return { data: { ok: false }, error: null };
        const inv = getCharInv(ch.id).filter((r) => r.slot >= 0 && r.slot <= 13).map((r) => ({ ...r, items: getItem(r.item_num) }));
        return { data: { ok: true, name: ch.name, nation: ch.nation, race: ch.race, face: ch.face, hair: ch.hair, sr: ch.sac_renk ?? null, class: ch.class, level: ch.level, esyalar: inv }, error: null };
      }
      case 'oyuncu_bilgi': {
        const be = ensureBotEngine();
        const tid = Number(args.p_hedef);
        const bot = be?.botById.get(tid);
        const target = bot || findChar(tid);
        if (!target) return { data: { ok: false, reason: 'Player not found.' }, error: null };
        const sorted = be ? [...be.bots].sort((a, b) => b.np - a.np) : [];
        const rank = bot ? (sorted.findIndex((x) => x.id === bot.id) + 1) : 1;
        return {
          data: {
            ok: true,
            name: target.name,
            level: target.level,
            nation: target.nation,
            class: bot ? bot.cls : target.class,
            np: bot ? bot.np : (target.ulus_puani || 0),
            klan: bot ? bot.clan : null,
            klan_derece: bot ? bot.clanGrade : 0,
            klan_lider: bot ? (be.bots.find((x) => x.clanId === bot.clanId && x.clanLeader)?.name || '-') : '-',
            klan_sira: bot ? (bot.clanId % 10) : 0,
            sira: { '1': rank || 1 },
            iliski: bot ? `${bot.role.toUpperCase()} (${bot.zone})` : '-',
          },
          error: null,
        };
      }
      case 'pazar_al': {
        const be = ensureBotEngine();
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        const satici = Number(args.p_satici);
        const idx = Number(args.p_idx);
        const cnt = Math.max(1, Number(args.p_count) || 1);
        const list = be?.merchantItems || [];
        const itemRow = list.find((m) => Number(m.char_id) === satici && Number(m.idx) === idx);
        if (!itemRow) return { data: { ok: false, reason: 'Item is no longer available.' }, error: null };
        const buyCount = Math.min(cnt, Number(itemRow.count) || 1);
        const cost = Number(itemRow.price) * buyCount;
        if ((ch.gold || 0) < cost) return { data: { ok: false, reason: 'Insufficient Noah.' }, error: null };
        const inv = getCharInv(ch.id);
        const it = getItem(itemRow.item_num);
        const slot = findFreeBagSlot(inv, it?.countable ? itemRow.item_num : 0);
        if (slot == null) return { data: { ok: false, reason: 'Inventory is full.' }, error: null };
        ch.gold -= cost;
        if (typeof slot === 'object') slot.count = (slot.count || 1) + buyCount;
        else inv.push({ slot, item_num: itemRow.item_num, count: it?.countable ? buyCount : 1, durability: itemRow.durability ?? 9000, sure_sn: null, bitis: null, kiralik: false, kilit_hash: null });
        const oldRow = { ...itemRow };
        itemRow.count -= buyCount;
        if (itemRow.count <= 0) {
          const iPos = list.indexOf(itemRow);
          if (iPos >= 0) list.splice(iPos, 1);
          emitPgChange('merchant_items', 'DELETE', null, oldRow);
        } else {
          emitPgChange('merchant_items', 'UPDATE', { ...itemRow }, oldRow);
        }
        saveStore();
        be?.onPlayerBuyFromBot(satici, it?.name || '');
        return { data: { ok: true, gold: ch.gold, kc: false, ad: it?.name || 'Item', adet: buyCount }, error: null };
      }
      case 'pvp_attack':
      case 'pvp_skill': {
        const be = ensureBotEngine();
        const ch = findChar(args.p_char);
        if (!ch || !be) return { data: { ok: false, reason: 'Target not available.' }, error: null };
        const st = computeCharStats(ch);
        let dmg = Math.max(40, st.ability.ap * 1.15);
        if (fn === 'pvp_skill') {
          const t1 = DATA.type1.get(Number(args.p_skill));
          const t3 = DATA.type3.get(Number(args.p_skill));
          if (t1?.damage) dmg *= Number(t1.damage) / 100;
          if (t3?.first_damage) dmg = Math.abs(Number(t3.first_damage)) + ch.level * 5;
        }
        const res = be.handlePlayerPvpHit(ch, args.p_hedef, dmg);
        if (fn === 'pvp_skill' && res.ok) {
          const bot = be.botById.get(Number(args.p_hedef));
          if (bot) {
            emitZone(bot.zone, 'pvp', {
              from: String(ch.id),
              hedef: String(bot.id),
              damage: res.damage,
              miss: res.miss,
              hp: res.hp,
              max_hp: res.max_hp,
              dead: res.dead,
              ad: ch.name,
              an: ch.nation,
              npk: res.np?.kayip || 0,
            });
          }
        }
        return { data: res, error: null };
      }
      case 'pvp_alan': {
        const be = ensureBotEngine();
        const ch = findChar(args.p_char);
        if (!ch || !be) return { data: { ok: true, sonuc: [] }, error: null };
        const t3 = DATA.type3.get(Number(args.p_skill));
        const dmg = Math.max(120, Math.abs(Number(t3?.first_damage || 350)) + ch.level * 5);
        const sonuc = [];
        for (const h of args.p_hedefler || []) {
          const res = be.handlePlayerPvpHit(ch, h.id, dmg);
          if (res.ok) sonuc.push(res);
        }
        return { data: { ok: true, sonuc }, error: null };
      }
      case 'parti_davet_et': {
        const be = ensureBotEngine();
        const ch = findChar(args.p_char);
        if (!ch || !be) return { data: { ok: false, reason: 'Character not found.' }, error: null };
        const res = be.inviteBot(ch, args.p_hedef);
        if (!res.ok) return { data: res, error: null };
        setTimeout(() => {
          emitPgChange('parti_uye', 'INSERT', { parti_id: res.partyId, char_id: res.bot.id });
          emitChannel(`parti-${res.partyId}`, 'yenile', {});
        }, 400);
        return { data: { ok: true, ad: res.bot.name }, error: null };
      }
      case 'parti_bilgi': {
        const be = ensureBotEngine();
        const ch = findChar(args.p_char);
        const ps = ch && be ? be.getPartyState(ch) : null;
        return { data: ps || { parti: null, uyeler: [] }, error: null };
      }
      case 'parti_ayril': {
        const be = ensureBotEngine();
        const pid = be?.playerPartyId;
        be?.leavePlayerParty(null);
        if (pid) emitChannel(`parti-${pid}`, 'yenile', {});
        return { data: { ok: true }, error: null };
      }
      case 'parti_at': {
        const be = ensureBotEngine();
        const pid = be?.playerPartyId;
        be?.leavePlayerParty(args.p_hedef);
        if (pid) emitChannel(`parti-${pid}`, 'yenile', {});
        return { data: { ok: true }, error: null };
      }
      case 'pm_gonder': {
        const be = ensureBotEngine();
        const ch = findChar(args.p_char);
        const meId = Number(args.p_char);
        const toId = Number(args.p_hedef);
        const txt = String(args.p_metin || '').trim();
        if (!txt) return { data: { ok: false, reason: 'Empty message.' }, error: null };
        const row = { id: nextPmId++, from_char: meId, to_char: toId, metin: txt, created_at: new Date().toISOString() };
        store.pms.push(row);
        if (store.pms.length > 200) store.pms.splice(0, store.pms.length - 200);
        saveStore();
        const bot = be?.botById.get(toId);
        if (bot) {
          const reply = be.generatePmReply(toId, txt);
          if (reply) {
            setTimeout(() => {
              const rRow = { id: nextPmId++, from_char: toId, to_char: meId, metin: reply, created_at: new Date().toISOString() };
              store.pms.push(rRow);
              saveStore();
              emitPgChange('pm_mesaj', 'INSERT', rRow);
            }, 900 + Math.random() * 900);
          }
        }
        return { data: { ok: true, metin: txt, at: row.created_at }, error: null };
      }
      case 'pus_liste': {
        const KATS = [
          { id: 1, ad: 'Power UP Scrolls' },
          { id: 2, ad: 'Specials' },
          { id: 3, ad: 'Extras' },
          { id: 4, ad: 'Premium' },
          { id: 5, ad: 'Cospre & Wing' },
          { id: 6, ad: 'Upgrade' },
        ];
        const HAM = [
          // Specials & Starter (2)
          [1, 900900000, 'Starter Package', 2, 0, 1, 'Contains 21 starter gifts! Right-click to preview & exchange.'],
          [2, 900901000, 'Voucher of Genie (15 Days)', 2, 0, 1, 'Activates 15-day Genie hunting assistant.'],
          [3, 900902000, 'Job Change (Master)', 2, 100, 1, 'Change your job class.'],
          [4, 900903000, 'Nimbus Tattoo Voucher', 2, 0, 1, 'Tattoo (+30 AC, +20 Attack).'],
          [5, 900904000, 'Stellar Tattoo Voucher', 2, 0, 1, 'Tattoo (+30 AC, +20 Attack).'],
          [6, 900905000, 'Lunar Tattoo Voucher', 2, 0, 1, 'Tattoo (+30 AC, +20 Attack).'],
          [7, 900906000, 'Solar Tattoo Voucher', 2, 0, 1, 'Tattoo (+35 AC, +25 Attack).'],
          [8, 800111000, 'Character Seal Scroll', 2, 500, 1, 'Seal character into ring.'],
          [9, 900907000, 'Voucher of Extra Inventory', 2, 0, 1, 'Adds 12 extra inventory slots.'],
          [10, 900908000, 'Voucher of Offline Merchant', 2, 0, 1, 'Offline merchant voucher.'],
          [11, 900909000, "Voucher of Merchant's Eye", 2, 0, 1, 'Search merchant stalls anywhere.'],
          [12, 800442000, '[VIP] Vault key', 2, 0, 1, 'Remote VIP warehouse access.'],
          [13, 900910000, 'Voucher of Infinite Cure (15D)', 2, 0, 1, 'Infinite cure voucher.'],
          [14, 900911000, 'Hyper Noah', 2, 0, 1, '+100% Noah drop from monsters.'],
          // Premium (4)
          [15, 399295859, 'Switching Premium', 4, 2150, 1, 'EXP + DC + WAR Premium in one.'],
          [16, 800880000, 'Platinum Premium', 4, 0, 1, '400% EXP + Trina Gift.'],
          [17, 800080000, 'Gold Premium', 4, 0, 1, '30% EXP booster & drop bonus.'],
          [18, 399281685, 'DC Premium', 4, 1450, 1, 'Increases item drop rate & Noah.'],
          [19, 399282686, 'EXP Premium', 4, 1450, 1, 'Increases EXP gain dramatically.'],
          [20, 399292764, 'WAR Premium', 4, 1450, 1, 'Increases National Points & skill reset.'],
          [21, 900771000, 'Bronze Premium', 4, 450, 1, '20% EXP booster.'],
          // Power UP Scrolls (1)
          [22, 900920000, 'Emblem of Honor', 1, 0, 1, '+150 HP, +25 AC.'],
          [23, 900923000, 'Make Over Coupon', 1, 0, 1, 'Change character appearance.'],
          [24, 900924000, 'Premium Potion HP (1000)', 1, 0, 1, 'Restores HP (1000 uses).'],
          [25, 900071000, 'Premium Potion HP (5000)', 1, 0, 1, 'Restores HP (5000 uses).'],
          [26, 900925000, 'Premium Potion MP (1000)', 1, 0, 1, 'Restores MP (1000 uses).'],
          [27, 900072000, 'Premium Potion MP (5000)', 1, 0, 1, 'Restores MP (5000 uses).'],
          [28, 900926000, 'Remote Merchant', 1, 0, 1, 'Open merchant anywhere.'],
          [29, 900927000, 'Superior Cape Exchange', 1, 0, 1, 'Clan cape exchange.'],
          [30, 800036000, 'Resurrection Scroll(60)', 1, 1, 1, 'Resurrects with 60% EXP recovery.'],
          [31, 800021000, 'Scroll of teleport friend', 1, 0, 1, 'Teleport to party friend.'],
          [32, 900928000, "Merchant's Concentration", 1, 0, 1, 'Merchant utility scroll.'],
          [33, 810227000, 'Genie Hammer', 1, 0, 1, 'Repairs equipped armor & weapons.'],
          [34, 810594000, 'Gender Change', 1, 0, 1, 'Change character gender.'],
          [35, 900929000, 'NP Increase Item', 1, 0, 1, '+5 National Points bonus.'],
          [36, 900930000, 'Mount Scroll - %50 EXP', 1, 0, 1, '+50% EXP bonus for 30 min.'],
          [37, 900931000, 'Prayer of Kratos Power', 1, 0, 1, '+25% Attack Power for 30 min.'],
          [38, 900932000, 'Weapon Enchant Scroll', 1, 0, 1, '+30 Attack Power for 30 min.'],
          [39, 900933000, 'Armor Enchant Scroll', 1, 0, 1, '+100 Defense for 30 min.'],
          [40, 800078000, '2000 Health+ Scroll', 1, 0, 1, 'Increases Max HP by 2000.'],
          [41, 800076000, 'Scroll of Armor 350', 1, 0, 1, 'Increases Defense by 350.'],
          [42, 800010000, 'Scroll of Armor 300', 1, 0, 1, 'Increases Defense by 300.'],
          [43, 800014000, 'Attack Damage+ Scroll', 1, 0, 1, 'Increases Attack Power by 20%.'],
          [44, 800015000, 'Speed+ Potion', 1, 0, 1, 'Increases movement speed (Swift).'],
          // Cospre & Wing (5)
          [45, 800186000, 'Minerva Helmet Certificate', 5, 1, 1, '+100 HP, +20 AC.'],
          [46, 800185000, 'Minerva Armor Certificate', 5, 1, 1, '+200 HP, +35 AC.'],
          [47, 900921000, 'Royal Emblem', 5, 1, 1, '+200 HP, +30 AC.'],
          [48, 900922000, 'Gold Star Voucher (30 Days)', 5, 1, 1, '+50 HP, +15 Attack.'],
          [49, 800180000, 'Valkyrie Armor Certificate', 5, 1, 1, '+200 HP, +35 AC.'],
          [50, 800181000, 'Valkyrie Helmet Certificate', 5, 1, 1, '+100 HP, +20 AC.'],
          [51, 800182000, 'Gryphon Armor Certificate', 5, 1, 1, '+200 HP, +35 AC.'],
          [52, 800183000, 'Bahamut Armor Certificate', 5, 1, 1, '+200 HP, +35 AC.'],
          [53, 800184000, 'Dual Pathos Glove', 5, 1, 1, '+25 Attack, +30 AC.'],
          [54, 810164000, 'Dragons Wing', 5, 1, 1, '+300 HP, +50 AC.'],
          [55, 810165000, 'Hero Wing [30Days]', 5, 1, 1, '+300 HP, +50 AC.'],
          [56, 810166000, 'Alencia Wing [30Days]', 5, 1, 1, '+300 HP, +50 AC.'],
          [57, 900386000, 'Oreads Voucher (30D)', 5, 1, 1, 'Auto-loot fairy (22m).'],
          [58, 900387000, 'Dryad Voucher (30D)', 5, 1, 1, 'Auto-loot fairy (+Noah & Drop).'],
          [59, 800450000, 'Automatic Pet Looting', 5, 1, 1, 'Auto-loot voucher.'],
          // Extras (3) & Upgrade (6)
          [60, 900912000, 'Certificate 100 Knight Cash', 3, 0, 1, 'Right-click to add 100 KC.'],
          [61, 900913000, 'Certificate 350 Knight Cash', 3, 0, 1, 'Right-click to add 350 KC.'],
          [62, 900914000, 'Certificate 700 Knight Cash', 3, 0, 1, 'Right-click to add 700 KC.'],
          [63, 900915000, 'Certificate 1200 Knight Cash', 3, 0, 1, 'Right-click to add 1200 KC.'],
          [64, 900916000, 'Certificate 2100 Knight Cash', 3, 0, 1, 'Right-click to add 2100 KC.'],
          [65, 900917000, 'Certificate 10000 Knight Cash', 3, 0, 1, 'Right-click to add 10000 KC.'],
          [66, 800440000, 'Voucher for Magic Bag', 3, 0, 1, 'Adds 12 extra inventory slots.'],
          [67, 810378000, 'Spirit of Genie (10ea)', 3, 0, 1, 'Auto hunting assistant (10 uses).'],
          [68, 810116000, 'MP Maestro Voucher', 3, 0, 1, 'Unlimited MP potion usage.'],
          [69, 810117000, 'HP Maestro Voucher', 3, 0, 1, 'Unlimited HP potion usage.'],
          [70, 900918000, "Accessory Trina's Piece", 6, 0, 1, 'Accessory upgrade booster.'],
          [71, 900919000, 'Shadow Piece', 6, 40, 1, 'Special upgrade piece.'],
          [72, 700002000, "Trina's Piece", 6, 0, 1, 'High Class upgrade booster.'],
          [73, 379258000, 'Tears of Karivdis', 6, 0, 1, 'Reverse upgrade booster.'],
          [74, 379021000, 'Blessed Upgrade Scroll', 6, 0, 1, 'High class item upgrade scroll.'],
          [75, 379016000, 'Blessed Elemental Scroll', 6, 0, 1, 'Elemental upgrade scroll.'],
        ];
        const esyalar = HAM.filter(([, num]) => !!getItem(num)).map(([id, num, ad, k, fiyat, adet, aciklama]) => ({
          id, k, num, ad: getItem(num)?.name || ad || String(num), fiyat: 0, adet, aciklama,
        }));
        return { data: { kategoriler: KATS, esyalar }, error: null };
      }
      case 'pus_al': {
        const ch = findChar(args.p_char);
        if (!ch) return { data: { ok: false, mesaj: 'Character not found.' }, error: null };
        const resL = await execRpc('pus_liste', {});
        const x = (resL.data?.esyalar || []).find((y) => Number(y.id) === Number(args.p_id));
        if (!x) return { data: { ok: false, mesaj: 'Item not found in store.' }, error: null };
        const adet = Math.max(1, Math.min(99, Number(args.p_adet) || 1));
        const toplam = x.fiyat * adet;
        if ((Number(ch.cash) || 0) < toplam) return { data: { ok: false, mesaj: 'Not enough Knight Cash.' }, error: null };
        const inv = getCharInv(ch.id);
        const it = getItem(x.num);
        const slotTarget = findFreeBagSlot(inv, (it?.countable || 0) > 0 ? x.num : 0);
        if (slotTarget == null) return { data: { ok: false, mesaj: 'Inventory is full.' }, error: null };
        ch.cash = (Number(ch.cash) || 0) - toplam;
        const verAdet = (x.adet || 1) * adet;
        if (typeof slotTarget === 'object') slotTarget.count = (slotTarget.count || 1) + verAdet;
        else inv.push({ slot: slotTarget, item_num: x.num, count: it?.countable > 0 ? verAdet : 1, durability: it?.duration || 1000, sure_sn: null, bitis: null, kiralik: false, kilit_hash: null });
        saveStore();
        return { data: { ok: true, ad: x.ad, adet: verAdet, harcanan: toplam, cash: ch.cash }, error: null };
      }
      case 'npc_gorev_liste':
      case 'chaotic_liste':
      case 'chaotic_droplar':
      case 'uretim_liste':
      case 'kira_liste':
      case 'destek_cevaplar':
      case 'hedef_etkiler':
      case 'esya_varyant':
      case 'oyuncu_envanter':
      case 'web_gm_haritalar':
      case 'web_gm_kullanicilar':
      case 'gm_destek_liste':
      case 'gm_kc_kod_liste':
        return { data: [], error: null };
      default:
        return { data: { ok: true }, error: null };
    }
  }

  function createSoloClient() {
    const auth = {
      async getSession() {
        const store = loadStore();
        const user = getActiveUser(store);
        return { data: { session: makeSession(user) }, error: null };
      },
      async getUser() {
        const store = loadStore();
        const user = getActiveUser(store);
        return { data: { user: user ? makeSession(user).user : null }, error: null };
      },
      async signInWithPassword({ email, password }) {
        const store = loadStore();
        const em = String(email || '').trim().toLowerCase();
        let u = store.users.find((x) => x.email.toLowerCase() === em || x.account.toLowerCase() === em);
        if (!u) {
          const acc = em.split('@')[0] || 'player';
          u = { id: 'solo-user-' + (store.users.length + 1), email: em, account: acc, password: String(password || '') };
          store.users.push(u);
        }
        store.sessionUserId = u.id;
        saveStore();
        const sess = makeSession(u);
        notifyAuth('SIGNED_IN', sess);
        return { data: { user: sess.user, session: sess }, error: null };
      },
      async signUp({ email, password, options }) {
        const store = loadStore();
        const em = String(email || '').trim().toLowerCase();
        const acc = String(options?.data?.account || em.split('@')[0] || 'player').trim();
        let u = store.users.find((x) => x.email.toLowerCase() === em || x.account.toLowerCase() === acc.toLowerCase());
        if (u) return { data: { user: null, session: null }, error: { message: 'Account already registered locally.' } };
        u = { id: 'solo-user-' + (store.users.length + 1), email: em, account: acc, password: String(password || '') };
        store.users.push(u);
        store.sessionUserId = u.id;
        saveStore();
        const sess = makeSession(u);
        notifyAuth('SIGNED_IN', sess);
        return { data: { user: sess.user, session: sess }, error: null };
      },
      async setSession({ access_token }) {
        const store = loadStore();
        const uid = String(access_token || '').replace(/^solo-tok-/, '');
        const u = store.users.find((x) => x.id === uid) || store.users[0];
        if (u) store.sessionUserId = u.id;
        saveStore();
        const sess = makeSession(u);
        notifyAuth('SIGNED_IN', sess);
        return { data: { session: sess, user: sess?.user || null }, error: null };
      },
      async signOut() {
        const store = loadStore();
        store.sessionUserId = null;
        saveStore();
        notifyAuth('SIGNED_OUT', null);
        return { error: null };
      },
      async updateUser({ password }) {
        const store = loadStore();
        const u = getActiveUser(store);
        if (u && password) { u.password = password; saveStore(); }
        return { data: { user: u ? makeSession(u).user : null }, error: null };
      },
      async resetPasswordForEmail() { return { data: {}, error: null }; },
      onAuthStateChange(cb) {
        authListeners.add(cb);
        return { data: { subscription: { unsubscribe: () => authListeners.delete(cb) } } };
      },
    };

    const sb = {
      auth,
      from: (table) => buildTableQuery(table),
      rpc: (fn, args) => execRpc(fn, args),
      channel(name) {
        const be = ensureBotEngine();
        const presence = {};
        const ch = {
          name,
          _pgListeners: [],
          _bcListeners: [],
          _prListeners: [],
          on(type, filter, cb) {
            if (typeof cb !== 'function') return ch;
            if (type === 'postgres_changes' && filter) {
              ch._pgListeners.push({ event: filter.event || '*', table: filter.table, filter: filter.filter || '', cb });
            } else if (type === 'broadcast' && filter) {
              ch._bcListeners.push({ event: filter.event || '*', cb });
            } else if (type === 'presence' && filter) {
              ch._prListeners.push({ event: filter.event || 'sync', cb });
            }
            return ch;
          },
          track(meta) {
            const key = String(meta?.id || 'local');
            presence[key] = [meta];
            for (const l of ch._prListeners) {
              if (l.event === 'sync') queueMicrotask(() => { try { l.cb(); } catch { } });
            }
            return Promise.resolve('ok');
          },
          untrack() { return Promise.resolve('ok'); },
          presenceState() {
            const out = { ...presence };
            if (name === 'oyun:genel' && be) {
              for (const b of be.bots) {
                out[String(b.id)] = [{
                  id: b.id, name: b.name, nation: b.nation, cls: b.cls, level: b.level, zone: b.zone, gm: 0,
                  pel: { k: b.clan, v: 1 },
                }];
              }
            }
            return out;
          },
          send(msg) {
            if (msg?.type === 'broadcast') {
              const ev = msg.event;
              const pl = msg.payload || {};
              // Relay to peers in other channel instances on same topic (if any)
              for (const other of channelListeners) {
                if (other === ch || other.name !== name) continue;
                for (const l of other._bcListeners || []) {
                  if (l.event === '*' || l.event === ev) queueMicrotask(() => { try { l.cb({ event: ev, type: 'broadcast', payload: pl }); } catch { } });
                }
              }
              // Handle zone AI reactions
              const zm = /^bolge:([^:]+):k\d+$/.exec(name);
              if (zm && be) {
                const zId = resolveZoneId(zm[1]);
                if (ev === 'kim' && pl.h) be.onKimRequest(zId, pl.h);
                if (ev === 'chat' && pl.text) be.onPlayerChat(pl.text, zId, Number(pl.x) || 0, Number(pl.z) || 0);
              }
            }
            return Promise.resolve('ok');
          },
          subscribe(cb) {
            channelListeners.add(ch);
            if (typeof cb === 'function') queueMicrotask(() => cb('SUBSCRIBED'));
            const zm = /^bolge:([^:]+):k\d+$/.exec(name);
            if (zm) {
              ensureData().then(() => {
                const b = ensureBotEngine();
                b?.onZoneSubscribed(resolveZoneId(zm[1]));
              }).catch(() => { });
            }
            if (name === 'oyun:genel') {
              for (const l of ch._prListeners) {
                if (l.event === 'sync') queueMicrotask(() => { try { l.cb(); } catch { } });
              }
            }
            return ch;
          },
          unsubscribe() { channelListeners.delete(ch); },
        };
        return ch;
      },
      removeChannel(ch) { channelListeners.delete(ch); return Promise.resolve('ok'); },
      storage: {
        from: () => ({ getPublicUrl: (p) => ({ data: { publicUrl: `./zones/${p}` } }) }),
      },
    };
    return sb;
  }

  g.supabase = {
    createClient: () => createSoloClient(),
  };
  g.KO_SOLO_MODE = true;
})();
