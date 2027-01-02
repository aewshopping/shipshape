// Ties everything together: the battle map's canvas, turn phases and the main loop.

import { TURN_TIME, SIM_STEP, WIND, AMMO, SIDES, BOW, BATTERIES, GUNS, HOLD, GRAPPLE, CREW, HULLS, GUN_WEIGHTS, MORTARS, knotsOf, MAP, SQUADRON_MAX, servesFor } from './config.js';
import { Ship, arcTarget, balance } from './ship.js';
import { levelName, reachOf } from './bluffs.js';
import { Combat, bears } from './combat.js';
import { planEnemyMove, planPrize, planTransfers, planDeployment, placeNeutrals } from './ai.js';
import { designOf, fit, shipOptions } from './shipyard.js';
import { Line, garrisoned, layField, layAstern, inZone, clearOf, afloat, fitLine, watersOf } from './fleet.js';
import { canReceive, heldAgainst, matesOf, mayPullTo, maySendTo, steepTo, throwOf } from './boarding.js';
import { walk } from './afoot.js';
import { legsOf } from './shipboard.js';
import { commandToward, commandFromUV, holdSpeedU, poseAt } from './movement.js';
import { foresee, settleWay } from './tow.js';
import { Parted, drawForeseen, drawTow } from './towArt.js';
import { Anchors } from './anchorArt.js';
import { hullGap, hullsApart, nearestOnHull } from './hitbox.js';
import { Sea } from './sea.js';
import { ShipView, drawLamp } from './shipView.js';
import { drawRaft, drawSlain, shadeRaft } from './raftArt.js';
import { RAMPS, lightNow, relight } from './palette.js';
import { ropeSag } from './shipArt.js';
import { Ashore, NOISES } from './ashore.js';
import { layShadows } from './shadows.js';
import { ART_UNIT, settleScale, snapper } from './pixels.js';
import { ArcDisplay, PlanOverlay, SIDE_COLORS, ENEMY_ARC_COLOR, drawShownRing, drawHullRing, drawLookout, drawMark, drawWayAshore, drawFallRing, HALF_FALL } from './overlay.js';
import { drawClouds, drawCloudShadows, cloudsBlow } from './clouds.js';
import { sailorLook } from './crewArt.js';
import { Land } from './land.js';
import { CHARTED, CODE_MAX, MAPS, asMade, changesTo, checkMake, mapOf, spell, writeChart } from './atlas.js';
import { keepOnly, layLand, windOf } from './chart.js';
import { LANDS } from './muster.js';
import { Effects, PLUME_WAIT } from './effects.js';
import { Fireworks, glassOf, drawFirelight } from './fireArt.js';
import { Overboard } from './overboard.js';
import { CameraRig } from './camera.js';
import { ChartView } from './chartView.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';
import { PlanInput } from './input.js';
import { DeckView } from './deckView.js';
import { showNaming } from './namePage.js';
import { Speaker } from './speaker.js';
import { PORTS, placed } from './ports.js';
import { drawPassenger, drawWaiting, passengerOf, wrecksOf } from './quayside.js';
import { Staged, goalMet, goalMissed, goalState, goalWords, layAt } from './staged.js';
import { WayOut } from './wayout.js';
import { CHEERS, FETCHED, PASSED, SEEN, UNSEEN, BEACH, BEACH_WHEN, addressed, briefing, cueTold, newsTold } from './story.js';
import { TitleScene } from './titleArt.js';
import { BeachScene } from './beach.js';
import { FOE, FOE_SKILLS, Campaign, PLACES, ROCK, START, battleAt } from './campaign.js';
import { YOU } from './captains.js';
import { showDeck } from './deckPage.js';
import { showRaise } from './raisePage.js';
import { lullAll, sendOut } from './errand.js';
import { furlSea, pageWords, showCampaign, voyageWords } from './campaignPage.js';
import { showModes } from './modes.js';
import { challengeName, trialOf } from './challenge.js';
import { showChallenges } from './challengePage.js';
import { nameCrew, nameFor, shortName, promoted } from './names.js';
import { clamp01 } from './util.js';

/** The ways a captain may give up his ship, orders for one turn and only one of them at a time. */
const ENDINGS = ['surrender', 'scuttle', 'burn'];
const endingOf = (ship) => ENDINGS.find((way) => ship.orders[way]) ?? null;

/** Watch speeds a turn can play out at, and where the choice is kept between visits. */
const SPEEDS = [0.5, 1, 2];
/** Ordering a tow line: ships passing no nearer than this, hull to hull, aren't worth a word; and the colour of one that will reach. */
const LINE_NOTED = 60;
// With her irons for any enemy who comes in reach, none is marked for them on the map unless she'll come this near this turn
// (units from hull to hull): about half a ship's length beyond their throw.
const IRONS_NOTED = 40;
const GOOD = '#8ff0a4';
/** The shortest a line showing an order from ship to ship is drawn, in pixels, however near they lie. */
const SHORTEST_LINE = 34;
const BEYOND_MAP = '8, 24, 40'; // the dark that all past the edge of the map fades into
const HEROES = 6; // men named in the battle report
const RUN_ON_TAPS = 1.2; // seconds: taps of the speed button this close together pass over the speeds between, on the way to running on
const SPEED_KEY = 'shipshape.speed';
const ARCS_KEY = 'shipshape.arcs';
const WATER_KEY = 'shipshape.waterBars';
/** Battle settings chosen before the battle, and where they're kept between visits. */
const SETTINGS_KEY = 'shipshape.settings';
/** Where the campaign under way is kept (`Campaign`, campaign.js). */
const CAMPAIGN_KEY = 'shipshape.campaign';
// `computer` names the admiral the computer plays in one-player games; `enemy`, the French side's second player.
// `fleet` is how many ships each side brings; `weather` whether they fight by day or by night; `wind` whether a
// wind blows, from a quarter of its own each battle, slowing ships under sail that head into it; `terrain` what
// lies about the battle, solid to ships and shot: open sea with the chart's shoals (`shoals`, the default), an island
// with them (`island`), a sea of islands with them (`islands`), a desert coast (`desert`), or deep sea, nothing but water
// (`deep`; the maps are `MAPS` in atlas.js); `maps` what the player has made of any of those he's changed (`CHOICES`, atlas.js); `chart` the code of the land the next battle is fought
// by (`code`, rolled afresh after each battle unless the player chose it, `kept`); `ships` each
// side's designs (`designOf`), a place for every ship it could bring, frigates as built until the player chooses, and
// the neutrals' (`ships.neutral`), none until he does.
// The admirals' names: a British one for the English side, French ones for the other.
const DEFAULT_SETTINGS = {
  mode: 'one',
  names: { player: 'Admiral Ashby', enemy: 'Amiral Duchesne', computer: 'Amiral Bouillabaisse' }, weather: 'day', wind: false, terrain: 'shoals', holds: 'enemy',
  maps: {}, chart: { code: null, kept: false },
  get ships() { return frigates(); },
};
/** The French admirals' names before they were French: kept by a visitor who never changed them, they give way to the new ones. */
const OLD_NAMES = { enemy: 'Admiral Thorne', computer: 'Admiral Barnacle Bottoms' };
/** The weather the battle settings offer. */
const WEATHERS = ['day', 'night'];
const NAME_MAX = 24;
/** ...and in the campaign, where "Admiral" goes before it. */
const ADMIRAL_MAX = NAME_MAX - 'Admiral '.length;
/**
 * Deploying: the knob ahead of a ship that turns her, and whose distance from her sets the way she starts with
 * (CSS pixels): `KNOB_IN` beyond her stem lying stopped, `KNOB_RUN` further out at her full speed; and its grip.
 */
const KNOB_IN = 22;
const KNOB_RUN = 72;
const KNOB_GRIP = 26;

/** On the chart, how near a ship's small mark a tap must fall to choose her (CSS pixels). */
const CHART_TAP = 18;

/** What sort of ship she is: her hull's name (a frigate, if she was built with none of her own). */
const classOf = (ship) => ship.stats.hull?.name ?? HULLS.frigate.name;

/** Each side's squadron: `n` frigates as built (with `crew` men, if given), and no neutrals. */
function frigates(crew, n = 1) {
  const one = () => fit(designOf('frigate', Number.isFinite(crew) ? { crew } : {}));
  return { player: Array.from({ length: n }, one), enemy: Array.from({ length: n }, one), neutral: [] };
}

/** A design kept between visits, checked: a hull the shipyard builds and her choices within its bounds, else a frigate as built. */
function savedDesign(d) {
  if (!d || typeof d !== 'object' || !HULLS[d.hull]) return fit(designOf('frigate'));
  const pick = {};
  for (const k of ['extra', 'guns', 'crew']) if (Number.isFinite(d[k])) pick[k] = d[k];
  if (GUN_WEIGHTS[d.gunWeight] && !GUN_WEIGHTS[d.gunWeight].slideOnly) pick.gunWeight = d.gunWeight;
  if (MORTARS[d.mortar]) pick.mortar = d.mortar;
  if (d.wall === 'stone' || d.wall === 'wood') pick.wall = d.wall;
  if (typeof d.furnace === 'boolean') pick.furnace = d.furnace;
  return fit(designOf(d.hull, pick));
}

/** The battle settings last used, or the defaults. */
function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)) ?? {}; } catch { /* nothing saved, or spoilt: use the defaults */ }
  const name = (team) => {
    const was = typeof saved.names?.[team] === 'string' ? saved.names[team].trim().slice(0, NAME_MAX) : '';
    return was && was !== OLD_NAMES[team] ? was : DEFAULT_SETTINGS.names[team];
  };
  // Before each side chose its own number of ships, both brought `fleet` (1 to 3), and kept three places each.
  const fleet = [1, 2, 3].includes(Number(saved.fleet)) ? Number(saved.fleet) : null;
  const weather = WEATHERS.includes(saved.weather) ? saved.weather : DEFAULT_SETTINGS.weather;
  const wind = typeof saved.wind === 'boolean' ? saved.wind : DEFAULT_SETTINGS.wind;
  // Before a sea of islands, the terrain was on (an island) or off; off, before there were shoals, was open sea, which
  // now has them: only deep sea, chosen, has none.
  // A lone island, once a map to itself, is the Islands with their slider at one.
  const was = saved.terrain === true ? 'island' : saved.terrain, maps = checkMaps(saved.maps);
  if (was === 'island' || (saved.maps?.island && !maps.islands)) maps.islands = checkMake('island', saved.maps?.island);
  const terrain = MAPS[was] ? mapOf(was) : DEFAULT_SETTINGS.terrain;
  const chart = isSeed(saved.chart?.code) ? { code: saved.chart.code, kept: saved.chart.kept === true } : { code: rollChart(), kept: false };
  // Designs chosen before, a squadron of 1 to SQUADRON_MAX a side; else frigates, with the hands the old crew
  // setting gave every ship, if there was one.
  const holds = saved.holds === 'player' ? 'player' : DEFAULT_SETTINGS.holds, holding = (team) => !!MAPS[terrain]?.port && team === holds;
  const squadron = (list, none = false) => {
    if (none && Array.isArray(list) && !list.length) return []; // (a port's batteries may hold it alone)
    const kept = Array.isArray(list) ? list.slice(0, fleet ?? SQUADRON_MAX).map(savedDesign) : [];
    return kept.length ? kept : [fit(designOf('frigate'))];
  };
  // The neutrals about the battle: none unless chosen, and no ships of war.
  const neutrals = (list) => (Array.isArray(list) ? list.slice(0, SQUADRON_MAX).map(savedDesign).filter((d) => HULLS[d.hull].civilian) : []);
  const ships = saved.ships && typeof saved.ships === 'object'
    ? { player: squadron(saved.ships.player, holding('player')), enemy: squadron(saved.ships.enemy, holding('enemy')), neutral: neutrals(saved.ships.neutral) }
    : frigates(Number(saved.crew), fleet ?? 1);
  const mode = saved.mode === 'two' ? 'two' : DEFAULT_SETTINGS.mode;
  return { mode, names: { player: name('player'), enemy: name('enemy'), computer: name('computer') }, weather, wind, terrain, maps, holds, chart, ships };
}

/** The campaign left off at the last visit, or null. */
function loadCampaign() {
  try { return Campaign.from(JSON.parse(localStorage.getItem(CAMPAIGN_KEY))); } catch { return null; /* nothing saved, or spoilt */ }
}

/** Put `men` of the campaign (`Campaign.men`) in a ship of the player's, her captain first: each who's fought before keeps his name, his legs and his battles. */
function signOn(ship, men) {
  ship.board.crew.forEach((c, i) => {
    const { name, look, ship: berth, captain = false, mate = false, key = null, skills = {}, battles = 0, wounds = 0, kills = 0, revived = 0, falls = 0 } = men[i] ?? {};
    if (name) c.name = c.captain && !captain && !mate ? promoted(name, 'player') : name;
    if (key) Object.assign(c, { key, skills }); // (one of those with cards of their own: `captains.js`)
    if (mate) c.mate = true; // (the first mate, who tells the story: `story.js`)
    if (captain) c.captain = true;
    c.battles = battles + 1;
    c.wounds = wounds;
    c.look = look;
    c.past = { berth, kills, revived, falls }; // (what he'd done before today, to be added to: `#reckonUp`)
  });
  ship.underCaptain();
}

/** What may lie about a battle (`settings.terrain`): the maps (atlas.js), of which the deep sea has no chart at all till it's changed. */
const TERRAINS = CHARTED;
/** Whether `code` is a chart's seed: a whole number from 1 to `CODE_MAX`. */
const isSeed = (code) => Number.isInteger(code) && code >= 1 && code <= CODE_MAX;
/** The player's changes to the maps, checked: what each he's changed is made of, by its name. */
const checkMaps = (maps) => Object.fromEntries(TERRAINS.map((map) => [map, checkMake(map, maps?.[map])]).filter(([map, make]) => changesTo(map, make)));
/** A new chart code, for an island nobody has sailed yet. */
const rollChart = () => 1 + Math.floor(Math.random() * CODE_MAX);
/** The watch speed last chosen, or normal speed (where the browser keeps nothing, as in a sandboxed frame). */
function loadSpeed() {
  let saved = NaN;
  try { saved = Number(localStorage.getItem(SPEED_KEY)); } catch { /* storage refused: normal speed */ }
  return SPEEDS.includes(saved) ? saved : 1;
}
/** Whether something the settings menu can put away (the firing arcs, the water bars), kept under `key`, is to be shown: it is, unless the player put it away. */
function loadShown(key) {
  try { return localStorage.getItem(key) !== 'off'; } catch { return true; /* storage refused */ }
}
/** Remember whether it's to be shown. */
function saveShown(key, on) {
  try { localStorage.setItem(key, on ? 'on' : 'off'); } catch { /* private browsing: just don't remember it */ }
}
/** The settings menu's Firing arcs, in the order a tap goes through them: those of the ships chosen, everybody's, or none at all. */
const ARCS_SHOWN = ['chosen', 'all', 'none'];
/** Which are drawn, as he left it. */
function loadArcs() {
  try {
    const kept = localStorage.getItem(ARCS_KEY);
    return kept === 'off' ? 'none' : ARCS_SHOWN.includes(kept) ? kept : 'chosen'; // ('on' and 'off', from when there were only the two)
  } catch { return 'chosen'; }
}
/** Frames a second while nothing on the map is moving (planning, between turns): the sea barely stirs, and it saves the battery. */
const IDLE_FPS = 30;
/** ms to draw the map, on average, past which it's drawn coarser: nearly all the time there is at 60 frames a second. */
const DRAW_MOST = 14;
// The firing arcs at full strength while the captains plan, fading back to this share of it while the ships sail
// (so the action shows through), over about `ARC_FADE` seconds either way.
const ARC_SAILING = 0.3;
const ARC_FADE = 0.6;
// An enemy's arc that would bear on the ship in hand only at the end of the course plotted, against one that bears on her now.
const ARC_AHEAD = 0.5;
// How far from her middle anything of a raft (her timbers, jury mast and people) or a boat (her oars and pennant) is
// drawn, in world units, and then screen pixels (her people standing up): one further off the screen isn't drawn.
const RAFT_SIGHT = 40; // (men running clear of a battery are this far from where they'll gather)
const SIGHT_PAD = 60;
/** Seconds a ring takes to close in on a ship just put on show. */
const RING_CLOSE = 0.35;
/** CSS pixels to a pixel of art, about, that a scene's played at (`#scene`). */
const SCENE_NEAR = 3;
/** The colour of the line past which he's out of a battle (`#drawWayOut`). */
const WAY_GOLD = '#ffcf5a';

/** Units beyond her own length a ship's cables may be seen. */
const ANCHOR_SIGHT = 20;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.maxPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.pixelRatio = this.maxPixelRatio;
    this.perf = { time: 0, frames: 0, cooldown: 3 };
    this.idle = 0; // seconds since the map was last drawn, while it's idle
    this.rig = new CameraRig();
    this.sea = new Sea();

    this.ui = new UI();
    this.deck = new DeckView();
    this.audio = new Audio();
    this.effects = new Effects();
    this.fireworks = new Fireworks(this.effects); // burning ships and explosions, and the men leaping off them, as they're seen
    this.overboard = new Overboard(this.effects);
    this.anchors = new Anchors(); // each ship's, as they go down and come up (anchorArt.js)
    this.parted = []; // tow lines that have parted, their ends flying back (towArt.js)
    this.combat = new Combat();
    // A planning overlay for each ship (made with the ships): each captain plots each of his own.
    this.overlays = new Map();

    this.ships = [];
    this.views = [];
    this.boatViews = new Map(); // each ship's boat in the water, and her picture
    this.arcs = [];
    this.showArcs = loadArcs(); // the settings menu's Firing arcs, one of `ARCS_SHOWN`
    this.showWater = loadShown(WATER_KEY); // and its Water bars: off, none float over the ships
    this.arcFade = 1; // how strongly the firing arcs are drawn, easing between planning and sailing
    this.phase = 'title';
    this.mode = 'one';        // 'one': you against the computer; 'two': two captains taking turns on one screen
    this.planner = null;      // the ship whose orders are being given
    this.picked = null;       // the ship the player last chose (tapped, or by her tab), for the telescope
    this.selected = { player: null, enemy: null, neutral: null }; // each side's ship on show (its card and condition panel)
    this.ringed = { player: null, enemy: null, neutral: null }; // the ship ringed on the map for each side, and when she was
    this.ringAt = { player: -Infinity, enemy: -Infinity, neutral: -Infinity }; // chosen, so the ring can close in on her
    this.waterMarks = new Map(); // the water in each ship's hold when she last set sail (the mark on the panel's gauge)
    this.curtain = false;     // two players: the handover screen is up; or a scene's being played (`#scene`)
    this.cutting = null;      // ...the scene: { ship, cheering }
    this.score = { player: 0, enemy: 0 }; // two players: battles won this session
    this.settings = loadSettings();
    this.campaign = loadCampaign(); // the campaign under way, if there is one
    this.trial = null;              // ...or the one made up for the challenge he's at (challenge.js), and those of every challenge he's looked at, by its key
    this.trials = new Map();
    this.challenge = null;          // which it is, or was last
    this.bout = null;               // the battle of it being fought, `{ place, terms }`, or null in a custom battle
    this.speed = loadSpeed();
    this.runOn = false;      // the speed button turned to >>: the big button offers Continuous Sailing (one player only)
    this.running = false;    // sailing continuously: each turn follows the last with no stop to plan
    this.speedTap = { at: -Infinity, was: this.speed }; // the speed button's last tap, and the speed before that run of taps
    this.turn = 1;
    this.simTime = 0;
    this.acc = 0;
    this.time = 0;
    this.goGuard = 0;
    this.pendingDamage = new Map();
    // What each ship suffered this turn (men killed, guns dismounted, holes opened), told over her once the turn is done.
    this.tallies = new Map();
    // Choosing a ship on the map: { from, targets, boat (sending her on, if so) } to send hands to, or, with `tow`, one of his
    // own to throw a line to.
    this.picking = null;
    this.foreseen = null; // where the tow lines will bring the planning captain's ships, as their courses stand (`foresee`)
    this.sheetOf = null; // the sheet at the foot of the screen: { ships (the two it's about), boat, tow (one is to release the other) }
    // Each side's fleets: places for a flagship and the ships in line astern of her (`Line`s, some empty).
    this.lines = { player: [], enemy: [], neutral: [] };
    this.tabShips = { player: [], enemy: [], neutral: [] }; // each card's ships, in the order of its tabs
    this.zones = null;      // each side's deployment zone
    this.deployQueue = [];  // two players: the captain still to deploy
    this.deployGrab = null; // deploying: the ship being moved or turned, and how

    this.input = new PlanInput(canvas, {
      enabled: () => !this.curtain && !this.picking && !this.sheetOf
        && (this.phase === 'deploy' || (this.phase === 'planning' && !!this.#helmFor(this.planner))),
      pick: (x, y) => this.#pick(x, y),
      grab: (x, y, world) => this.#grab(x, y, world),
      tap: (x, y) => this.#tapShip(x, y),
      hover: (x, y) => {
        const g = this.#grab(x, y, null);
        return g && g.kind !== 'sea';
      },
      onStart: (kind) => {
        if (this.phase === 'deploy') {
          this.deployFrom = this.#deployState(); // to put back if the drag turns into a pinch
          if (kind === 'sea') this.deployGrab = { ship: this.planner, turn: false, offset: { x: 0, y: 0 } };
          return;
        }
        this.overlay.dragging = 'ghost';
        this.plotFrom = { ...this.#helmFor(this.planner).command }; // to put back if the plot turns into a pinch
      },
      onDrag: (kind, p) => (this.phase === 'deploy' ? this.#deployDrag(p) : this.#dragTo(p)),
      onEnd: () => {
        this.deployGrab = null;
        if (this.overlay) this.overlay.dragging = null;
        this.idle = Infinity;
      },
      onCancel: () => {
        if (this.phase === 'deploy') {
          if (this.deployFrom) this.#deployState(this.deployFrom);
          return;
        }
        const helm = this.#helmFor(this.planner);
        if (!this.plotFrom || this.phase !== 'planning' || !helm) return;
        helm.command = this.plotFrom;
        this.#refreshPlan();
      },
      // Looking about: any time there's a battle on the map and no handover screen up.
      canLook: () => this.phase !== 'title' && !this.curtain,
      onPan: (dx, dy, pinch) => {
        const following = !!this.rig.follow;
        this.rig.panBy(dx, dy, pinch);
        if (following && !this.rig.follow) this.#showFollow(); // dragged off the ship she followed
      },
      onZoom: (f, x, y) => this.rig.zoomAt(f, x, y),
      onLookEnd: () => {
        this.idle = Infinity;
        // The drag ring keeps a size a finger can find at the new scale.
        if (this.phase === 'planning' && !this.curtain) this.#refreshPlan();
      },
    });

    this.ui.onGo(() => this.#onGo());
    this.ui.onSpeed(() => this.#cycleSpeed());
    this.ui.setSpeed(this.speed);
    this.ui.onRestart(() => this.restart());
    this.ui.onCard((team) => {
      this.deck.toggle(team);
      if (this.phase !== 'title') this.#choose(this.#featured(team));
      this.#refit();
    });
    this.ui.onShipTab((team, i) => this.#tabShip(this.tabShips[team][i]));
    this.deck.onStep = (by) => this.#stepShip(by);
    this.deck.onClose = () => {
      this.ui.setSheetZoom(null);
      this.#refit();
    };
    // Crew orders are the captain's to give for his own ship while he plans
    // her move. Every ship's company, the enemy's too, may be looked over at any
    // time: her crew orders, the men at each duty by name, and what's in her guns.
    // (In a two-player game a ship's orders stand as she began the turn while the
    // other captain plans: his own are stashed till she sails.)
    this.deck.adrift = (ship) => this.#raftOf(ship)?.men.filter((c) => c.alive).length ?? 0;
    this.deck.orders = {
      can: (ship) => {
        if (!ship.alive || this.curtain) return null;
        // Her own captain gives her crew their orders, unless he's left her to her captain: then they're his to see only.
        return this.phase === 'planning' && ship === this.planner && !ship.robot ? 'edit' : 'view';
      },
      // Whether she's one of the onlooker's own ships (against the computer, the English side; in a two-player
      // game, the side planning, or either while the ships sail), for the panel's word on whose orders they are.
      own: (ship) => !ship.allied && (this.mode === 'one' ? ship.team === 'player' : this.phase !== 'planning' || ship.team === this.planTeam),
      set: (ship, duties) => {
        if (this.phase !== 'planning' || this.curtain || ship !== this.planner || ship.robot) return;
        ship.board.duties = [...duties];
      },
      // Order a gun over the side as she sails (`on`), or think better of it before she does.
      heave: (ship, gun, on) => {
        if (this.phase !== 'planning' || this.curtain || ship !== this.planner || ship.robot) return;
        const rest = ship.orders.heave.filter((id) => id !== gun.id);
        ship.orders.heave = on && !gun.over && !gun.heave ? [...rest, gun.id] : rest;
      },
    };
    // Handing a ship to her own captain, and forming fleets: the captain's own business, while
    // he deploys or plans, for his own ships only.
    this.deck.command = {
      can: (ship) => {
        if (!ship.alive || this.curtain || ship.allied || ship.team !== this.planTeam) return null;
        // Against the computer, while the ships sail too: for the next turn (sailing continuously, there's no other time).
        const sailing = this.phase === 'executing' && this.mode === 'one';
        if (this.phase !== 'planning' && this.phase !== 'deploy' && !sailing) return null;
        const leads = this.#leads(ship);
        return {
          robot: ship.robot,
          lock: leads && !ship.robot ? 'A fleet\'s flagship can\'t be left to her captain: take her out of the flagship\'s place first' : null,
          fleets: !sailing && !ship.fort && this.fleetOf(ship.team).filter((s) => s.alive && !s.fort).length >= 2,
        };
      },
      robot: (ship) => this.#setRobot(ship, !ship.robot),
      fleets: (team) => this.#fleetData(team),
      add: (team) => this.#addFleet(team),
      move: (team, id, zone) => this.#moveToFleet(team, id, zone),
      dissolve: (team, i) => this.#dissolve(team, i),
    };
    this.ui.onFire(() => this.toggleFire());
    this.ui.onGrapple(() => this.toggleOrder('grapple'));
    this.ui.onTow(() => this.toggleTow());
    this.ui.onAnchor(() => this.toggleAnchor());
    this.ui.onBoard(() => this.toggleOrder('board'));
    this.ui.onSurrender(() => this.askEnding());
    this.ui.onTransfer(() => this.startTransfer());
    this.ui.onTarget(() => this.toggleTarget());
    this.ui.onAmmo((side) => this.toggleAmmo(side));
    // The telescope: train the glass on the ship on show and follow her, or take it off her and look about freely.
    this.ui.onView(() => {
      if (this.phase === 'title') return;
      if (this.rig.follow) this.rig.unwatch();
      else this.rig.watch(this.#lookout());
      this.#showFollow();
      this.idle = Infinity;
      this.#frameCamera(false);
      if (this.phase === 'planning') this.#refreshPlan();
    });
    this.ui.onSound(() => {
      this.audio.unlock();
      this.audio.setEnabled(!this.audio.enabled);
      this.ui.setSound(this.audio.enabled);
    });
    this.ui.setArcs(this.showArcs);
    this.ui.onArcs(() => {
      this.showArcs = ARCS_SHOWN[(ARCS_SHOWN.indexOf(this.showArcs) + 1) % ARCS_SHOWN.length];
      this.ui.setArcs(this.showArcs);
      try { localStorage.setItem(ARCS_KEY, this.showArcs); } catch { /* private browsing: just don't remember it */ }
      this.idle = Infinity;
    });
    this.ui.setWaterBars(this.showWater);
    this.ui.onWaterBars(() => {
      this.showWater = !this.showWater;
      this.ui.setWaterBars(this.showWater);
      saveShown(WATER_KEY, this.showWater);
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (this.cutting) {
        // A scene's being played: the keys do no more than go on with it.
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.speaker.press(); }
      } else if ((e.key === 'Enter' || e.key === ' ') && this.curtain) {
        e.preventDefault();
        this.#ready();
      } else if (this.curtain) {
        // The handover screen is up: nothing else until the next captain takes the helm.
      } else if ((e.key === 'Enter' || e.key === ' ') && this.phase === 'planning') {
        e.preventDefault();
        this.#onGo();
      } else if ((e.key === 'Enter' || e.key === ' ') && ['review', 'ending', 'deploy', 'executing'].includes(this.phase)) {
        e.preventDefault();
        this.#onGo();
      } else if (e.key === 't' || e.key === 'T') {
        this.#cycleSpeed();
      } else if ((e.key === 'r' || e.key === 'R') && this.phase !== 'title') {
        this.ui.restartBtn.click();
      } else if (e.key === 'v' || e.key === 'V') {
        this.ui.viewBtn.click();
      } else if ('qQeEfF'.includes(e.key)) {
        this.toggleFire();
      } else if (e.key === 'g' || e.key === 'G') {
        this.toggleOrder('grapple');
      } else if (e.key === 'w' || e.key === 'W') {
        this.toggleTow();
      } else if (e.key === 'h' || e.key === 'H') {
        this.toggleAnchor();
      } else if (e.key === 'b' || e.key === 'B') {
        this.toggleOrder('board');
      } else if ((e.key === 'o' || e.key === 'O') && this.phase !== 'title') {
        this.ui.toggleOrderSet();
      } else if (e.key === 'x' || e.key === 'X') {
        this.startTransfer();
      } else if (e.key === 'm' || e.key === 'M') {
        this.toggleTarget();
      } else if ((e.key === 'n' || e.key === 'N') && (this.phase === 'planning' || this.phase === 'deploy')) {
        this.#nextShip();
      } else if (e.key === 'a' || e.key === 'A') {
        this.toggleAmmo('port');
      } else if (e.key === 'd' || e.key === 'D') {
        this.toggleAmmo('starboard');
      } else if ((e.key === 's' || e.key === 'S') && this.phase !== 'title') {
        this.deck.toggle(this.deck.isOpen ? this.deck.team : (this.planner ?? this.player).team);
        this.#showNames();
        this.#refit();
      } else if (e.key === 'Escape') {
        if (this.ui.settingsOpen) this.ui.toggleSettings(false);
        else if (this.picking) this.#stopPicking();
        else if (this.sheetOf && this.phase === 'planning') this.#closeSheet();
        else this.deck.close();
      }
    });

    this.speaker = new Speaker(document.getElementById('app')); // whoever tells the story of the campaign
    this.beach = null; // and how it begins, while that's on show (`beach.js`)
    canvas.addEventListener('pointerdown', () => { if (this.beach) { if (this.beach.landed && !this.beach.leaving) this.speaker.press(); else this.beach.hurry(); } });
    this.scene = new TitleScene(document.getElementById('title-scene')); // the start screen's picture
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.#setupBattle();
    this.ui.setGo({ enabled: false, label: 'Set Sail' });
    this.#title();
  }

  /** The start screen: two ships at anchor under the moon, and a Start button. */
  #title() {
    this.#light('day');
    this.scene.show(true);
    this.ui.showTitle(() => this.#modes());
  }

  /** The choice between the campaign and a battle of the player's own making. */
  #modes() {
    this.scene.show(false);
    showModes(this.ui.overlay, voyageWords(this.campaign), (key) => (key === 'campaign' ? this.#voyage() : key === 'challenge' ? this.#challenges() : this.#muster()), () => this.#title(), this.campaign && (() => this.#naming(() => this.#modes())));
  }

  /** The challenge battles, to choose one of. */
  #challenges() {
    this.scene.show(false);
    showChallenges(this.ui.overlay, this.challenge?.key, { onChoose: (challenge) => this.#lay(challenge), onBack: () => this.#modes() });
  }

  /** Lay the cards for a challenge: as he laid them last, if he's been at it since the page was opened. */
  #lay(challenge) {
    const { name, men } = this.campaign ?? {}, him = { name: name ?? this.settings.names.player.replace(/^Admiral /, ''), skills: Object.keys(men?.find((m) => m.admiral)?.skills ?? {}) };
    this.challenge = challenge;
    if (!this.trials.has(challenge.key)) this.trials.set(challenge.key, trialOf(challenge, him));
    this.trial = this.trials.get(challenge.key);
    this.#deckPage(challenge.place);
  }

  /** The campaign being fought: his own, or the one made up for a challenge. */
  get #cause() { return this.trial ?? this.campaign; }

  /** Have somebody say something, calling the player by the name he gave. */
  #say(lines, then) {
    this.speaker.say(lines && addressed(lines, this.#cause?.name), then);
  }

  /** The campaign's page: where the fleet lies, and where it may sail to fight. */
  #voyage() {
    this.scene.show(false);
    if (!this.campaign) { this.#naming(() => this.#modes()); return; }
    if (!this.campaign.told.includes('beach')) { this.#onBeach(); return; }
    // A battle won is a captain or two the better for it, and he says in what.
    if (this.campaign.owed.length && !this.campaign.over && !this.campaign.lost) {
      showRaise(this.ui.overlay, this.campaign, { sound: () => this.audio.thud(0.25), onDone: () => { this.#keepCampaign(); this.#voyage(); } });
      return;
    }
    // Time goes by with no battle, and the page shows how things stand after it.
    const pass = (what) => {
      what(this.campaign);
      this.#keepCampaign();
      this.#voyage();
    };
    showCampaign(this.ui.overlay, this.campaign, {
      onSail: () => this.#fillScreen(),
      onFleet: () => this.#deckPage(null),
      // Come to a place, he lays his cards for the battle there. (The first of all is fought with all he has.)
      onFight: (place) => {
        if (!this.#fought(place)) pass((c) => c.arrive(place));
        else if (this.campaign.opening) this.#engage(place);
        else this.#deckPage(place);
      },
      onRepair: () => pass((c) => c.repair()),
      onWait: () => pass((c) => c.wait()),
      onAnew: () => this.#naming(() => this.#voyage()),
      onBack: () => { this.speaker.hush(); this.#modes(); },
    });
    this.#tell(newsTold(this.campaign));
  }

  /** Whether there's anybody to fight at `place`, or somebody to come. */
  #fought(place) {
    const { ships, play } = battleAt(place, this.campaign);
    return ships.enemy.length > 0 || !!play;
  }

  /** A new campaign: what he's to be called, and it begins. `back`: where to go if he thinks better of it. */
  #naming(back) {
    this.speaker.hush();
    showNaming(this.ui.overlay, { name: this.campaign?.name ?? '', skills: Object.keys(this.campaign?.men.find((m) => m.admiral)?.skills ?? {}), most: ADMIRAL_MAX, onBack: back, onBegin: (name, skills) => {
      this.campaign = new Campaign({ name, skills });
      this.#keepCampaign();
      this.#fillScreen();
      this.#voyage();
    } });
  }

  /** How it begins: the player on the beach, the first mate rowing in with the news, and the two of them rowing off once it's told, into the first battle. */
  #onBeach() {
    this.ui.hideOverlay();
    this.#light('day');
    furlSea();
    this.audio.unlock();
    document.body.classList.add('ashore');
    // When and where it is stands over it till he begins to speak, and then fades.
    const when = document.createElement('p');
    when.className = 'beach-when';
    when.textContent = BEACH_WHEN;
    document.getElementById('app').append(when);
    const told = () => this.beach.leave(() => {
      when.remove();
      this.beach = null;
      document.body.classList.remove('ashore');
      keepOnly(null);
      this.campaign.told.push('beach');
      this.#keepCampaign();
      this.#engage(START); // (straight into it: the chart's for afterwards)
    });
    this.beach = new BeachScene(() => { when.classList.add('over'); this.#say(BEACH, told); });
  }

  /** Have something of the story told (`story.js`), if there is anything, and remember that it has been. */
  #tell(tale) {
    if (!tale) return;
    this.campaign.told.push(tale.key, ...(tale.also ?? []));
    this.#keepCampaign();
    this.#say(tale.lines);
  }

  /** The campaign's cards: which ships sail to the battle at `place`, and who commands them, or, with none, only how they stand. */
  #deckPage(place) {
    this.speaker.hush(); // (he's heard it, or he's no patience for it: it mustn't lie over his cards)
    showDeck(this.ui.overlay, this.#cause, place, {
      title: this.trial && challengeName(this.challenge),
      word: place ? pageWords(battleAt(place, this.#cause)) : '',
      sound: (what) => { if (what === 'lay') this.audio.thud(0.25); else if (what === 'no') this.audio.clash(0.2); },
      onChange: () => this.#keepCampaign(),
      onFight: () => this.#engage(place),
      onBack: () => { if (this.trial) { this.trial = null; this.#challenges(); } else this.#voyage(); },
    });
  }

  /** Begin the campaign's battle at `place`, or the challenge's (told from the start each time). */
  #engage(place) {
    const campaign = this.#cause;
    if (this.trial) { campaign.told = ['beach', 'chart']; this.#fillScreen(); }
    const terms = battleAt(place, campaign), tale = briefing(campaign, place, terms);
    if (tale && !campaign.told.includes(tale.key)) campaign.told.push(tale.key); // (before the campaign's put by as it stands, or it would be told again)
    this.speaker.hush();
    this.bout = { place, terms, before: JSON.stringify(campaign), ended: null };
    this.start('one');
    this.#say(tale?.lines);
    if (this.speaker.speaking) this.#refit();
  }

  /**
   * A battle of the campaign is decided: what he keeps of it, set down in the campaign as it stood before the battle. Beaten, he keeps whatever
   * ships got clear off the map and all aboard them; the victor, every ship he holds and any that struck, and all his men but those carried off.
   */
  #reckonUp() {
    if (!this.bout) return;
    const won = this.#victor() === 'player', { play } = this.bout.terms, afloat = (s) => !s.sinking && !s.exploded, { way } = this.combat;
    // (With French still about, all he has is what's out of it with him; with none, every ship he holds, wherever she lies.)
    const fled = !!way && this.#inTheFight().size > 1, clear = (s) => s.escaped || !!way?.clear(s);
    const kept = this.ships.filter((s) => afloat(s) && !s.fort && !s.ally
      && (s.escaped ? s.team === 'player' : fled ? s.side === 'player' && clear(s) : won && (s.side === 'player' || (s.struck && s.origin === 'enemy' && !s.captured))));
    const theirs = this.ships.filter((s) => s.alive && s.side === 'enemy').map((s) => s.board); // (won by its goal, there may be French still at large, and men of his in their holds)
    const his = kept.map((s) => s.board), gone = this.ships.filter((s) => s.escaped && !kept.includes(s)).map((s) => s.board);
    // (A battery's own people are no part of his company, nor an ally's; a sailor put into one off a ship still is, `c.ship`.)
    const men = this.ships.flatMap(({ board, fort, ally }) => board.crew.filter((c) => {
      if ((fort || ally) && !c.ship) return false;
      const deck = c.aboard ?? board;
      if (fled && c.raft) return c.alive && c.team === 'player' && !!c.raft.isBoat && kept.includes(c.raft.mother); // (on a raft, he's left behind)
      return c.alive && c.team === 'player' && (won && !fled ? !gone.includes(deck) && !(c.prisoner && theirs.includes(deck)) : his.includes(deck) && !c.raft && !c.prisoner);
    })).map((c) => {
      const { name, captain, admiral, mate, key, skills, battles, wounds, past } = c, sum = (k) => (past?.[k] ?? 0) + (c[k] ?? 0);
      return { name, look: sailorLook(c), ...(past?.berth ? { ship: past.berth } : {}), captain: !!captain, admiral: !!admiral, mate: !!mate, ...(key ? { key, skills } : {}), battles, wounds, kills: sum('kills'), revived: sum('revived'), falls: sum('falls') };
    });
    const own = (s) => s.origin === 'player' && !s.design?.gift && !s.ally;
    this.bout.ended = won ? 'won' : kept.length ? 'away' : 'lost';
    if (this.trial) return; // (nothing's won or lost by a challenge)
    const escort = this.ships.filter((s) => s.ally && !s.fort), thanked = !escort.length || escort.some((s) => afloat(s) && (clear(s) || s.side === 'player'));
    this.campaign = Campaign.from(JSON.parse(this.bout.before));
    this.campaign.settle(this.bout.place, {
      outcome: this.bout.ended, men,
      lost: this.ships.filter((s) => own(s) && !kept.includes(s)).map((s) => s.name),
      hurts: Object.fromEntries(kept.filter(own).map((s) => [s.name, s.hurts])),
      taken: kept.filter((s) => !own(s)).map((s) => ({ ...s.design, name: s.name, hurt: s.hurts, french: s.origin === 'enemy' })),
      beat: this.ships.filter((s) => s.origin === 'enemy' && !s.escaped && (s.sinking || s.exploded || s.struck || kept.includes(s))).map((s) => s.name),
      reward: this.bout.ended === 'won' && thanked ? play?.reward : undefined,
      fled, to: way?.taken(kept.filter((s) => s.team === 'player')).to ?? null, // (and where the way he left by leads, if it's only one place)
      // (Any of his the French have at the end of it, or that he left with nobody in her, they'll make use of.)
      forfeit: this.ships.filter((s) => afloat(s) && !s.fort && !s.ally && s.origin === 'player' && !kept.includes(s)).map((s) => ({ ...s.design, name: s.name })),
    });
    this.#keepCampaign();
  }

  /** Remember the campaign for the next visit. */
  #keepCampaign() {
    try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(this.campaign)); } catch { /* private browsing: just don't remember it */ }
  }

  /** What this battle is fought with and in (its ships, weather and land): the muster page's choices, or the campaign's for the place. */
  get terms() {
    return this.bout?.terms ?? this.settings;
  }

  /** Take the whole screen on a phone (or a tablet: anything worked chiefly by finger), so a swipe in from the edge doesn't go back a page. Only at a tap. */
  #fillScreen() {
    if (matchMedia('(pointer: coarse)').matches) this.ui.setFullScreen(true);
  }

  /**
   * Paint the map by day or by night (`weather`) from now on: the palette
   * is swapped and every picture painted afresh at its next showing.
   */
  #light(weather) {
    relight(weather);
    document.body.dataset.light = weather;
    this.idle = Infinity; // draw at once
  }

  /** What a ship's captain is called: the name of the admiral she sails for, from the battle settings. */
  admiral(ship) {
    return this.admiralOf(ship.team);
  }

  /** A side's admiral, by name: in the campaign the player goes by the name he gave as it began, and only the Armament has an admiral with it. */
  admiralOf(team) {
    if (team === 'neutral') return 'A neutral';
    if (this.bout) {
      if (team === 'enemy') return this.bout.terms.met ? FOE : 'The French';
      if (this.#cause.name) return `Admiral ${this.#cause.name}`;
    }
    return this.settings.names[this.mode === 'one' && team === 'enemy' ? 'computer' : team];
  }

  /** The muster page, for a battle of the player's own making: one player or two, what they fight with, and where. */
  #muster() {
    this.scene.show(false);
    const { mode, names, weather, wind, terrain, maps, holds, chart, ships } = this.settings;
    this.ui.showMuster(
      { mode, names, weather, wind, terrain, maps, holds, chart, ships: structuredClone(ships), roll: rollChart, nameFor, most: SQUADRON_MAX, nameMax: NAME_MAX },
      (chosen) => {
        this.#fillScreen();
        this.#keepMuster(chosen);
        this.start(chosen.mode);
      },
      (chosen) => {
        this.#keepMuster(chosen);
        this.#modes();
      },
    );
  }

  /** How many ships `team` brought to the battle. */
  #mustered(team) {
    return this.squadron(team).length;
  }

  /** Whether the battle began as a duel: one ship a side. */
  get #duel() {
    return this.#mustered('player') === 1 && this.#mustered('enemy') === 1;
  }

  /** Keep what was chosen on the muster page, and remember it for next time. */
  #keepMuster({ mode, names, weather, wind, terrain, maps, holds, chart, ships }) {
    const tidy = (key) => names[key].trim().slice(0, NAME_MAX) || DEFAULT_SETTINGS.names[key];
    const next = { ...this.settings, mode, names: { player: tidy('player'), enemy: tidy('enemy'), computer: tidy('computer') }, weather, wind, ships,
      terrain: TERRAINS.includes(terrain) ? terrain : DEFAULT_SETTINGS.terrain, maps: checkMaps(maps), holds,
      chart: isSeed(chart?.code) ? { code: chart.code, kept: !!chart.kept } : { code: rollChart(), kept: false } };
    // A fresh pair of admirals starts a fresh score.
    if (next.names.player !== this.settings.names.player || next.names.enemy !== this.settings.names.enemy) this.score = { player: 0, enemy: 0 };
    this.#saveSettings(next);
  }

  /** Take `next` as the battle settings, and keep them for the next visit. */
  #saveSettings(next) {
    this.settings = next;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch { /* private browsing: just don't remember them */ }
  }

  /** The overlay of the ship whose course is being plotted: the ship in hand, or her fleet's flagship. */
  get overlay() {
    const p = this.planner ?? this.player;
    return this.overlays.get(this.#helmFor(p) ?? p);
  }

  // ----------------------------------------------------------------- fleets

  /** The fleet `ship` sails in, if she's in one that has formed (a flagship and a ship astern of her). */
  #lineOf(ship) {
    return this.lines[ship.team]?.find((l) => l.formed && l.has(ship)) ?? null;
  }

  /**
   * The ship whose course is plotted when `ship` is in hand: her fleet's
   * flagship, or she herself; none if her own captain sails her alone, or she has struck, or is a battery, which goes nowhere.
   */
  #helmFor(ship) {
    if (!ship) return null;
    const line = this.#lineOf(ship);
    if (line) return line.flag;
    return ship.robot || !ship.alive || ship.fort ? null : ship;
  }

  /** Whether her captain plots her course himself: not one following a flagship, nor one her own captain sails. */
  #steerable(ship) {
    return !ship.robot && this.#helmFor(ship) === ship;
  }

  /** How many fleets a side could form: one for each two ships it has afloat (a battery keeps no line). */
  #mostFleets(team) {
    return Math.floor(this.fleetOf(team).filter((s) => s.alive && !s.fort).length / 2);
  }

  /**
   * A side's places for fleets: one to begin with (none for a lone ship),
   * more as the captain adds them (`#addFleet`), never more than it has
   * ships for, unless some are in use.
   */
  #buckets(team) {
    const lines = this.lines[team];
    const most = this.#mostFleets(team);
    if (!lines.length && most) lines.push(new Line(team));
    while (lines.length > most && !lines[lines.length - 1].members.length) lines.pop();
    return lines;
  }

  /** A place for another fleet on the fleet card, if she has ships enough; else a word saying why not. */
  #addFleet(team) {
    if (team !== this.planTeam) return '';
    const lines = this.#buckets(team);
    if (lines.length >= this.#mostFleets(team)) return 'Each fleet needs two ships: none to spare';
    lines.push(new Line(team));
    return '';
  }

  /** A side's ships and fleets for the fleet card. */
  #fleetData(team) {
    return {
      ships: this.fleetOf(team).filter((s) => s.alive && !s.fort).map((s) => ({ id: s.id, name: s.name, robot: s.robot })),
      buckets: this.#buckets(team).map((l) => ({ flag: l.flag?.id ?? null, ships: l.ships.map((s) => s.id), formed: l.formed })),
      more: this.#buckets(team).length < this.#mostFleets(team),
    };
  }

  /**
   * Put a ship (by `id`) in a fleet's flagship's place (`f<i>`), in its line
   * (`b<i>`), or out of any (`pool`). Returns a word for the captain if she
   * can't go there. A ship put into a fleet with no flagship leads it, if she can.
   */
  #moveToFleet(team, id, zone) {
    const ship = this.fleetOf(team).find((s) => s.id === id && s.alive);
    if (!ship || ship.fort || ship.team !== this.planTeam) return '';
    const lines = this.#buckets(team);
    const i = Number(zone.slice(1));
    const to = zone === 'pool' ? null : lines[i];
    if (zone !== 'pool' && !to) return '';
    const flagSpot = zone[0] === 'f';
    if (flagSpot && ship.robot) return 'A ship left to her captain can\'t lead a fleet';
    // Out of the fleet she was in.
    for (const l of lines) {
      if (!l.has(ship)) continue;
      if (l === to && !flagSpot && l.flag !== ship) return ''; // already in that line
      l.set(l.flag === ship ? null : l.flag, l.ships.filter((s) => s !== ship));
    }
    ship.inLine = false;
    if (to && flagSpot) {
      // The flagship she replaces leads the line astern of her.
      const old = to.flag;
      to.set(ship, old ? [old, ...to.ships] : to.ships);
    } else if (to) {
      if (!to.flag && !ship.robot) to.set(ship, to.ships);
      else to.set(to.flag, [...to.ships, ship]);
    }
    this.#fleetsChanged(team);
    return '';
  }

  /** Break up a fleet (the `i`th of `team`'s): each of her ships sails alone again, and her place goes unless it's the last. */
  #dissolve(team, i) {
    const lines = this.#buckets(team);
    const line = lines[i];
    if (!line || team !== this.planTeam) return;
    for (const s of line.members) s.inLine = false;
    line.set(null, []);
    if (lines.length > 1) lines.splice(i, 1);
    this.#fleetsChanged(team);
  }

  /** The fleets have changed: laid in line astern at once while deploying; the courses plotted again while planning. */
  #fleetsChanged(team) {
    if (this.phase === 'deploy') {
      for (const line of this.lines[team]) if (line.formed) this.#formLine(line);
      for (const line of this.lines[team]) if (line.flag) line.reset();
    } else if (this.phase === 'planning') {
      for (const ship of this.fleetOf(team)) {
        // A ship leaving a fleet keeps on as she is; one joining it is given her course by the flagship's.
        if (ship.alive && this.#steerable(ship) && ship.command.path) ship.command = commandFromUV(holdSpeedU(ship), 0, ship);
      }
      if (this.planner) this.#take(this.planner, false);
    }
    this.idle = Infinity;
  }

  /** Whether `ship` leads a fleet with any ship left to follow her. */
  #leads(ship) {
    return !!this.lines[ship.team]?.some((l) => l.flag === ship && l.ships.some((s) => s.alive));
  }

  /** Hand `ship` to her own captain (`on`), or take her back: from the next turn, if the ships are sailing. */
  #setRobot(ship, on) {
    if (!this.deck.command.can(ship)) return;
    if (ship.ally || (on && this.#leads(ship))) return;
    ship.robot = on;
    if (!on) ship.orders.sparing = false; // his own captain again: his irons are for whom he likes
    // A flagship with nobody left astern gives up her place: her own captain leads no fleet.
    if (on) for (const l of this.lines[ship.team]) if (l.flag === ship) l.set(null, []);
    // Taken back, she holds on as she goes until her captain plots her a course.
    if (!on && this.phase !== 'executing' && this.#steerable(ship)) ship.command = commandFromUV(holdSpeedU(ship), 0, ship);
    if (this.phase === 'planning' && this.planner) this.#take(this.planner, false);
    this.idle = Infinity;
  }

  /**
   * Plot the course of every ship following a flagship of `team`'s from the
   * flagship's (held to the fleet's pace); those lining up crowd on sail.
   */
  #planLines(team) {
    for (const s of this.fleetOf(team)) s.pressing = false;
    for (const line of this.lines[team]) if (line.formed && line.flag.alive) line.plan();
  }

  /**
   * Her own captain's orders for each of `team`'s ships he has, given once
   * her admiral has given his (knowing his ships' courses, nothing of the
   * enemy's): for one in a fleet only her guns, crew and boarding, her course
   * being the fleet's.
   */
  #robotOrders(team) {
    const fleet = [...this.fleetOf(team), ...(team === 'player' ? this.ships.filter((s) => s.allied && !s.awaited) : [])].filter((s) => s.alive), { way } = this.combat;
    const planned = new Set(fleet.filter((s) => !s.robot));
    for (const s of fleet) {
      if (!s.robot) continue;
      s.orders.target = s.orders.grappleTo = null; // he picks his own marks
      const course = this.#lineOf(s) ? s.command : null;
      // (With a way out of it, he makes for that once the thing they came for is done, or if he's no gun left to help with it.)
      // (A friend who's no man-of-war has no other business there but to get by.)
      const leave = way && !s.fort && (s.ally || this.#goal(goalState) !== 'open' || !s.board.workingGuns) ? way.mark(s, this.island) : null;
      s.command = planEnemyMove(s, null, { ships: this.ships, planned, boats: this.combat.boarding.boats, course, island: this.island, leave });
      planTransfers(s, this.ships, this.combat.boarding);
      planned.add(s);
      if (!this.#grappled(s)) {
        s.orders.board = false;
        s.orders.surrender = false;
      }
      if (this.turn === 1) for (const side of SIDES) s.board.rearm(side);
    }
  }

  /** The ships a side commands now, flagship first: prizes it sails included, its own ships taken and sailed by the enemy not, nor any still to come, nor any ally's. */
  fleetOf(team) {
    return this.ships.filter((s) => s.team === team && !s.awaited && !s.allied);
  }

  /** Among whose ships she's shown: her side's, but an ally's, who is nobody's to command, goes with those of no side. */
  #shownWith(ship) {
    return ship.allied ? 'neutral' : ship.team;
  }

  /** The squadron a side brought to the battle, whoever has each ship now. */
  squadron(team) {
    return this.ships.filter((s) => s.origin === team && !s.awaited && !(s.ally && team === 'player'));
  }

  /** The ships fighting against `ship`'s side now, as she sees them: none who passes for a neutral, unless her captain has marked her. */
  #foesOf(ship) {
    return this.ships.filter((o) => o.alive && o.side !== ship.side && !ship.neutral && (!o.seemsNeutral || ship.orders.target === o));
  }

  /** The ships her captain may mark for her guns: any not of his own side, neutrals too. */
  #marksFor(ship) {
    return this.ships.filter((o) => o.alive && o.side !== ship.side);
  }

  /**
   * The ship on show for a side: the one chosen, else her flagship, else the first still afloat. One gone from the map stays
   * on show while her condition is open (`#forget`), so it never turns to another ship under his eye as her raft is picked up.
   */
  #featured(team) {
    const s = this.selected[team];
    if (s && this.#shownWith(s) === team) return s;
    return this.fleetOf(team).find((x) => x.alive) ?? this.fleetOf(team)[0] ?? this.squadron(team)[0];
  }

  /** Keep a picture for each of the `boats` in the water, and put away those of the rest. */
  #furlBoats(boats = []) {
    for (const [b, v] of this.boatViews) {
      if (boats.includes(b)) continue;
      v.art.furl();
      this.boatViews.delete(b);
    }
    for (const b of boats) if (!this.boatViews.has(b)) this.boatViews.set(b, new ShipView(b));
  }

  /** The raft in the water with a ship's people on it, once she has gone down, if any. */
  #raftOf(ship) {
    return this.combat.boarding.rafts.find((r) => r.from === ship) ?? null;
  }

  /** Whether there's nothing left of a ship to put on show: gone from the map, and nobody of hers on a raft. */
  #lost(ship) {
    return !!this.views[this.ships.indexOf(ship)]?.gone && !this.#raftOf(ship);
  }

  /** A ship lost from the map gives up her place on her side's card, unless her condition is open or her people are out on a raft he has tapped. */
  #forget() {
    this.views.forEach((v) => {
      const { team } = v.ship;
      if (!v.gone || this.selected[team] !== v.ship) return;
      const first = !v.struckOff;
      v.struckOff = true;
      if ((this.deck.isOpen && this.deck.team === team) || (!first && this.#raftOf(v.ship))) return;
      this.selected[team] = null;
      this.#showNames();
    });
  }

  /** Put the ships on show on the cards and the condition panel's tabs. */
  #showNames() {
    const names = {};
    const kinds = {};
    for (const team of ['player', 'enemy', 'neutral']) {
      const ship = this.#featured(team);
      names[team] = ship?.name ?? '';
      kinds[team] = ship ? `${classOf(ship)}${ship.stand ? `, ${levelName(ship.stand)}` : ''}${ship.allied ? ', an ally' : team === 'neutral' ? ', neutral' : ''}` : '';
      if (team !== 'neutral') this.ui.setCardName(team, names[team]); // they've no card, only the condition panel
    }
    this.deck.setNames(names, kinds);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.round(w * this.pixelRatio);
    this.canvas.height = Math.round(h * this.pixelRatio);
    this.rig.setViewport(w, h);
    this.rig.dpr = this.pixelRatio;
    this.viewport = { w, h };
    this.idle = Infinity; // draw at once
    if (this.phase === 'planning') this.#frameCamera(false);
    this.scene.resize(w, h);
  }

  // ------------------------------------------------------------------ setup

  #setupBattle() {
    this.ui.clearShipBars();
    this.ui.setVerdict(null);
    this.effects.clear();
    this.fireworks.clear();
    this.overboard.clear();
    this.parted = [];
    this.anchors = new Anchors();
    this.combat.reset();
    this.pendingDamage.clear();
    this.tallies = new Map();
    this.dismounted = { player: 0, enemy: 0, neutral: 0 }; // guns each side has had knocked off their carriages, for the report
    this.ashore = null; // the beasts, birds and people on it, only for the look of it (`ashore.js`)
    this.land = null;   // the island as it's drawn...
    this.island = null; // ...and as the rules know it, shore, rocks and all (`chart.js`)
    this.combat.land = null;
    this.rig.resetLook();
    this.looks = {}; // how each of two captains had the glass as he ended his last turn: { zoom, follow }
    this.picked = null;
    this.#showFollow();

    // Each side deploys in its own zone, open water between them; until it does, its squadron lies
    // in line ahead along the zone, turned in toward the enemy.
    // Every ship is built in the shipyard to her design (a frigate as built, if none was chosen); the zones are
    // made big enough for the larger squadron.
    const fitOut = (chosen, team, k, berth) => {
      const ship = new Ship({
        name: chosen.name ?? nameFor(team, k, chosen.hull), team, ...shipOptions(fit(designOf(chosen.hull, chosen))), heading: 0, idBase: berth * 200, x: 0, y: 0,
      });
      ship.design = chosen;
      if (chosen.hurt || chosen.bare) ship.comeHurt(chosen.hurt ?? { guns: [], masts: [] }, chosen.bare); // (a campaign's ship, not repaired since her last battle)
      ship.moored = !!chosen.moored; // (and one the French have at anchor there)
      if (chosen.people) nameCrew(ship.board.crew, chosen.people);
      if (chosen.gift && this.terms.captain) signOn(ship, [this.terms.captain]); // (she comes with a captain)
      if (chosen.ally) ship.ally = ship.robot = true; // (sailing for herself, on his side)
      ship.packed = chosen.packed ?? 1;
      if (chosen.guise) ship.guise = true; // (and what she is not to be seen by looking at her)
      if (team === 'player' && this.terms.men?.[k]) signOn(ship, this.terms.men[k]);
      // The batteries of an ally's port are on his side, but not his: their own officers have them, the whole battle through.
      if (ship.fort && this.terms.ally && team === this.terms.holds) { ship.ally = ship.robot = true; ship.livery = 'sultan'; nameCrew(ship.board.crew, 'sultan'); for (const c of ship.board.crew) c.livery = 'sultan'; }
      return ship;
    };
    const squadrons = {};
    let awaited = [];
    for (const team of ['player', 'enemy']) {
      const chosen = (this.terms.ships?.[team] ?? []).slice(0, SQUADRON_MAX), designs = garrisoned(chosen, this.chart, team); // (a port's batteries are over and above them)
      const { play } = this.terms, coming = team === 'enemy' ? (play?.cues ?? []).flatMap((c) => c.come ?? []) : []; // (a battle of the campaign may begin with nobody there, and more to come: `staged.js`)
      squadrons[team] = (designs.length || play ? designs : [designOf('frigate')]).map((chosen, k) => fitOut(chosen, team, k, k));
      if (coming.length) awaited = coming.map((chosen, k) => fitOut(chosen, team, designs.length + k, designs.length + k));
      // The admiral sails in the first ship his side chose, and commands her himself. (None sits in a battery: it has no captain.)
      // (In the campaign he may be in any of them, or have stayed ashore.)
      const flag = squadrons[team].find((s) => (this.bout && team === 'player' ? s.board.captain?.key === YOU : s.board.captain));
      if (flag && !(this.bout && team === 'enemy' && !this.bout.terms.met)) {
        Object.assign(flag.board.captain, { name: this.admiralOf(team), admiral: true });
        flag.admiral = true; // she flies his broad pennant and his flag
        if (this.bout && team === 'enemy') { flag.board.captain.skills = FOE_SKILLS; flag.underCaptain(); }
      }
    }
    // Neutrals, if the settings call for any, lie in a zone of their own to one side of the field. (Their men are numbered
    // after both squadrons', as they may sign on with either.)
    const neutrals = (this.terms.ships?.neutral ?? []).slice(0, SQUADRON_MAX).map((chosen, k) => fitOut(chosen, 'neutral', k, Math.max(SQUADRON_MAX, squadrons.player.length, squadrons.enemy.length + awaited.length) + k));
    const field = layField({ ...squadrons, neutral: neutrals }, this.chart);
    this.placing = field.placing;
    this.zones = field.zones;
    this.ships = [...squadrons.player, ...squadrons.enemy, ...awaited, ...neutrals];
    this.staged = null;
    this.wrecks = this.terms.wrecks ? wrecksOf(this.terms.wrecks) : []; // (lying about from a battle before this, only for the look of it)
    // The wind, if the settings call for one: from a quarter of its own, the whole battle through, the island's
    // chart code's if there is one, so the same code meets the same weather. How hard it blows (`windSpeed`) is
    // always `WIND.speed` (1) for now, and nothing reads it yet. The swell, the smoke and the clouds go with it
    // (toward +x when there's none to slow the ships).
    const weather = !this.terms.wind ? null : this.chart ? windOf(this.chart.seed) : { from: Math.random() * Math.PI * 2, speed: WIND.speed };
    if (weather && Number.isFinite(this.terms.blows)) weather.from = (this.terms.blows * Math.PI) / 180;
    this.wind = weather?.from ?? null;
    this.windSpeed = weather?.speed ?? 0;
    for (const s of this.ships) s.wind = this.wind;
    const blow = (this.wind ?? Math.PI) + Math.PI;
    this.sea.blow = blow;
    this.effects.blow(blow);
    this.fireworks.blow(blow);
    cloudsBlow(blow);
    this.ui.setWind(this.wind);
    this.lines = { player: [], enemy: [], neutral: [] };
    this.player = this.ships.find((s) => s.team === 'player' && !s.ally);
    this.enemy = this.ships.find((s) => s.team === 'enemy');
    for (const s of awaited) s.await();
    for (const s of this.ships) s.foe = s.neutral ? null : s.team === 'player' ? this.enemy : this.player;
    this.selected = { player: this.player, enemy: this.enemy.awaited ? null : this.enemy, neutral: neutrals[0] ?? null };
    this.waterMarks = new Map();
    this.views = this.ships.map((s) => new ShipView(s));
    this.#furlBoats();
    this.overboard.ships = this.ships;
    this.overlays = new Map(this.ships.map((s) => [s, new PlanOverlay(s.team)]));
    // Each ship's arcs come in two colourings: port and starboard for the captain
    // giving orders, amber for the ship he's up against.
    this.arcs = this.ships.map((s) => ({
      own: new ArcDisplay(SIDE_COLORS, { baseOpacity: 0.13, sides: s.board.batteries }),
      foe: new ArcDisplay(ENEMY_ARC_COLOR, { baseOpacity: 0.13, sides: s.board.batteries }),
    }));
    this.planner = this.player;
    this.enemyAmmo = new Map(this.ships.map((s) => [s, { ...s.ammo }]));
    this.turn = 1;
    this.ui.setTurn(1);
    this.ui.setWater('player', 0, 0);
    this.ui.setWater('enemy', 0, 0);
    for (const [ship, o] of this.overlays) {
      o.visible = false;
      o.setStart(ship, this.#foesOf(ship));
    }
    this.#showNames();
    this.#frameCamera(true);
  }

  /** Start a battle: `mode` 'one' (against the computer) or 'two' (two captains, one screen). */
  start(mode = this.mode) {
    this.audio.unlock();
    this.ui.setSound(this.audio.enabled);
    this.ui.hideOverlay();
    document.body.classList.remove('title', 'watching');
    if (mode !== this.mode) this.score = { player: 0, enemy: 0 };
    this.mode = mode;
    this.ui.setMode(mode);
    this.#stopRunning();
    furlSea(); // (the campaign's chart: the battle wants its room)
    this.#light(this.terms.weather);
    // The land's chart, if the settings call for one: the code chosen, then a fresh one ready for the next battle
    // unless the player keeps this; the kind of land it's read as goes with it.
    this.chart = null;
    const { terrain: map, maps, holds = 'enemy', hands = null, comes = null, berths = null, traders = null, sally = false, chart: { code, kept } } = this.terms; // (`holds`: whose a port is; and in the campaign, `hands`, how many are in each of its batteries, `comes`, the side of the map he comes in by, and where the ships in a port lie, and if they're coming out: `berths`, `traders`, `sally`)
    if (map !== 'deep' || maps.deep) {
      this.chart = { map, make: maps[map] ?? asMade(map), seed: isSeed(code) ? code : rollChart(), holds, hands, comes, berths, traders, sally };
      if (!kept) this.#saveSettings({ ...this.settings, chart: { code: rollChart(), kept: false } });
    }
    this.#setupBattle(); // with the crews and in the light the settings call for
    // The land, if the settings call for it: an island lying beside the battle or a sea of islands about it, clear of
    // every zone, and the shoals among them; on open sea the shoals lie in the zones too, clear of the ships there.
    if (this.chart) {
      const began = performance.now();
      this.island = layLand(this.chartNumber, this.chart.map, watersOf(this.zones), this.placing, this.ships.filter((s) => !s.awaited));
      this.chart.took = performance.now() - began;
      keepOnly(this.island);
      this.combat.land = this.island;
      if (this.island) this.combat.standOn(this.ships);
      this.land = this.island && new Land(this.island);
      this.chartView?.furl();
      this.chartView = new ChartView(this.island);
      this.ashore = this.land && new Ashore(this.land, this.chart.make.fauna, this.chart.seed);
    }
    const { play, out } = this.terms, port = PORTS[MAPS[this.chart?.map]?.port];
    if (play?.cues || play?.fetch) this.staged = new Staged(play.cues ?? [], this.ships, this.island, play.fetch && { ...play.fetch, at: placed(port, ...play.fetch.on) });
    if (out) this.combat.way = WayOut.by(out, this.zones.player, port?.enter.side);
    if (play?.at) layAt(this.fleetOf('player').filter((s) => !s.fort), play.at, this.island);
    for (const team of ['player', 'enemy']) this.#easeAstern(team);
    this.#beginDeploy();
    if (play?.ready) this.#endDeploy(); // (he comes in as it begins, with nothing to be placed)
  }

  /** Nobody in a side's line starts faster than the slowest ahead of her, or she'd be up that one's stern before her captain had given an order. */
  #easeAstern(team) {
    let v = Infinity;
    for (const s of this.fleetOf(team)) if (!s.fort && !s.ally) s.speed = s.ownSpeed = v = Math.min(v, s.speed);
  }

  /** Abandon this battle, whatever is happening, and go back to the start screen to muster for another (or to the campaign's page). */
  restart() {
    if (this.phase === 'title') return;
    this.input.cancel();
    this.picking = null;
    this.#closeSheet();
    this.deck.close();
    this.#menu(true);
  }

  /** Back to the start screen, to muster for another, or to the campaign's page from a battle of it; from a challenge to the list of them, or (`again`) to his cards for it. */
  #menu(again = false) {
    const voyage = !!this.bout;
    this.speaker.hush();
    this.#cut();
    // Broken off before it was decided, once the ships had sailed, a battle of the campaign costs him time; and before that too, if he came there to fight it, or he'd have found out for nothing where the Armament went meanwhile (but not at the Rock, where it would cost him the war).
    if (voyage && !this.trial && !this.bout.ended && (this.phase !== 'deploy' || ![ROCK, this.campaign.at].includes(this.bout.place))) {
      this.campaign.breakOff(this.bout.place);
      this.#keepCampaign();
    }
    this.bout = null;
    this.#stopRunning();
    this.curtain = false;
    this.ui.hideHandover();
    this.#light('day');
    this.phase = 'title';
    this.chart = null;
    this.#setupBattle();
    this.ui.setActiveCard(null);
    this.ui.setStage(null);
    document.body.classList.remove('watching');
    document.body.classList.add('title');
    if (this.trial && again) this.#deckPage(this.challenge.place);
    else if (this.trial) { this.trial = null; this.#challenges(); }
    else if (voyage) this.#voyage();
    else this.#title();
  }

  /**
   * The big button: Set Sail while planning; once two captains have looked
   * over the damage, on to the next turn; while the ships sail with the speed
   * button at >>, into or out of sailing continuously; with the battle decided and the
   * carnage looked over, the battle report.
   */
  #onGo() {
    if (this.phase === 'deploy') this.#endDeploy();
    else if (this.phase === 'planning') {
      this.running = this.runOn;
      this.goGuard = this.time + 0.6; // a double tap shouldn't stop them as soon as they've started
      this.endPlanning();
    } else if (this.phase === 'executing' && this.time > this.goGuard) {
      // Under way: stop at the end of this turn, or run on from it.
      if (this.running) this.#stopRunning();
      else this.running = this.runOn;
      this.goGuard = this.time + 0.6;
    }
    else if (this.phase === 'review' && this.time > this.goGuard) {
      this.turn++;
      this.beginPlanning();
    } else if (this.phase === 'ending' && this.time > this.goGuard) {
      this.#finish();
    }
  }

  /**
   * Half, normal or double speed for watching the turns play out (the speed button, or T), and, against the
   * computer, a fourth place, >>: run on. It's no speed of its own: the ships keep the one shown before the taps
   * that led to it. Turned on from there, she's back to stopping each turn.
   */
  #cycleSpeed() {
    if (this.time - this.speedTap.at > RUN_ON_TAPS) this.speedTap.was = this.speed;
    this.speedTap.at = this.time;
    if (!this.runOn && this.mode === 'one' && this.speed === SPEEDS[SPEEDS.length - 1]) {
      this.runOn = true;
      this.speed = this.speedTap.was;
    } else {
      this.speed = this.runOn ? SPEEDS[0] : SPEEDS[(SPEEDS.indexOf(this.speed) + 1) % SPEEDS.length];
      this.runOn = this.running = false;
    }
    this.ui.setSpeed(this.speed, this.runOn);
    if (this.phase === 'planning' && this.mode === 'one' && this.fleetOf('player').some((s) => s.alive)) this.#offerSail();
    try { localStorage.setItem(SPEED_KEY, String(this.speed)); } catch { /* private browsing: just don't remember it */ }
  }

  /** The big button while the player plans against the computer: a turn's sailing, or sailing on without a stop. */
  #offerSail() {
    this.ui.setGo({ enabled: true, label: this.runOn ? 'Continuous Sailing' : 'Set Sail', progress: 0 });
  }

  /** Back to sailing turn by turn: the ships stop for orders when this one is done, and the speed button shows their speed again. */
  #stopRunning() {
    this.running = false;
    this.runOn = false;
    this.ui.setSpeed(this.speed);
  }

  // ------------------------------------------------------------- deployment

  /**
   * Before the first turn each side places its ships in its own zone, unseen
   * by the other: the computer at once, a captain playing by dragging them.
   */
  #beginDeploy() {
    this.phase = 'deploy';
    this.turn = 1;
    this.ui.setTurn('Deployment');
    this.#sayGoal();
    for (const o of this.overlays.values()) o.visible = false;
    const captains = this.mode === 'two' ? ['player', 'enemy'] : ['player'];
    if (this.zones.neutral) placeNeutrals(this.squadron('neutral'), this.zones.neutral, this.island);
    // In the campaign the French may be about business of their own, and not know he's there till they see him.
    const { errand, asleep = 0 } = this.terms, french = this.fleetOf('enemy');
    this.combat.boarding.watch = asleep ? lullAll(french, asleep) : errand && french.length ? sendOut(french, errand, this.zones.enemy, this.squadron('neutral'), this.island, this.terms.weather === 'night') : null;
    if (this.mode === 'one' && !this.combat.boarding.watch) planDeployment(french, this.zones.enemy, this.island);
    // Some of a ship's people may be on the beach, or aboard another of them as her guests, till the alarm's given.
    const { ashore, guests } = this.terms, named = (name) => french.find((s) => s.name === name);
    for (const { from, hands, at } of ashore ?? []) if (named(from)) this.combat.boarding.putAshore(named(from), hands, at);
    if (guests && named(guests.at) && named(guests.of)) Object.assign(named(guests.at), { owes: { to: named(guests.of), n: guests.hands }, hostess: named(guests.of) });
    this.deployQueue = captains.slice(1);
    this.#deployCaptain(captains[0]);
  }

  /** `team`'s captain places his ships, the other side's hidden from him (but in the campaign and its challenges, where he's shown whoever he's come to attack, `hidden` in the terms). */
  #deployCaptain(team) {
    const two = this.mode === 'two';
    this.planTeam = team;
    const keep = this.selected[team];
    this.planner = keep?.team === team ? keep : this.fleetOf(team)[0];
    this.selected[team] = this.planner;
    this.picked = null;
    this.rig.resetLook(); // framing his own zone
    this.#showFollow();
    // (A port's batteries are on every pilot's plan of it.)
    const shown = this.bout && !this.terms.hidden;
    this.views.forEach((v) => { v.hidden = !shown && v.ship.team !== team && !v.ship.neutral && !(v.ship.fort && this.zones[v.ship.team].open); });
    this.#showNames();
    this.ui.setGo({ enabled: true, label: two && this.deployQueue.length ? 'Hand Over' : 'Ready', progress: 0 });
    this.ui.setActiveCard(two ? team : null);
    this.ui.setStage(two ? team : null);
    this.#frameCamera(true);
    if (two) {
      this.curtain = true;
      this.ui.showHandover(
        { team, admiral: this.admiralOf(team), ship: this.planner.name, fleet: this.fleetOf(team).length, other: this.admiralOf(team === 'player' ? 'enemy' : 'player'), turn: 0, intro: team === 'player', deploy: true },
        () => this.#ready(),
      );
    }
    this.idle = Infinity;
  }

  /** A captain has placed his ships: the next deploys, or the battle begins with every ship in sight. */
  #endDeploy() {
    if (this.phase !== 'deploy' || this.curtain) return;
    this.speaker.hush();
    this.input.cancel();
    this.deployGrab = null;
    if (this.deployQueue.length) {
      this.#deployCaptain(this.deployQueue.shift());
      return;
    }
    for (const v of this.views) v.hidden = false;
    for (const team of ['player', 'enemy']) for (const line of this.lines[team]) if (line.flag) line.reset();
    for (const [ship, o] of this.overlays) o.setStart(ship, this.#foesOf(ship));
    this.#showNames();
    this.beginPlanning();
  }

  /** The ships of `team` a drag on `ship` moves together: her fleet, if she's in one, else she alone. */
  #deployGroup(ship) {
    return this.#lineOf(ship)?.members ?? [ship];
  }

  /** Every ship's place and heading, to put back (`state` given) if a drag is called off. */
  #deployState(state) {
    if (state) {
      for (const [s, p] of state) Object.assign(s, p);
      this.idle = Infinity;
      return state;
    }
    return new Map(this.ships.map((s) => [s, { x: s.x, y: s.y, heading: s.heading }]));
  }

  /** Whether every one of `ships` lies wholly in her side's zone, clear of the rest of her side and afloat. */
  #deployedWell(ships) {
    const zone = this.zones[ships[0].team];
    const all = this.fleetOf(ships[0].team);
    return ships.every((s) => inZone(s, zone) && clearOf(s, all) && afloat(s, this.island));
  }

  /**
   * A drag while deploying: the ship (and her fleet with her) carried to
   * `p`, or swung by the knob ahead of her to point at it. She goes no
   * further than her zone lets her, and never into a consort nor onto a shoal.
   */
  #deployDrag(p) {
    const g = this.deployGrab;
    if (!g?.ship || g.ship.posted) return;
    const ship = g.ship;
    const group = this.#deployGroup(ship);
    const before = new Map(group.map((s) => [s, { x: s.x, y: s.y, heading: s.heading }]));
    const putBack = () => { for (const [s, q] of before) Object.assign(s, q); };
    if (g.turn) {
      const h = Math.atan2(p.y - ship.y, p.x - ship.x);
      // Drawn in toward her she starts slower, out from her faster.
      const c = this.rig.toScreen(ship.x, ship.y);
      const at = this.rig.toScreen(p.x, p.y);
      const { lo, hi } = this.#knobReach(ship);
      const frac = clamp01((Math.hypot(at.x - c.x, at.y - c.y) - lo) / (hi - lo));
      const line = this.#lineOf(ship);
      if (line) {
        // The whole line swings about the ship turned, keeping her in her place.
        const k = line.ships.indexOf(ship);
        const back = k < 0 ? 0 : Line.depths(line.ships)[k];
        line.flag.heading = h;
        line.flag.x = ship.x + Math.cos(h) * back;
        line.flag.y = ship.y + Math.sin(h) * back;
        layAstern(line.flag, line.ships);
      } else {
        ship.heading = h;
      }
      if (!this.#deployedWell(group)) putBack();
      if (!ship.fort) this.#startWay(group, frac);
    } else {
      const zone = this.zones[ship.team];
      const want = { x: p.x + g.offset.x, y: p.y + g.offset.y };
      // As near the point asked as she can lie: there, else the nearest point of her zone, else where she was.
      for (const to of [want, zone.clamp(want.x, want.y, 12)]) {
        const dx = to.x - ship.x;
        const dy = to.y - ship.y;
        for (const s of group) {
          s.x = before.get(s).x + dx;
          s.y = before.get(s).y + dy;
        }
        if (this.#deployedWell(group)) break;
        putBack();
      }
    }
    this.idle = Infinity;
  }

  /**
   * Lay a fleet formed while deploying in line astern of her flagship, the whole line moved to fit in the zone if
   * it must (`fitLine`), all at one speed: the slowest's share of her best. If there's no room, it stays as it lay.
   */
  #formLine(line) {
    const before = this.#deployState();
    const team = line.flag.team;
    if (!fitLine(line.flag, line.ships, this.zones[team], this.fleetOf(team), this.island)) {
      this.#deployState(before);
      const at = this.#project(line.flag.x, 0, line.flag.y);
      this.ui.notice('No room in your zone for that line', at.x, at.y - 40, 'sails');
      return;
    }
    this.#startWay(line.members, this.#wayOf(line.flag));
  }

  /** How much of her best speed a ship starts with, 0 to 1. */
  #wayOf(ship) {
    const top = ship.topSpeedAt(ship.heading);
    return top > 0 ? clamp01(ship.speed / top) : 0;
  }

  /**
   * Start `ships` with `frac` (0 to 1) of their best speed on their headings; a fleet all at its slowest
   * ship's, so it keeps its line. Each is then ordered to hold on as she goes.
   */
  #startWay(ships, frac) {
    const v = frac * Math.min(...ships.map((s) => s.topSpeedAt(s.heading)));
    for (const s of ships) {
      s.speed = s.ownSpeed = v;
      s.command = commandFromUV(holdSpeedU(s), 0, s);
    }
  }

  /** Where the knob of a ship deploying lies from her middle, on the screen: how far ahead for lying stopped, and for her full speed (all one for a battery: its knob only turns it). */
  #knobReach(ship) {
    const stem = ship.plan.lines.stem * this.rig.scale;
    return { lo: stem + KNOB_IN, hi: stem + KNOB_IN + (ship.fort ? 0 : KNOB_RUN) };
  }

  /** The knob a ship is turned by while deploying, on the screen: further out the more way she starts with. */
  #knob(ship) {
    const c = this.rig.toScreen(ship.x, ship.y);
    const end = this.rig.toScreen(ship.x + Math.cos(ship.heading), ship.y + Math.sin(ship.heading));
    const len = Math.hypot(end.x - c.x, end.y - c.y) || 1;
    const { lo, hi } = this.#knobReach(ship);
    const r = lo + (hi - lo) * this.#wayOf(ship);
    return { x: c.x + ((end.x - c.x) / len) * r, y: c.y + ((end.y - c.y) / len) * r };
  }

  /**
   * Deploying: what a press on the map (`world`, null for the mouse merely
   * passing over) takes hold of: the ship in hand's knob, or one of the captain's ships.
   */
  #deployGrabAt(px, py, world) {
    const k = this.#knob(this.planner);
    if (!this.planner.posted && Math.hypot(px - k.x, py - k.y) < KNOB_GRIP) {
      if (world) this.deployGrab = { ship: this.planner, turn: true };
      return { kind: 'ghost', offset: { x: 0, y: 0 } };
    }
    const press = !!world;
    world ??= this.rig.toWorld(px, py);
    if (!world) return null;
    let hit = null;
    let best = Math.max(14, 18 * this.rig.worldPerPixel());
    for (const s of this.fleetOf(this.planTeam)) {
      if (s.posted) continue;
      const d = Math.hypot(s.x - world.x, s.y - world.y);
      if (d < (s.fort ? Math.max(best, hit ? 0 : s.plan.radius) : best)) { best = d; hit = s; }
    }
    if (!hit) return null;
    if (!press) return { kind: 'ghost' };
    if (hit !== this.planner) {
      this.planner = hit;
      this.selected[hit.team] = hit;
      this.#showNames();
      if (this.deck.isOpen) this.deck.show(hit.team);
    }
    this.deployGrab = { ship: hit, turn: false, offset: { x: hit.x - world.x, y: hit.y - world.y } };
    return { kind: 'ghost', offset: { x: 0, y: 0 } };
  }

  /**
   * The edge of the map, the whole battle through, over sea and land alike: past it everything fades away into the dark,
   * and is gone `fade` units out (on the chart, which has nothing beyond, at once); along it a
   * dashed line, dark under pale so it shows on either, and on each edge in sight its name, Escape, since any
   * ship that sails off it gets clear away. In a battle with only the one way out, that edge alone has the name, and this side of it is the gold line past which he's out of it.
   */
  #drawEdge(ctx, cam, w, h, fade = MAP.fade) {
    if (!this.zones || this.phase === 'title' || this.phase === 'over') return;
    const a = cam.toScreen(-MAP.half, -MAP.half);
    const b = cam.toScreen(MAP.half, MAP.half);
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    this.#drawWayOut(ctx, cam, w, h);
    if (x0 <= 0 && y0 <= 0 && x1 >= w && y1 >= h) return; // the whole screen lies inside it
    ctx.save();
    const far = fade * cam.scale;
    for (const [at, out, across] of [[x0, -1, true], [x1, 1, true], [y0, -1, false], [y1, 1, false]]) {
      const end = out < 0 ? 0 : across ? w : h; // the side of the screen that way
      if ((end - at) * out <= 0) continue; // that edge isn't in sight
      if (far) {
        ctx.fillStyle = ctx.createLinearGradient(across ? at : 0, across ? 0 : at, across ? at + out * far : 0, across ? 0 : at + out * far);
        for (const f of [0, 0.25, 0.5, 0.75, 1]) ctx.fillStyle.addColorStop(f, `rgba(${BEYOND_MAP}, ${f * f * (3 - 2 * f)})`);
      } else ctx.fillStyle = `rgb(${BEYOND_MAP})`;
      const from = Math.min(at, end), deep = Math.abs(end - at);
      if (across) ctx.fillRect(from, 0, deep, h);
      else ctx.fillRect(0, from, w, deep);
    }
    ctx.beginPath();
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.setLineDash([8, 8]);
    for (const [width, stroke] of [[4, 'rgba(8, 24, 40, 0.85)'], [2, 'rgba(236, 244, 250, 0.85)']]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
    // Named just inside each edge in sight, as near the middle of the screen as the edge runs with water there, and not at all where it's all land.
    ctx.setLineDash([]);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    const midX = Math.min(Math.max(w / 2, x0 + 40), x1 - 40);
    const midY = Math.min(Math.max(h / 2, y0 + 40), y1 - 40);
    const labels = [];
    const open = (side) => !this.combat.way || this.combat.way.by(side);
    if (y0 > 0 && y0 < h && open('north')) labels.push([midX, y0 + 14, true]);
    if (y1 > 0 && y1 < h && open('south')) labels.push([midX, y1 - 14, true]);
    if (x0 > 0 && x0 < w && open('west')) labels.push([x0 + 34, midY, false]);
    if (x1 > 0 && x1 < w && open('east')) labels.push([x1 - 34, midY, false]);
    const wet = (x, y) => { const p = cam.toWorld(x, y); return !(this.island?.height(p.x, p.y) > 0); };
    for (const [mx, my, along] of labels) {
      const [lo, hi, mid] = along ? [Math.max(40, x0 + 40), Math.min(w - 40, x1 - 40), mx] : [Math.max(20, y0 + 40), Math.min(h - 20, y1 - 40), my];
      const at = (v) => (along ? [v, my] : [mx, v]);
      const clear = (v) => { const [x, y] = at(v); return [-30, 0, 30].every((d) => wet(x + d, y - 8) && wet(x + d, y + 8)); };
      let spot = clear(mid) ? mid : null;
      for (let off = 16; spot === null && (mid - off >= lo || mid + off <= hi); off += 16) spot = [mid - off, mid + off].find((v) => v >= lo && v <= hi && clear(v)) ?? null;
      if (spot === null) continue; // dry land: no way off the map here
      const [x, y] = at(spot);
      ctx.strokeStyle = 'rgba(8, 24, 40, 0.85)';
      ctx.strokeText('Escape', x, y);
      ctx.fillStyle = 'rgba(236, 244, 250, 0.95)';
      ctx.fillText('Escape', x, y);
    }
    ctx.restore();
  }

  /** The line that's the way out of a battle (`WayOut`), if it has one (or two): dashed gold from one side of the map to the other, faint till what he came for is done, with a word beside it and arrows on beyond it. */
  #drawWayOut(ctx, cam, w, h) {
    const { way } = this.combat;
    if (!way || this.phase === 'ending') return;
    for (const gate of way.gates) this.#drawGate(ctx, cam, w, h, gate);
  }

  /** ...one of them. */
  #drawGate(ctx, cam, w, h, way) {
    const at = (t, on = 0) => cam.toScreen(way.x * (way.at + on) + Math.abs(way.y) * t, way.y * (way.at + on) + Math.abs(way.x) * t);
    const a = at(-MAP.half), b = at(MAP.half), flat = way.x === 0;
    if (flat ? a.y < -40 || a.y > h + 40 : a.x < -60 || a.x > w + 60) return;
    const now = this.#goal(goalState) !== 'open' && this.phase !== 'deploy';
    ctx.save();
    ctx.globalAlpha = now ? 1 : 0.6;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    for (const [width, stroke] of [[5, 'rgba(8, 24, 40, 0.8)'], [2.5, WAY_GOLD]]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const from = flat ? [Math.max(40, a.x + 40), Math.min(w - 40, b.x - 40)] : [Math.max(150, a.y + 40), Math.min(h - 150, b.y - 40)];
    if (from[1] > from[0]) {
      // As near the middle of the screen as it can be read, and never on dry land.
      const wet = (p) => { const q = cam.toWorld(p.x, p.y); return !(this.island?.height(q.x, q.y) > 0); };
      const put = (v) => (flat ? { x: v, y: a.y + way.y * 16 } : { x: a.x + way.x * 40, y: v });
      const mid = Math.min(from[1], Math.max(from[0], (flat ? w : h) / 2));
      let p = null;
      for (let off = 0; !p && (mid - off >= from[0] || mid + off <= from[1]); off += 16) p = [mid - off, mid + off].filter((v) => v >= from[0] && v <= from[1]).map(put).find(wet) ?? null;
      if (p) {
        ctx.font = '600 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(8, 24, 40, 0.85)';
        ctx.fillStyle = WAY_GOLD;
        const word = { north: 'Way out ↑', south: 'Way out ↓', west: '← Way out', east: 'Way out →' }[way.side];
        ctx.strokeText(word, p.x, p.y);
        ctx.fillText(word, p.x, p.y);
      }
    }
    ctx.restore();
  }

  /**
   * The zones, while a captain deploys: his own drawn in his colour, the
   * enemy's faintly (he knows where the enemy may lie, not where he does),
   * and round the ship in hand a ring and the knob she's turned by.
   */
  #drawZones(ctx, cam) {
    if (this.curtain) return;
    if (this.phase !== 'deploy') return;
    const css = getComputedStyle(document.body);
    ctx.save();
    for (const team of Object.keys(this.zones)) {
      const own = team === this.planTeam;
      if (!own && (this.bout || this.zones[team].open)) continue; // (in the campaign nobody's told him where to find them, the owner's; and in a port they may be anywhere at all)
      const pts = this.zones[team].corners().map((q) => cam.toScreen(q.x, q.y));
      ctx.beginPath();
      pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.closePath();
      ctx.globalAlpha = own ? 0.1 : 0.05;
      ctx.fillStyle = css.getPropertyValue(`--${team}`).trim() || '#fff';
      ctx.fill();
      ctx.globalAlpha = own ? 0.9 : 0.35;
      ctx.setLineDash([10, 8]);
      for (const [width, colour] of [[5, 'rgba(8, 24, 40, 0.8)'], [2.5, ctx.fillStyle]]) {
        ctx.lineWidth = width;
        ctx.strokeStyle = colour;
        ctx.stroke();
      }
    }
    ctx.restore();
    const ship = this.planner;
    if (!ship || ship.team !== this.planTeam) return;
    drawShownRing(ctx, cam, ship, { bold: true });
    if (ship.posted) return;
    const c = cam.toScreen(ship.x, ship.y);
    const k = this.#knob(ship);
    const gold = css.getPropertyValue('--gold').trim() || '#ffcf5a';
    ctx.save();
    // The knob's run, from lying stopped to her full speed, faint, with a tick at either end.
    const { lo, hi } = this.#knobReach(ship);
    const kd = Math.hypot(k.x - c.x, k.y - c.y) || 1;
    const ux = (k.x - c.x) / kd;
    const uy = (k.y - c.y) / kd;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 244, 220, 0.45)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(c.x + ux * lo, c.y + uy * lo);
    ctx.lineTo(c.x + ux * hi, c.y + uy * hi);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    for (const r of hi > lo ? [lo, hi] : []) {
      ctx.moveTo(c.x + ux * r - uy * 6, c.y + uy * r + ux * 6);
      ctx.lineTo(c.x + ux * r + uy * 6, c.y + uy * r - ux * 6);
    }
    ctx.stroke();
    for (const [width, colour] of [[5, 'rgba(8, 24, 40, 0.7)'], [2, gold]]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = colour;
      ctx.beginPath();
      ctx.moveTo(c.x + (k.x - c.x) * 0.55, c.y + (k.y - c.y) * 0.55);
      ctx.lineTo(k.x, k.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(k.x, k.y, 11, 0, Math.PI * 2);
      ctx.stroke();
    }
    // An arrowhead in the knob, pointing the way she heads.
    const h = Math.atan2(k.y - c.y, k.x - c.x);
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(k.x + Math.cos(h) * 6, k.y + Math.sin(h) * 6);
    ctx.lineTo(k.x + Math.cos(h + 2.4) * 6, k.y + Math.sin(h + 2.4) * 6);
    ctx.lineTo(k.x + Math.cos(h - 2.4) * 6, k.y + Math.sin(h - 2.4) * 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ----------------------------------------------------------------- phases

  beginPlanning() {
    this.phase = 'planning';
    if (!this.running) this.deck.close(); // a new turn starts with a clear sea, whatever was open as the last was watched
    document.body.classList.remove('watching');
    for (const o of this.overlays.values()) {
      o.setReveal(false);
      o.visible = false;
    }
    this.ui.setTurn(this.turn);
    this.#sayGoal();
    this.#cue();
    if (this.staged?.fetched) for (const s of this.fleetOf('player')) if (!s.fort && !s.inspired) s.inspire();
    if (this.combat.boarding.watch && !this.combat.boarding.watch.warned) this.#tellOnce('unseen', UNSEEN);
    for (const s of this.ships) {
      // Nothing to board unless she's grappled: that order lapses once she's clear. Striking and
      // sending hands across are for one turn at a time.
      if (!this.#grappled(s)) s.orders.board = false;
      for (const way of ENDINGS) s.orders[way] = false;
      s.orders.transfers = [];
      s.orders.heave = [];
      s.pressing = false; // set afresh as her fleet's course is plotted
      settleWay(s); // what a tow line gave her of her way, or took, is simply the way she has now
      // Sunk, struck, taken or away; or the only one left, and needing no mark.
      const marks = s.orders.target ? this.#marksFor(s) : [];
      if (!marks.includes(s.orders.target) || !this.#mayMark(s)) s.orders.target = null;
      // Lost, or struck: the irons picked for her are stowed again, unless they hold a prize.
      const to = s.orders.grappleTo;
      const taken = to && !to.alive && to.side === s.team;
      if (to && (taken || !canReceive(to, s.team))) Object.assign(s.orders, { grappleTo: null, grapple: taken });
      const o = s.orders.tow;
      if (o && !(s.alive && o.alive && o.team === s.team && !o.escaped)) s.orders.tow = null;
    }
    // Fleets close up over ships lost, struck or taken; a flagship lost hands the lead to the next astern with a captain of her own.
    for (const team of ['player', 'enemy']) for (const line of this.lines[team]) line.prune((s) => !s.robot);
    // Ships taken last turn: before anyone plans, each captor sails his prize or scuttles her.
    this.#decidePrizes(() => {
      this.#planTurn();
      // Sailing continuously, his ships hold the courses and orders they have, as if he'd touched nothing.
      if (this.running && this.phase === 'planning') this.endPlanning();
    });
  }

  /** Have Softy say `lines` in a battle of the campaign, if he never has before (`key`, among what it's `told`). */
  #tellOnce(key, lines) {
    if (!this.bout || this.#cause.told.includes(key)) return;
    this.#cause.told.push(key);
    // (And in the campaign as it stood before the battle, which is what's gone back to when it's decided.)
    const was = JSON.parse(this.bout.before);
    this.bout.before = JSON.stringify({ ...was, told: [...was.told, key] });
    this.#say(lines);
  }

  /** Whatever's due in the story of the battle this turn comes about (`staged.js`), and whoever has something to say of it says it. */
  #cue() {
    const cues = this.staged?.next(this.turn) ?? [];
    if (!cues.length) return;
    for (const v of this.views) if (v.gone && v.ship.alive) Object.assign(v, { gone: false, struckOff: false }); // (up over the horizon)
    for (const { ships, rise, revolt } of cues) {
      if (revolt) for (const s of this.ships) if (s.name === revolt) Object.assign(this.selected, { neutral: s, enemy: this.selected.enemy === s ? null : this.selected.enemy });
      if (ships.length) this.selected.enemy = ships[0];
      if (rise) for (const s of this.ships) if (s.name === rise) Object.assign(this.selected, { player: s, enemy: null }); // (his to command, and in his hand)
    }
    for (const s of this.ships) if (s.foe?.team === s.team || !s.foe?.alive) s.foe = this.#foesOf(s)[0] ?? s.foe;
    this.#showNames();
    this.#stopRunning();
    const lines = cues.flatMap(({ key }) => cueTold(key) ?? []), then = () => { if (lines.length) this.#say(lines); };
    if (cues.some((c) => c.fetched)) this.#scene(this.staged.fetched, FETCHED, then);
    else then();
  }

  /** Play a scene: the glass close in on `ship`, everything of the page's put away, and `lines` said over her, her people `cheering` or not; `then` whatever comes after. */
  #scene(ship, lines, then, cheering = false) {
    this.cutting = { ship, cheering };
    this.curtain = true;
    this.deck.close();
    document.body.classList.add('cut-scene');
    for (const s of this.ships) s.cheering = cheering && s.side === 'player';
    if (!ship.escaped) {
      this.rig.layOn(this.staged?.fetched === ship ? passengerOf(ship) : ship, settleScale(SCENE_NEAR * ART_UNIT, this.pixelRatio), true);
    }
    if (cheering) this.audio.huzza(3);
    this.#say(lines, () => { this.#cut(); then?.(); });
  }

  /** ...and it's over. */
  #cut() {
    if (!this.cutting) return;
    this.cutting = null;
    this.curtain = false;
    document.body.classList.remove('cut-scene');
    for (const s of this.ships) s.cheering = false;
    this.rig.resetLook();
    this.#showFollow();
  }

  /**
   * Prizes taken while the fight goes on lie hove to until their captors
   * choose: sail her as one of his own ships, or scuttle her. The computer
   * chooses for itself; a captain playing chooses on the prize screen (both,
   * in a two-player game, in the open, as both saw her taken). `then` once
   * every prize is decided.
   */
  #decidePrizes(then) {
    const b = this.combat.boarding;
    const asked = [];
    for (const prize of this.ships) {
      if (!prize.captured || prize.sinking || prize.prize || !prize.capturedBy) continue;
      const captor = prize.capturedBy;
      const terms = b.prizeTerms(prize, captor);
      const robot = this.mode === 'one' && captor.team === 'enemy';
      const scuttle = (n) => (prize.fort ? b.spike(prize, captor, terms.canSplit ? n : null, this.combat.events, robot) : b.scuttle(prize, captor, this.combat.events));
      if (terms.why === 'guns') { // a battery with nothing left to fire: there's nothing to choose
        scuttle(terms.aboard);
        continue;
      }
      if (robot) {
        const plan = planPrize(terms);
        if (plan.sail) b.commission(prize, captor, plan.n, this.combat.events);
        else scuttle(terms.aboard);
        continue;
      }
      // Sailed by a captain playing: she's the ship he takes in hand first, to plot her course.
      const sail = (n) => {
        b.commission(prize, captor, terms.canSplit ? n : null, this.combat.events);
        this.selected[prize.team] = prize;
      };
      asked.push({
        ...terms, name: prize.name, sail, scuttle, prize, captor,
        admiral: this.mode === 'two' ? this.admiralOf(captor.team) : null,
        goHome: captor.alive,
      });
    }
    if (!asked.length) {
      this.#afterPrize();
      then();
      return;
    }
    this.phase = 'prizes';
    this.ui.setGo({ enabled: false, label: 'Prizes', progress: 0 });
    this.#askPrize(asked, then);
  }

  /**
   * One prize after another, on the sheet: her captor and her side by side,
   * the hands each would have, and (lashed alongside) how many of his go
   * across to sail her; each a chip that opens her condition. Sail her or
   * scuttle her; `then` once the last is settled.
   */
  #askPrize(asked, then) {
    const q = asked.shift();
    if (!q) {
      this.#closeSheet();
      this.#afterPrize();
      then();
      return;
    }
    const { prize, captor } = q;
    const who = q.admiral ? `${q.admiral}: the` : 'The';
    const why = { hands: 'Too few hands to work her: scuttle her?' }[q.why];
    const step = q.canSplit && !q.why;
    const n = step ? Math.max(q.min, Math.min(q.max, q.aboard || Math.ceil((q.min + q.max) / 2))) : q.aboard;
    const next = () => {
      this.#afterPrize();
      this.#askPrize(asked, then);
    };
    this.#openSheet([captor, prize], {
      question: `${who} ${q.name} is yours. ${why ?? (prize.fort ? 'Hold it, or spike its guns?' : 'Sail her, or scuttle her?')}`,
      counts: (k) => [q.home + q.aboard - k, k + q.others],
      n, min: q.min, max: q.max, step,
      note: () => (step || q.why ? '' : prize.fort ? 'Your men stay in it, whichever you choose, till you send them on.' : 'Her prize crew are the hands aboard her now.'),
      buttons: [
        { label: prize.fort ? '🔨 Spike it' : '🔥 Scuttle', cls: 'alt', act: (k) => { q.scuttle(k); next(); } },
        { label: prize.fort ? '🚩 Hold it' : '⛵ Sail her', disabled: !!q.why, act: (k) => { q.sail(k); next(); } },
      ],
    });
  }

  /** Prizes sailed or scuttled: tell of them on the map and put the ships on show on the cards. */
  #afterPrize() {
    this.#handleEvents(this.combat.takeEvents());
    this.#showNames();
    this.idle = Infinity;
  }

  /** The planning proper, once any prizes are decided: the computer's orders, then each captain's. */
  #planTurn() {
    // A side that scuttled the last ship it held is out of the fight.
    if (this.#inTheFight().size < 2) {
      this.#endTurn();
      return;
    }
    this.phase = 'planning';
    // The neutrals go about their business, whoever is playing, knowing no more of the others' plans than they show.
    for (const n of this.ships) {
      if (n.neutral && n.alive) n.command = planEnemyMove(n, null, { ships: this.ships, planned: new Set(), boats: this.combat.boarding.boats, island: this.island });
    }
    if (this.mode === 'one') {
      // The enemy plans first, in secret, from the same information you have: each of his
      // ships in turn, each knowing where the ones before her mean to go.
      const planned = new Set();
      for (const e of this.fleetOf('enemy')) {
        if (!e.alive) {
          planTransfers(e, this.ships, this.combat.boarding); // struck, she can still send her people off to a friend
          continue;
        }
        e.command = planEnemyMove(e, null, { ships: this.ships, planned, boats: this.combat.boarding.boats, island: this.island });
        planTransfers(e, this.ships, this.combat.boarding);
        planned.add(e);
        // The same as the player: no order to board or strike unless she's already in a grapple.
        if (!this.#grappled(e)) {
          e.orders.board = false;
          e.orders.surrender = false;
        }
        // Before the first move, either shot can be loaded at no cost.
        if (this.turn === 1) for (const side of SIDES) e.board.rearm(side);
        // Announce a change of shot on either of the enemy's batteries.
        this.#announceAmmo(e, this.enemyAmmo.get(e));
        this.enemyAmmo.set(e, { ...e.ammo });
      }
      this.#startCaptain('player');
      return;
    }
    // Two captains, one screen: each gives his orders in turn without seeing the
    // other's. The English captain always goes first, so both know whose turn it is.
    // A captain whose ships are all lost, with his boarders fighting on aboard the enemy,
    // has no orders to give: only the other plans.
    this.turnStart = new Map(this.ships.map((s) => [s, this.#snapshot(s)]));
    // The fleets as they stood, so the next captain sees none formed or broken up this turn.
    this.linesAtStart = { player: this.lines.player.map((l) => l.clone()), enemy: this.lines.enemy.map((l) => l.clone()) };
    this.linePlans = {};
    this.plans = new Map();
    const captains = ['player', 'enemy'].filter((t) => this.fleetOf(t).some((s) => s.alive));
    this.planQueue = captains.slice(1);
    this.#startCaptain(captains[0] ?? 'player');
  }

  /** In a grapple: lashed to an enemy, or to a consort who is (or to one she has hold of), enemy boarders on her deck, or her own boarders away on another. */
  #grappled(ship) {
    if (!ship.alive) return false;
    const enemys = (l) => !(l.a.alive && l.b.alive && l.a.side === l.b.side);
    if (matesOf(ship).some((s) => this.combat.boarding.linksOf(s).some(enemys))) return true;
    if (ship.board.onDeck().some((c) => c.alive && c.team !== ship.team)) return true;
    return ship.board.crew.some((c) => c.alive && !c.prisoner && !c.raft && c.aboard);
  }

  /** A ship's shot, guns and crew orders as they stand, so a captain's choices can be hidden and put back. */
  #snapshot(ship) {
    return {
      ammo: { ...ship.ammo },
      guns: ship.board.guns.map((g) => ({ loaded: g.loaded, progress: g.progress, waited: g.waited })),
      duties: [...ship.board.duties],
      ending: endingOf(ship),
      transfers: [...ship.orders.transfers],
      heave: [...ship.orders.heave],
      anchor: ship.orders.anchor,
      robot: ship.robot,
    };
  }

  #restore(ship, snap) {
    Object.assign(ship.ammo, snap.ammo);
    ship.board.duties = [...snap.duties];
    for (const way of ENDINGS) ship.orders[way] = way === snap.ending;
    ship.orders.transfers = [...snap.transfers];
    ship.orders.heave = [...snap.heave];
    ship.orders.anchor = snap.anchor;
    ship.robot = snap.robot;
    ship.board.guns.forEach((g, i) => {
      g.loaded = snap.guns[i].loaded;
      g.progress = snap.guns[i].progress;
      g.waited = snap.guns[i].waited;
    });
  }

  /** Pop-ups over a ship for each battery whose shot has changed since `before`. */
  #announceAmmo(ship, before) {
    const at = this.#project(ship.x, 0, ship.y);
    let line = 0;
    for (const side of ship.board.batteries) {
      if (ship.ammo[side] === before[side]) continue;
      const name = { port: 'Port', starboard: 'Starboard', bow: 'Bow guns' }[side];
      this.ui.popup(`${name}: ${AMMO[ship.ammo[side]].name.toLowerCase()}!`, at.x, at.y - 50 - 30 * line++, 'sails');
    }
  }

  /**
   * Lay the glass on the ship in hand for the captain of `team`, as his turn begins: as closely as he had it when he
   * ended his last, and following her if it followed a ship then. On his first turn, as close as shows the fight.
   */
  #layGlass(team) {
    this.picked = this.planner;
    const look = this.looks[team];
    if (!look) this.#frameCamera(true);
    this.rig.layOn(this.planner, look?.zoom ?? this.rig.zoom, look?.follow);
    this.#showFollow();
    this.#frameCamera(true);
    this.#refreshPlan(); // her ring drawn to the new scale
  }

  /**
   * Hand the helm to `team`'s admiral: plot each of his ships' courses and
   * give their orders, one ship at a time (the one chosen: tap another to
   * take her in hand). Every ship sails when he's done.
   */
  #startCaptain(team) {
    const two = this.mode === 'two';
    this.picking = null;
    this.#closeSheet();
    this.planTeam = team;
    if (two) this.rig.resetLook(); // the last captain's look about is no guide to the next
    const fleet = this.fleetOf(team).filter((s) => s.alive);
    for (const o of this.overlays.values()) o.visible = false;
    if (!fleet.length) {
      // His ships are gone, but his boarders still fight aboard the enemy: nothing to
      // plot, only the turn to watch.
      this.planner = this.fleetOf(team)[0] ?? this.squadron(team)[0];
      this.#frameCamera(true);
      this.ui.setGo({ enabled: true, label: 'Fight On', progress: 0 });
      this.ui.setActiveCard(null);
      this.ui.setStage(two ? 'watch' : null);
      return;
    }
    // Default plan: hold the current speed and keep the same rudder (a fleet following its
    // flagship). Aground, she lies fast till he orders her off. Orders to fire as she bears stand until her captain cancels them.
    for (const ship of fleet) {
      ship.command = ship.ground ? commandFromUV(0, 0, ship) : commandFromUV(holdSpeedU(ship), ship.command.v ?? 0, ship);
      const o = this.overlays.get(ship);
      o.setStart(ship, this.#foesOf(ship));
      o.visible = true;
    }
    const keep = this.selected[team];
    // Of two captains, each begins with his first ship in hand (the first not left to her captain).
    const first = two ? fleet.find((s) => !s.robot) : keep?.alive && keep.team === team ? keep : null;
    this.#take(first ?? fleet[0], false);
    if (two) this.#layGlass(team);
    else this.#frameCamera(!this.running);
    if (two) this.ui.setGo({ enabled: true, label: this.planQueue.length ? 'Hand Over' : 'Set Sail', progress: 0 });
    else if (!this.running) this.#offerSail();
    this.ui.setActiveCard(two ? team : null);
    this.ui.setStage(two ? team : null);
    if (two) {
      this.curtain = true;
      const ship = this.planner;
      this.ui.showHandover(
        { team, admiral: this.admiral(ship), ship: ship.name, fleet: fleet.length, other: this.admiralOf(team === 'player' ? 'enemy' : 'player'), turn: this.turn, intro: false },
        () => this.#ready(),
      );
    }
  }

  /**
   * The weather gauge in the turn box: the player's side's share of the
   * battle's strength (`balance`), and the same in words for its label.
   */
  #gauge() {
    const share = balance(this.ships.filter((s) => !s.ally));
    const pct = Math.round(share * 100);
    const lead = pct > 50 ? 'player' : 'enemy';
    const holds = this.mode === 'two' ? `${this.admiralOf(lead)} holds` : lead === 'player' ? 'You hold' : 'The enemy holds';
    this.ui.setMeter(share, pct === 50 ? 'The battle hangs even' : `${holds} ${Math.max(pct, 100 - pct)}% of the battle's strength`);
  }

  /** Take `ship` in hand: the plot, the buttons and her condition are hers until another is chosen. */
  #take(ship, refit = true) {
    this.picking = null;
    const was = this.planner;
    this.planner = ship;
    this.selected[ship.team] = ship;
    this.#refreshPlan();
    if (was && was !== ship && this.overlays.get(was)?.visible) this.#plotFor(was);
    this.#showNames();
    if (refit && this.deck.isOpen) this.deck.show(ship.team);
  }

  /** Draw a ship's plotted course and ghost while another is in hand. */
  #plotFor(ship) {
    this.overlays.get(ship).setPlan(ship.pose, ship.command, { worldPerPx: this.rig.worldPerPixel(), range: this.#ranges(ship), land: this.island });
    this.overlays.get(ship).setOrders({ port: null, starboard: null });
  }

  /** The next of her consorts still fighting (N). */
  #nextShip() {
    if ((this.phase !== 'planning' && this.phase !== 'deploy') || this.curtain || !this.planner) return;
    const fleet = this.fleetOf(this.planner.team).filter((s) => s.alive);
    if (fleet.length < 2) return;
    const next = fleet[(fleet.indexOf(this.planner) + 1) % fleet.length];
    this.#takeOne(next);
    this.#choose(next);
  }

  /** Take one of the captain's own ships in hand: to plot her course, or while deploying to place her. */
  #takeOne(ship) {
    if (this.phase === 'planning') {
      this.#take(ship);
      return;
    }
    this.planner = ship;
    this.selected[ship.team] = ship;
    this.#showNames();
    if (this.deck.isOpen) this.deck.show(ship.team);
    this.idle = Infinity;
  }

  /**
   * Whether `ship` is one the planning captain still has orders for: his, and fighting, or struck with people left aboard
   * her, whom he may yet send off to a friend.
   */
  #commands(ship) {
    return ship.team === this.planTeam && !ship.allied && (ship.alive || (ship.surrendered && ship.board.crewAlive > 0));
  }

  /** Whether a ship is hidden from the captain at the screen (the enemy's, while he deploys). */
  #unseen(ship) {
    return !!this.views[this.ships.indexOf(ship)]?.hidden;
  }

  /**
   * A tap on the map over a ship: while planning, one of the admiral's own
   * ships is taken in hand; any ship tapped is put on show on her side's card.
   * Returns true if a ship was tapped.
   */
  #tapShip(px, py) {
    if (this.phase === 'title' || this.curtain) return false;
    const w = this.rig.toWorld(px, py);
    if (!w) return false;
    const reach = Math.max(10, 24 * this.rig.worldPerPixel());
    if (this.sheetOf) return this.phase === 'planning'; // the sheet is up: the map waits
    if (this.picking) {
      // Choosing where to send hands, throw a line or aim the guns: the ship whose hull he taps, or the nearest within a
      // finger's breadth; the open sea puts it off. A tap on the deck of one who won't do (the ship in hand, say) is let
      // pass: it's never taken for her neighbour.
      const { targets } = this.picking;
      const finger = Math.max(3, 24 * this.rig.worldPerPixel());
      let to = null;
      let near = finger;
      this.ships.forEach((s, i) => {
        if (this.views[i]?.gone || this.#unseen(s)) return;
        const { d } = nearestOnHull(s, w.x, w.y);
        if (d < near && (d === 0 || targets.includes(s))) { near = d; to = s; }
      });
      if (to && !targets.includes(to)) {
        const { from } = this.picking;
        const why = this.picking.tow ? this.#consorts(from).includes(to) && this.#noTow(from, to) : this.picking.grapple && to !== from && steepTo(from, to) && 'Too high for irons: land men to storm it';
        if (why) this.ui.notice(why, px, Math.max(170, py - 50), 'word'); // (clear of the words at the top)
        return true;
      }
      if (to && this.picking.mark) this.#mark(to);
      else if (to && this.picking.grapple) this.#orderGrapple(this.picking.from, to);
      else if (to && this.picking.tow) this.#orderTow(this.picking.from, to);
      else if (to && this.picking.boat) this.#openRedirect(this.picking.boat, to);
      else if (to) this.#openTransfer(this.picking.from, to);
      else this.#stopPicking();
      return true;
    }
    // One of his own boats under way: what she's about, and the order to send her elsewhere.
    const boat = this.phase === 'planning' ? this.#boatAt(w) : null;
    if (boat) {
      this.#openBoat(boat);
      return true;
    }
    let hit = null;
    let best = Infinity;
    for (const s of this.ships) {
      if (this.views[this.ships.indexOf(s)]?.gone || this.#unseen(s)) continue;
      const d = Math.hypot(s.x - w.x, s.y - w.y);
      if (d < Math.max(s.fort ? s.plan.radius : 19, this.rig.charting ? CHART_TAP * this.rig.worldPerPixel() : 0) && d < best) { best = d; hit = s; }
    }
    // Over the open sea near a ghost of one of his own ships: that ship. (On the chart only the ghost of the ship in hand is shown.)
    if (!hit && this.phase === 'planning' && !this.rig.charting) {
      for (const [s, o] of this.overlays) {
        if (!o.visible || !o.endPose || s.team !== this.planTeam) continue;
        const d = Math.hypot(o.endPose.x - w.x, o.endPose.y - w.y);
        if (d < reach && d < best) { best = d; hit = s; }
      }
    }
    // A raft: the same as a tap on the ship its people came off, her condition opened to show how many they are.
    if (!hit) {
      const near = (r) => Math.hypot(r.x - w.x, r.y - w.y);
      const raft = this.combat.boarding.rafts.filter((r) => r.from && near(r) < reach).sort((p, q) => near(p) - near(q))[0];
      if (raft) {
        const { from } = raft;
        this.selected[this.#shownWith(from)] = from;
        this.#showNames();
        this.deck.show(this.#shownWith(from));
        this.idle = Infinity;
        return true;
      }
    }
    if (!hit) return false;
    if (this.phase === 'deploy' && hit.team === this.planTeam && !hit.allied) {
      this.#takeOne(hit);
    } else if (this.phase === 'planning' && hit === this.planner) {
      // Her own hull: a tap there plots as on open sea, unless the telescope follows another ship: then it swings to her.
      if (!this.rig.follow || this.rig.follow === hit) return false;
    } else if (this.phase === 'planning' && this.#commands(hit)) {
      this.#take(hit);
    } else {
      // A neutral, or an ally, has no card to show her on: a word over her, and her condition at a second tap.
      if (this.#shownWith(hit) === 'neutral' && !this.deck.isOpen) {
        if (this.picked === hit) this.deck.show('neutral');
        else {
          const at = this.#project(hit.x, 0, hit.y);
          const n = hit.board.onDeck().filter((c) => c.alive && !c.prisoner).length;
          this.ui.notice(`${hit.name}: ${hit.allied ? 'an ally, a' : 'neutral'} ${classOf(hit).toLowerCase()}, ${n} hand${n === 1 ? '' : 's'}`, at.x, at.y - 40, 'word');
        }
      }
      this.selected[this.#shownWith(hit)] = hit;
      this.#showNames();
      // A second tap on her puts her arcs away again.
      if (hit === this.picked && this.#shownWith(hit) !== 'neutral') {
        this.picked = null;
        this.idle = Infinity;
        return true;
      }
    }
    this.#choose(hit);
    this.idle = Infinity;
    return true;
  }

  /**
   * A ship's tab on her side's card: the ship on show opens or closes her
   * condition panel; another is put on show (taken in hand, if she's one of
   * the planning captain's own), and the panel, if open, turns to her.
   */
  #tabShip(ship) {
    if (!ship || this.phase === 'title' || this.curtain) return;
    const team = ship.team;
    if (ship === this.#featured(team)) {
      this.deck.toggle(team);
    } else {
      if ((this.phase === 'planning' || this.phase === 'deploy') && this.#commands(ship)) this.#takeOne(ship);
      else this.selected[team] = ship;
      this.#showNames();
      // One gone down has only her condition left to show: she's not there to be chosen, or followed by the glass.
      const gone = this.views[this.ships.indexOf(ship)]?.gone;
      if (this.deck.isOpen || gone) this.deck.show(team);
      if (!gone) this.#choose(ship);
    }
    this.#refit();
    this.idle = Infinity;
  }

  /** Every ship of a side's that can be put on show, in the order of its card's tabs. */
  #showable(team) {
    const tabs = this.tabShips[team];
    return (tabs.length ? tabs : team === 'neutral' ? this.ships.filter((s) => !s.awaited && this.#shownWith(s) === team) : [this.#featured(team)]).filter((s) => s && !this.#unseen(s) && !this.#lost(s));
  }

  /**
   * The condition panel's arrows: on to the next ship (`by` 1) or back to the one before (-1), round and round the
   * ships of the side now on show. She's chosen as by her tab (taken in hand, if she's one of the planning captain's own), but the
   * glass stays where it is.
   */
  #stepShip(by) {
    if (this.phase === 'title' || this.curtain) return;
    const list = this.#showable(this.deck.team);
    if (list.length < 2) return;
    const at = list.indexOf(this.#featured(this.deck.team));
    const ship = list[at < 0 ? (by > 0 ? 0 : list.length - 1) : (at + by + list.length) % list.length];
    if ((this.phase === 'planning' || this.phase === 'deploy') && this.#commands(ship) && !this.sheetOf) this.#takeOne(ship);
    else this.selected[this.#shownWith(ship)] = ship;
    this.picked = ship;
    this.ui.setSheetZoom(null);
    this.#showNames();
    this.deck.show(this.#shownWith(ship));
    this.idle = Infinity;
  }

  /** The captain at the screen has taken the helm: lift the handover screen. */
  #ready() {
    if (!this.curtain) return;
    this.curtain = false;
    this.ui.hideHandover();
    this.#refit();
  }

  endPlanning() {
    if (this.phase !== 'planning' || this.curtain) return;
    this.ui.setVerdict(null); // (what he's here for: he knows)
    this.speaker.hush();
    this.audio.unlock();
    this.input.cancel();
    this.picking = null;
    this.#closeSheet();
    if (this.mode === 'two') this.looks[this.planTeam] = { zoom: this.rig.zoom, follow: !!this.rig.follow };
    this.rig.release();
    this.ui.toggleOrderSet(false);
    if (!this.running || !this.simTime) this.deck.close(); // the ships sail, or the next captain takes the helm, with a clear sea
    // His fleets follow their flagships, and the captains of ships left to them give theirs, knowing his.
    if (this.planTeam && this.fleetOf(this.planTeam).some((s) => s.alive)) {
      this.#planLines(this.planTeam);
      this.#robotOrders(this.planTeam);
    }
    if (this.mode === 'two') {
      // Put his choice of shot, crew orders, ships left to their captains, fleets and any order to strike aside and
      // show his ships as they were, so the next captain can't read them off them; it's all applied as they sail.
      for (const p of this.fleetOf(this.planTeam)) {
        if (!p.alive && !p.surrendered) continue;
        this.plans.set(p, { ammo: { ...p.ammo }, duties: [...p.board.duties], ending: endingOf(p), transfers: [...p.orders.transfers], heave: [...p.orders.heave], anchor: p.orders.anchor, robot: p.robot, pressing: p.pressing });
        if (this.planQueue.length) {
          this.#restore(p, this.turnStart.get(p));
          p.pressing = false; // nor which ships crowd on sail to take their stations
        }
      }
      this.linePlans[this.planTeam] = this.lines[this.planTeam];
      if (this.planQueue.length) {
        this.lines[this.planTeam] = this.linesAtStart[this.planTeam].map((l) => l.clone());
        this.#startCaptain(this.planQueue.shift());
        return;
      }
      Object.assign(this.lines, this.linePlans);
      for (const [ship, plan] of this.plans) {
        const before = this.turnStart.get(ship);
        Object.assign(ship.ammo, plan.ammo);
        ship.board.duties = plan.duties;
        for (const way of ENDINGS) ship.orders[way] = way === plan.ending;
        ship.orders.transfers = plan.transfers;
        ship.orders.heave = plan.heave;
        ship.orders.anchor = plan.anchor;
        ship.robot = plan.robot;
        ship.pressing = plan.pressing;
        if (this.turn === 1) for (const side of ship.board.batteries) if (plan.ammo[side] !== before.ammo[side]) ship.board.rearm(side);
        this.#announceAmmo(ship, before.ammo);
      }
      // Reveal both captains' courses as the ships sail.
      for (const ship of this.ships) {
        const o = this.overlays.get(ship);
        if (ship.alive) this.#plotFor(ship);
        o.setReveal(true);
        o.visible = ship.alive && !ship.neutral;
      }
      document.body.classList.add('watching');
      this.ui.setActiveCard(null);
      this.ui.setStage('watch');
    } else {
      for (const o of this.overlays.values()) {
        o.visible = false;
        o.setOrders({ port: null, starboard: null });
      }
    }
    // Boats sent on to another ship turn for her as the ships sail.
    for (const boat of this.combat.boarding.boats) {
      if (boat.orders.to) boat.retarget = boat.orders.to;
      boat.orders.to = null;
    }
    this.phase = 'executing';
    this.simTime = 0;
    this.acc = 0;
    for (const s of this.ships) s.beginTurn();
    this.waterMarks = new Map(this.ships.map((s) => [s, s.board.water]));
    this.tallies = new Map(this.ships.map((s) => [s, { killed: 0, guns: 0, holes: 0, sails: s.board.sailFrac }]));
    this.#showSailing();
  }

  /** The big button while the ships sail: how far through the turn they are, and, with the speed button at >>, the way into or out of sailing on. */
  #showSailing() {
    const progress = Math.min(1, this.simTime / TURN_TIME);
    if (this.runOn) this.ui.setGo({ enabled: true, label: this.running ? 'Turn-based Sailing' : 'Continuous Sailing', progress });
    else this.ui.setGo({ enabled: false, label: 'Sailing', progress, sailing: true });
  }

  /**
   * Which side holds `ship` now: her own while she fights, her captor's once
   * she's carried by boarders, nobody's while she goes down or once she has
   * struck with no enemy aboard.
   */
  #holder(ship) {
    return ship.side;
  }

  /**
   * The sides still in the fight: each holding a ship afloat, or with men
   * fighting on aboard one held by the enemy (boarders whose own ship has gone
   * down under them). It's not over until only one side, or none, is left. A battery with nobody in it keeps nobody in the fight, but men on their way from one to another do.
   */
  #inTheFight() {
    const sides = new Set(this.combat.boarding.ops.filter((o) => o.men.some((c) => c.alive && c.afoot)).map((o) => o.team));
    if (this.staged?.awaited) sides.add('enemy'); // (more of them are on their way)
    for (const ship of this.ships) {
      const held = this.#holder(ship);
      if (ship.neutral) continue; // no part of it, whatever becomes of her
      if (ship.ally && held === ship.origin) continue; // (his allies ashore don't fight his battle for him once he's gone)
      if (held && !(ship.fort && ship.alive && !ship.board.crewAlive)) sides.add(held);
      if (ship.sinking || ship.escaped) continue;
      for (const o of this.ships) {
        for (const c of o.board.crew) {
          if (c.alive && !c.prisoner && !c.raft && c.aboard === ship.board && c.team !== held) sides.add(c.team);
        }
      }
    }
    return sides;
  }

  /** Whether it's all over: only one side, or none, is left in the fight, or a battle of the campaign has been won by its goal, whoever else is still about. */
  get #decided() {
    return this.#goal(goalMet) || this.#goal(goalMissed) || this.#inTheFight().size < 2;
  }

  /** Ask of the battle's goal, if it has one: `ask` is one of `staged.js`'s, and is told how things stand. */
  #goal(ask) {
    return !!this.terms.goal && ask(this.terms.goal, this.ships, this.combat.way, !!this.staged?.fetched);
  }

  /** The side that won, once the fight is over: the one still holding a ship (null if neither does), or he, if he's done what he came for. */
  #victor() {
    if (this.#goal(goalMet)) return 'player';
    if (this.#goal(goalMissed) && this.#inTheFight().size > 1) return 'enemy'; // (he's away, and nothing to show for it)
    return [...this.#inTheFight()][0] ?? null;
  }

  #endTurn() {
    this.#tellTurn();
    this.ui.toggleOrderSet(false); // (he may have had them out to look at as they sailed)
    // Ships come up close to their stations in a fleet are laid in them.
    for (const team of ['player', 'enemy']) for (const line of this.lines[team]) line.snap(this.ships);
    if (this.staged?.sent() === 'passed') this.#say(PASSED); // (whoever he came to fetch)
    if (this.#decided) {
      // The battle is decided, but the report waits: the ships heave to as at
      // the end of any turn, the loser goes down or hauls down her flag, and the
      // captains can look over the carnage, open either ship's condition and zoom
      // in on her deck, for as long as they like. The big button (Results)
      // brings up the battle report.
      this.phase = 'ending';
      this.#stopRunning();
      this.goGuard = this.time + 1; // a stray tap as the button changes shouldn't skip it
      this.#reckonUp(); // the place is his, or isn't, at once, whether or not he stays for the report
      this.ui.setGo({ enabled: true, label: 'Results', progress: 0 });
      this.#sayVerdict();
      this.ui.setActiveCard(null);
      this.ui.setStage(this.mode === 'two' ? 'review' : null);
      // Away with the one they all came for, there's cheering to be done before anything's reckoned up.
      if (this.staged?.fetched && this.#goal(goalMet)) this.#scene(this.#cheered, CHEERS, null, true);
      return;
    }
    if (this.mode === 'two') {
      // Heave to between turns so both captains can look over the damage, open
      // either ship's deck plan and change the view, before the next orders.
      this.phase = 'review';
      this.goGuard = this.time + 0.6; // a stray tap as the button changes shouldn't skip it
      this.ui.setStage('review');
      this.ui.setGo({ enabled: true, label: 'Next Turn', progress: 0 });
      return;
    }
    this.turn++;
    this.beginPlanning();
  }

  /** The ship to look at while they cheer: the one who has him, or if she's off the map, any that isn't. */
  get #cheered() {
    const { fetched } = this.staged;
    return fetched.escaped ? this.fleetOf('player').find((s) => !s.fort && !s.escaped && !s.sinking) ?? fetched : fetched;
  }

  /** What wins a battle of the campaign, if it isn't beating them all, where the verdict will be: only as his orders are given. */
  #sayGoal() {
    if (this.bout && this.terms.goal) this.ui.setVerdict(goalWords(this.terms.goal, WayOut.words(this.terms.out), this.phase === 'deploy' ? 'open' : this.#goal(goalState)), 'goal');
  }

  /**
   * The verdict under the gauge once the fight is over: Victory! or Defeat
   * against the computer; in a two-player game, who won, since both captains
   * are reading the one screen.
   */
  #sayVerdict() {
    const victor = this.#victor();
    if (this.bout?.ended === 'away') this.ui.setVerdict('Got clear', 'draw');
    else if (!victor) this.ui.setVerdict('No victor', 'draw');
    else if (this.mode === 'two') this.ui.setVerdict(`${this.admiralOf(victor)} wins!`, 'win');
    else if (victor === 'player') this.ui.setVerdict('Victory!', 'win');
    else this.ui.setVerdict('Defeat', 'loss');
  }

  /**
   * What became of a ship, in a few words: 'sunk', 'carried', 'struck',
   * 'sailed' (taken, and sailing for her captor), 'escaped', or null if she's
   * still fighting for her own side.
   */
  #fateOf(s) {
    if (s.exploded) return 'exploded';
    if (s.sinking) return 'sunk';
    if (s.escaped) return 'escaped';
    if (s.captured) return 'carried';
    if (s.struck) return 'struck';
    if (s.team !== s.origin) return s.origin === 'neutral' ? null : 'sailed';
    return null;
  }

  /** Taken by the enemy: carried by his boarders, or sailing under his colours. */
  #taken(s) {
    return !s.sinking && (s.captured || (s.team !== s.origin && s.origin !== 'neutral'));
  }

  /** The battle report: who won, the crews' losses, the score, and what's to be done with any prize. */
  #finish() {
    this.phase = 'over';
    this.ui.setGo({ enabled: false, label: 'Battle over', progress: 1 });
    // The winner is whoever still holds a ship, even if her own went down under her boarders.
    const victor = this.#victor();
    if (this.mode === 'two' && victor) this.score[victor]++;
    this.#keepPrizes(victor);
    for (const s of this.ships) if (!s.sinking && !s.exploded) s.board.tendFallen(s.side ?? victor);
    this.#reckonUp(); // (again, for those brought round)
    this.ui.showResult(this.#report(victor), () => (this.trial ? this.#menu(true) : this.start()), () => this.#menu());
  }

  /**
   * All the report shows (`report.js`): the verdict; each side's ships as they ended, whose hands are aboard them
   * and how many; the two sides weighed against each other; and the men of either side who brought down the most.
   */
  #report(victor) {
    const men = this.ships.flatMap((s) => s.board.crew);
    // All who sailed for a side, the living and the lost (and any neutrals who came over to it).
    const sailed = (team) => men.filter((c) => c.team === team).length;
    // Each man counted by his own side, wherever he ended up (sailing a prize, say).
    // (Those on a raft or in a boat have come through it too.)
    const left = (team) => men.filter((c) => c.team === team && c.alive && !c.prisoner).length;
    const kills = (team) => men.reduce((n, c) => n + (c.team === team ? c.kills ?? 0 : 0), 0);
    const words = { sunk: 'Sunk', exploded: 'Blown up', carried: 'Prize', sailed: 'Prize', struck: 'Struck', escaped: 'Escaped' };
    const side = (team) => ({
      admiral: this.admiralOf(team),
      face: men.find((c) => c.admiral && c.team === team) ?? null,
      // Those he brought, and any neutral who came over to him.
      ships: this.ships.filter((s) => s.origin === team || (s.origin === 'neutral' && s.team === team)).map((ship) => {
        const holder = ship.side ?? ship.origin;
        // Gone down, those of her people who came through it, on a raft or in a boat.
        const saved = () => ship.board.crew.filter((c) => c.alive && c.team === holder && c.raft).length;
        return {
          ship, name: ship.name, art: this.views[this.ships.indexOf(ship)].art,
          fate: words[this.#fateOf(ship)] ?? '', lost: ship.sinking, holder,
          hands: ship.sinking || ship.exploded ? saved() : ship.board.onDeck().filter((c) => c.alive && c.team === holder && !c.prisoner && !c.raft).length,
          of: ship.complement,
        };
      }),
    });
    // Those who did most, however little that was: a man brought round counts as much as an enemy felled, and equals
    // go by name. Neutrals who joined neither side are left out.
    const did = (c) => c.kills + c.revived;
    const heroes = men.filter((c) => c.team !== 'neutral').sort((a, b) => did(b) - did(a) || b.kills - a.kills || a.name.localeCompare(b.name)).slice(0, HEROES);
    const score = this.mode === 'two' ? ` · Score ${this.score.player}–${this.score.enemy}` : '';
    return {
      ...this.#verdict(victor),
      ...this.#afterwards(victor),
      note: `${this.turn} turn${this.turn === 1 ? '' : 's'}${this.#chartLine()}${score}`,
      sides: { player: side('player'), enemy: side('enemy') },
      bars: [
        ['Sailors in fleet', sailed('player'), sailed('enemy')],
        ['Sailors left', left('player'), left('enemy')],
        ['Enemies felled', kills('player'), kills('enemy')],
        ['Guns knocked out', this.dismounted.enemy, this.dismounted.player],
      ],
      men: heroes.map((c) => ({ man: c, team: c.team, name: c.name, ship: c.home.name, legs: legsOf(c), revived: c.revived, kills: c.kills, battles: c.battles, dead: !c.alive })),
    };
  }

  /** What the report's buttons say, if they're not the usual (`report.js`): in a campaign, a place won is left for the next, and one lost may be tried again; and a challenge may be fought again as often as he likes, from his cards. */
  #afterwards(victor) {
    if (!this.bout) return {};
    if (this.trial) return { again: 'Fight Again', menu: 'Challenges' };
    return { again: null, menu: this.bout.ended === 'won' ? 'Sail On' : 'Campaign Map' };
  }

  /** The land's chart code for the report, to fight the battle again by it (nothing on the open sea). */
  #chartLine() {
    if (!this.chart) return '';
    if (this.bout) return ` · ${PLACES[this.bout.place].name}`; // (its number would lay the same land, but not the zones about it)
    return ` · ${LANDS[this.chart.map][0]} chart ${spell(this.chartNumber)}`;
  }

  /** What the battle's map has cost this device: milliseconds to work out and to paint, whether it's all painted yet, and megabytes held. Null with no land. */
  get #mapCost() {
    return this.land && { worked: this.chart.took, ...this.land.cost };
  }

  /** The one number the battle's map goes by, his changes to it and all (atlas.js), or null on the open sea. */
  get chartNumber() {
    return this.chart && writeChart(this.chart);
  }

  /** The report's title: who won, and in a duel lost to the computer how, and the class that colours it. */
  #verdict(victor) {
    const p = this.player;
    if (this.bout?.ended === 'away') return { title: 'Got Clear', cls: 'draw' };
    if (!victor) return { title: this.#duel ? 'Both Ships Lost' : 'All Ships Lost', cls: 'draw' };
    if (this.mode === 'two') return { title: `${this.admiralOf(victor)} Wins!`, cls: victor === 'player' ? 'p1' : 'p2' };
    if (victor === 'player') return { title: 'Victory!', cls: 'win' };
    const title = !this.#duel ? 'Defeat' : this.#taken(p) ? 'Taken!' : p.escaped ? 'Escaped' : p.struck ? 'Defeat' : 'Sunk!';
    return { title, cls: 'lose' };
  }

  /**
   * Ships taken, not sunk, when the battle ends: the winner keeps them all as
   * prizes, with half his captor's hands aboard each (his choice to sail or
   * scuttle a prize comes while the fight goes on, not after it). A ship that
   * struck to nobody is the prize of the winner's nearest ship.
   */
  #keepPrizes(victor) {
    if (!victor) return;
    const b = this.combat.boarding;
    for (const lost of this.ships) {
      if (lost.sinking || !lost.struck || lost.neutral || lost.team === victor) continue;
      if (lost.captured && lost.side !== victor) continue;
      let won = lost.captured ? lost.capturedBy : null;
      if (!won) {
        const mine = this.fleetOf(victor).filter((s) => s.alive);
        mine.sort((p, q) => Math.hypot(p.x - lost.x, p.y - lost.y) - Math.hypot(q.x - lost.x, q.y - lost.y));
        won = mine[0] ?? this.fleetOf(victor)[0] ?? this.squadron(victor)[0];
      }
      if (!won) continue;
      const hands = won.board.crew.filter((c) => c.alive && !c.prisoner && !c.raft && c !== won.board.captain && (!c.aboard || c.aboard === lost.board)).length;
      b.setPrizeCrew(lost, won, Math.ceil(hands / 2));
    }
  }

  // --------------------------------------------------------------- planning

  /** The point on the sea under a screen point. */
  #pick(cx, cy) {
    return this.rig.toWorld(cx, cy);
  }

  /** A point on the sea (`h` units above it) on the screen. */
  #project(x, h, y) {
    const p = this.rig.toScreen(x, y);
    p.y -= h * 0.5 * this.rig.scale;
    p.visible = p.x > -50 && p.x < this.viewport.w + 50 && p.y > -50 && p.y < this.viewport.h + 50;
    return p;
  }

  /** The planning captain's boat nearest a point of the sea, within a finger's breadth of it, or null. */
  #boatAt(w) {
    let best = null, near = Math.max(5, 22 * this.rig.worldPerPixel());
    for (const b of this.combat?.boarding.boats ?? []) {
      const d = Math.hypot(b.x - w.x, b.y - w.y);
      if (b.team === this.planTeam && b.alive && d < near) { near = d; best = b; }
    }
    return best;
  }

  /**
   * What is under the pointer: the ghost of the ship in hand, the ghost of
   * another of the admiral's ships (pressing on it takes her in hand), or open sea.
   * A boat of his within the ring, as they are on leaving her, may still be tapped: a press on one that never moves is a tap (`taps`).
   */
  #grab(px, py, world) {
    if (this.phase === 'deploy') return this.#deployGrabAt(px, py, world) ?? (this.planner.posted ? null : { kind: 'sea' }); // (a port's battery stays at its post, so a drag carries the glass)
    if (this.rig.charting) return this.#chartGrab(px, py, world);
    // Only the ghosts of ships whose course is her captain's to plot: a fleet's flagship, a ship sailing alone.
    const ghosts = [...this.overlays].filter(([s, o]) => o.visible && o.endPose && s.alive && s.team === this.planTeam && this.#steerable(s));
    // The ship being plotted first, so her ring wins where two overlap.
    const helm = this.#helmFor(this.planner);
    ghosts.sort(([a], [b]) => (b === helm) - (a === helm));
    for (const [ship, o] of ghosts) {
      const e = o.endPose;
      const c = this.#project(e.x, 0, e.y);
      const r = ship === helm ? o.ringOn(this.rig) + 16 : o.ringOn(this.rig) * 0.7 + 10;
      if (Math.hypot(px - c.x, py - c.y) > r) continue;
      const taps = !!world && !!this.#boatAt(world);
      if (taps && ship !== helm) continue;
      if (world && ship !== helm) this.#take(ship);
      return { kind: 'ghost', taps, offset: world ? { x: e.x - world.x, y: e.y - world.y } : null };
    }
    return { kind: 'sea' };
  }

  /**
   * What's under the pointer on the chart: the ghost of the ship whose course is plotted, the only one shown there. A squadron's
   * marks lie so close together that her ring takes in several, so a press on it that never moves is a tap, to choose one of them.
   */
  #chartGrab(px, py, world) {
    const o = this.overlays.get(this.#helmFor(this.planner));
    if (!o?.visible || !o.endPose) return { kind: 'sea' };
    const e = o.endPose;
    const at = this.rig.toScreen(e.x, e.y);
    if (Math.hypot(px - at.x, py - at.y) > o.ringOn(this.rig) + 16) return { kind: 'sea' };
    return { kind: 'ghost', taps: true, offset: world ? { x: e.x - world.x, y: e.y - world.y } : null };
  }

  /** Plot her course toward `p`: the ship in hand's, or her fleet's flagship's, the fleet following. */
  #dragTo(p) {
    const helm = this.#helmFor(this.planner);
    if (!helm?.alive) return;
    if (helm.orders.anchor) {
      const at = this.#project(helm.x, 0, helm.y);
      if (this.#throttle('anchored', 2)) this.ui.notice('At anchor: weigh anchor to sail her', at.x, Math.max(130, at.y - 60), 'word');
      return;
    }
    helm.command = commandToward(helm, p.x, p.y);
    this.#refreshPlan();
  }

  /** Give or cancel the order to fire as she bears: one order, for both batteries and her marksmen. */
  toggleFire() {
    if (this.phase !== 'planning' || this.curtain || this.planner.robot) return;
    const p = this.planner;
    const on = !(p.orders.port || p.orders.starboard);
    if (on && !p.alive) return;
    p.orders.port = on;
    p.orders.starboard = on;
    this.#refreshPlan();
  }

  /**
   * The strike button: how is she to be given up? Strike her colours, scuttle
   * her or burn her, one of them, as the ships sail; or belay the order.
   */
  askEnding() {
    const p = this.planner;
    if (this.phase !== 'planning' || this.curtain || !p?.alive || p.robot) return;
    const given = endingOf(p);
    const give = (way) => () => {
      for (const w of ENDINGS) p.orders[w] = w === way;
      this.#closeSheet();
    };
    const held = p.board.prisoners.length;
    if (p.fort) {
      this.#openSheet(null, {
        question: `Give up the ${p.name}?`,
        note: () => (given === 'surrender' ? 'Striking: it gives up the fight as the ships sail.'
          : given ? 'Blowing it up: its people run clear as the ships sail.'
          : `Strike: the enemy may take it. Blow it up: ${p.board.stone ? 'a slow match is laid to the magazine' : 'it’s set alight'}. Its people run clear, out by the back, and in the third turn it goes up with anyone still inside. There’s no going back.`),
        stack: true,
        buttons: [
          { label: '🏳️ Strike colours', cls: 'alt', confirm: () => 'Sure? Strike', act: give('surrender'), disabled: given === 'surrender' },
          { label: '🔥 Blow it up', cls: 'alt', confirm: () => 'Sure? Blow it up', act: give('burn'), disabled: given === 'burn' || p.board.fired || !p.board.powder },
          given ? { label: 'Belay that', act: give(null) } : { label: 'Fight on', act: () => this.#closeSheet() },
        ],
      });
      return;
    }
    const words = {
      surrender: 'Striking: she gives up the fight as she sails.',
      scuttle: p.ground ? 'Scuttling: aground here she only settles, her people still aboard.' : 'Scuttling: her people take to a raft as she sails.',
      burn: 'Burning: her crew set her alight as she sails.',
    };
    this.#openSheet(null, {
      question: `Give up the ${p.name}?`,
      note: () => (given ? words[given]
        : `${p.dogged ? 'A boat’s crew never strike. ' : 'Strike: the enemy may take her. '}Scuttle: ${p.ground ? 'aground here, she only settles, her people still aboard' : `she goes down, her crew${held ? ' and prisoners' : ''} saved on a raft`}. `
          + `Burn: her crew fight on aboard while she burns${p.board.powder ? ', until her magazine blows, most likely in the third turn' : ' and sinks'}.`),
      stack: true,
      buttons: [
        ...(p.dogged ? [] : [{ label: '🏳️ Strike colours', cls: 'alt', confirm: () => 'Sure? Strike', act: give('surrender'), disabled: given === 'surrender' }]),
        { label: '🌊 Scuttle ship', cls: 'alt', confirm: () => 'Sure? Scuttle', act: give('scuttle'), disabled: given === 'scuttle' },
        { label: '🔥 Burn ship', cls: 'alt', confirm: () => 'Sure? Burn', act: give('burn'), disabled: given === 'burn' || p.board.fired || p.settled },
        given ? { label: 'Belay that', act: give(null) } : { label: 'Fight on', act: () => this.#closeSheet() },
      ],
    });
  }

  /** Turn a standing order on or off: grapple, or board (off, her hands stay home and repel), which is only for a ship in a grapple. */
  toggleOrder(key) {
    if (this.phase !== 'planning' || this.curtain || !this.planner.alive || this.planner.robot) return;
    if (key === 'board' && !this.#grappled(this.planner)) return;
    if (key === 'grapple') this.#toggleGrapple(this.planner);
    else this.planner.orders[key] = !this.planner.orders[key];
  }

  /**
   * Drop anchor, or weigh: with the order given the ship in hand (never her fleet) comes to a stop, and lies held at bow and stern till
   * it's taken back, whatever she'd do with her oars or her sails.
   */
  toggleAnchor() {
    const ship = this.planner;
    if (this.phase !== 'planning' || this.curtain || !ship?.alive || ship.robot || ship.fort) return;
    if (this.picking) this.#stopPicking();
    this.#closeSheet();
    ship.orders.anchor = !ship.orders.anchor;
    ship.command = commandFromUV(holdSpeedU(ship), 0, ship);
    this.#refreshPlan();
  }

  /**
   * Grapple: on, she throws her irons at any enemy who comes in reach, and with more than one ship to choose from, friend
   * or enemy, the captain is shown them all, to tap the one he wants instead (a tap anywhere else leaves it at any
   * enemy). Off, she casts off, even from a consort whose order it was.
   */
  #toggleGrapple(ship) {
    if (this.picking) this.#stopPicking();
    this.#closeSheet();
    const held = this.#heldBy(ship);
    if (ship.orders.grapple || held.length) {
      for (const s of [ship, ...held]) Object.assign(s.orders, { grapple: false, grappleTo: null });
      this.#refreshPlan();
      return;
    }
    Object.assign(ship.orders, { grapple: true, grappleTo: null, sparing: false });
    const targets = this.ships.filter((s) => s !== ship && canReceive(s, ship.team) && !steepTo(ship, s) && !this.views[this.ships.indexOf(s)]?.gone); // (a battery that stands high isn't outlined: no irons reach it)
    if (targets.length < 2) return;
    this.deck.close(); // the map in full view, to choose from
    this.picking = { from: ship, targets, grapple: true };
    this.#frameCamera(false);
    this.idle = Infinity;
  }

  /** Her irons are for `to` alone, friend or enemy, from turn to turn. She can't tow a ship she's hauling alongside. */
  #orderGrapple(from, to) {
    Object.assign(from.orders, { grapple: true, grappleTo: to, sparing: false });
    if (from.orders.tow === to) from.orders.tow = null;
    if (to.orders.tow === from) to.orders.tow = null;
    this.#stopPicking();
  }

  /** The consorts whose irons are ordered onto `ship`, and hold her now. */
  #heldBy(ship) {
    return this.fleetOf(ship.team).filter((s) => s !== ship && s.orders.grapple && s.orders.grappleTo === ship && this.combat.boarding.linkOf(s, ship));
  }

  /**
   * Tow: the captain is shown his own ships, to tap the one her hands are to throw a line to (a tap anywhere else puts it
   * off). With one in tow already, or a line ordered to her, he's asked whether to release her. A ship tows one and is
   * towed by one, no more, so it's always plain whose line it is: only the ship towing lets go of it.
   */
  toggleTow() {
    const ship = this.planner;
    if (this.phase !== 'planning' || this.curtain || !ship?.alive || ship.robot) return;
    const was = this.picking?.tow || this.sheetOf?.tow;
    if (this.picking) this.#stopPicking();
    this.#closeSheet();
    if (was || !this.#consorts(ship).length) return;
    this.deck.close();
    if (ship.orders.tow) {
      this.#askRelease(ship, ship.orders.tow);
      return;
    }
    const targets = this.#consorts(ship).filter((s) => !this.#noTow(ship, s));
    if (!targets.length) {
      const tower = this.#towerOf(ship);
      const at = this.#project(ship.x, 0, ship.y);
      this.ui.notice(tower ? `Towed by the ${tower.name}: only she can release her` : 'All your other ships are in tow', at.x, Math.max(130, at.y - 60), 'word');
      return;
    }
    this.picking = { from: ship, targets, tow: true };
    this.#frameCamera(false);
    this.idle = Infinity;
  }

  /** The other ships of her side still fighting: those she might tow (or, for a battery, none; nor is it ever towed). */
  #consorts(ship) {
    return ship.fort ? [] : this.fleetOf(ship.team).filter((s) => s !== ship && s.alive && !s.fort);
  }

  /** The consort who has `ship` in tow, or is ordered to throw her a line; undefined if none. */
  #towerOf(ship) {
    return this.#consorts(ship).find((s) => s.orders.tow === ship);
  }

  /** Why `ship` may not take her consort `to` in tow, in a few words, or null if she may: it's she who tows `ship`, or another has her. */
  #noTow(ship, to) {
    const tower = this.#towerOf(to);
    return to.orders.tow === ship ? `The ${to.name} is towing the ${ship.name}` : tower ? `Already towed by the ${tower.name}` : null;
  }

  /** Is `ship` to let go of `to`? Both are shown, on the sheet and on the map, the ship towing first, so there's no mistaking who's released. */
  #askRelease(ship, to) {
    const across = this.combat.tows.some((t) => t.joins(ship, to));
    this.#openSheet([ship, to], {
      question: `Release the ${to.name}?`,
      counts: () => ['Towing', 'In tow'],
      step: false,
      note: () => (across ? 'The line is cast off as they sail.' : 'No line is across yet: none will be thrown.'),
      buttons: [
        { label: 'Keep her', cls: 'alt', act: () => this.#closeSheet() },
        { label: 'Release', act: () => {
          ship.orders.tow = null;
          this.#closeSheet();
        } },
      ],
    });
    this.sheetOf.tow = true;
    this.#frameCamera(false);
  }

  /** `from`'s hands are to throw a line to `to` as soon as it will reach, and hold it from turn to turn: not one hauled alongside too. */
  #orderTow(from, to) {
    for (const [s, o] of [[from, to], [to, from]]) if (s.orders.grappleTo === o) Object.assign(s.orders, { grapple: false, grappleTo: null });
    from.orders.tow = to;
    this.#stopPicking();
  }

  /** Whether the ship in hand may be given a mark: she has guns, and more than one enemy to choose from, or a neutral, whom they never fire on unmarked. */
  #mayMark(ship) {
    const marks = this.#marksFor(ship);
    return ship.board.guns.length > 0 && (marks.length > 1 || marks.some((s) => s.seemsNeutral));
  }

  /**
   * Target: tap the enemy her guns are to fire on before any other. Pressed with one marked already, they fire at will
   * again; pressed again while choosing, it's put off.
   */
  toggleTarget() {
    const p = this.planner;
    if (this.phase !== 'planning' || this.curtain || !p?.alive || p.robot || !this.#mayMark(p)) return;
    if (this.picking) {
      const was = this.picking.mark;
      this.#stopPicking();
      if (was) return;
    }
    if (p.orders.target) {
      this.#mark(null);
      return;
    }
    this.#closeSheet();
    this.deck.close(); // the map in full view, to choose from
    this.picking = { from: p, targets: this.#marksFor(p), mark: true };
    this.#frameCamera(false);
    this.idle = Infinity;
  }

  /** The guns of the ship in hand, and hers alone, fleet or no, are to take `foe` before any other, or (null) whoever they bear on. */
  #mark(foe) {
    this.planner.orders.target = foe;
    if (this.picking) this.#stopPicking();
    this.idle = Infinity;
  }

  /** Whether he's choosing a ship from the map alone, the courses and arcs cleared away: to grapple, tow, fire on or send hands to; or whether to release one from her tow. */
  get #choosing() {
    return !!this.picking || !!this.sheetOf?.tow;
  }

  /** Whether a tow line will still be held as the ships sail. */
  #keeps(t) {
    return t.a.orders.tow === t.b || t.b.orders.tow === t.a;
  }

  /**
   * What will come of `from`'s order to throw a line (or her `irons`) to `to` this turn, as both courses are plotted, in a few words for the
   * captain (null if they'll be nowhere near each other): how near they come, how fast they pass, and whether her hands
   * have time to get to the rail. `good` if it should go over. (An enemy's orders he can't know: she's reckoned to stand on as she is.)
   */
  #lineOutlook(from, to, irons = false) {
    const idle = from.board.crew.filter((c) => c.alive && !c.prisoner && !c.raft && !c.aboard && ['idle', 'musket', 'grapple'].includes(c.job));
    const step = 0.25, reach = throwOf(from);
    const course = to.team === from.team ? to.command : commandFromUV(holdSpeedU(to), 0, to);
    let near = Infinity;
    let fast = false;
    let late = false; // near and slow enough, but before her hands could be there
    let last = Infinity; // how far apart they end
    let was = null;
    for (let t = 0; t <= TURN_TIME; t += step) {
      const now = [poseAt(from.pose, from.command, t), poseAt(to.pose, course, t)];
      const past = was;
      was = now;
      last = Infinity;
      if (hullsApart(...now, LINE_NOTED)) continue;
      const gap = hullGap(...now);
      last = gap.dist;
      near = Math.min(near, last);
      if (gap.dist > reach || !past) continue;
      const [va, vb] = now.map((p, i) => ({ x: (p.x - past[i].x) / step, y: (p.y - past[i].y) / step }));
      if (Math.hypot(va.x - vb.x, va.y - vb.y) > GRAPPLE.maxRelSpeed) {
        fast = true;
        continue;
      }
      const run = Math.min(...idle.map((c) => Math.hypot(c.x - gap.la.x, c.y - gap.la.y))) - GRAPPLE.toss;
      if (Math.max(0, run) / CREW.runSpeed + GRAPPLE.throwTime <= t) return { text: `${irons ? 'Irons' : 'Line'} will reach`, good: true, near };
      late = true;
    }
    if (near > LINE_NOTED) return null;
    return { text: late ? (last <= reach ? 'Needs another turn' : 'In reach too briefly') : fast ? 'Passing too fast' : `Too far by ${Math.max(1, Math.ceil(near - reach))}`, near };
  }

  /**
   * The enemy or neutral a ship's irons will most likely go to this turn, when her captain has named none for them: one they'll reach, else
   * whoever will come nearest, if she comes near enough to be worth a mark. With what will come of it (`outlook`), or null if
   * there's none, or she's fast to one already.
   */
  #likelyHook(ship) {
    const { boarding } = this.combat;
    if (!ship.orders.grapple || ship.orders.grappleTo || ship.robot) return null;
    const foes = this.ships.filter((o, i) => o.side !== ship.side && canReceive(o, ship.team) && !steepTo(ship, o) && !this.views[i]?.gone);
    if (foes.some((o) => boarding.linkOf(ship, o))) return null;
    let best = null;
    for (const to of foes) {
      if (hullsApart(ship, to, IRONS_NOTED + (ship.stats.maxSpeed + to.stats.maxSpeed) * TURN_TIME)) continue; // past reaching, whatever either does
      const outlook = this.#lineOutlook(ship, to, true);
      if (!outlook || outlook.near > IRONS_NOTED) continue;
      const better = !best || (!!outlook.good !== !!best.outlook.good ? outlook.good : outlook.near < best.outlook.near);
      if (better) best = { to, outlook };
    }
    return best;
  }

  /**
   * Transfer: tap the ship to send hands to (any afloat: one of her own side
   * to join her, one that has struck to take her, an enemy to board her), then
   * choose how many on the sheet. Pressed again while
   * choosing, it's put off. A ship that has struck may send everyone she has, but only to a friend still fighting;
   * a battery's people go to another battery they can walk to, or to any friendly ship with boats aboard to fetch them.
   */
  startTransfer() {
    if (this.phase !== 'planning' || this.curtain || !this.#maySend(this.planner)) return;
    const was = this.picking?.send;
    if (this.picking) this.#stopPicking();
    if (was) return;
    this.#closeSheet();
    const from = this.planner;
    const some = this.ships.filter((s) => maySendTo(from, s) && !this.views[this.ships.indexOf(s)]?.gone);
    // (Only those there are boats for, or near enough to need none.)
    const targets = some.filter((s) => this.#terms(from, s).why !== 'boats');
    if (!targets.length) {
      const p = this.#project(from.x, 0, from.y);
      this.ui.notice(!some.length ? (from.fort ? 'No ship or battery for them to go to' : 'No ship to send hands to') : from.fort ? 'No ship has boats aboard to fetch them' : from.stats.boats ? 'No boats left aboard' : 'She carries no boats', p.x, p.y - 40, 'sails');
      return;
    }
    this.deck.close();
    this.picking = { from, targets, send: true };
    this.#frameCamera(false);
    this.idle = Infinity;
  }

  /** What `from` may send to `to` (`Boarding.transferTerms`), with all her side's other orders this turn reckoned in: the hands told off already, and the boats they'll take. */
  #terms(from, to) {
    const { boarding } = this.combat;
    let hands = 0, boats = 0;
    for (const s of this.fleetOf(from.team).concat(from.alive ? [] : [from])) for (const t of s.orders.transfers ?? []) {
      if (s === from && t.to === to) continue;
      const by = boarding.transferTerms(s, t.to);
      if (s === from) hands += t.n + by.rowers(t.n);
      if ((by.mode === 'fetch' ? t.to : s) === (from.fort ? to : from)) boats += by.need(t.n);
    }
    return boarding.transferTerms(from, to, hands, boats);
  }

  /** Whether the Launch boats button is any use to `ship`: she's the planning captain's to order (not left to her own captain while she fights). */
  #maySend(ship) {
    return !!ship && this.#commands(ship) && !(ship.alive && ship.robot);
  }

  /** Done choosing a ship from the map, or put off. */
  #stopPicking() {
    if (!this.picking) return;
    const cleared = this.#choosing;
    this.picking = null;
    if (this.phase === 'planning' && this.planner) this.#take(this.planner, false);
    if (cleared) this.#frameCamera(false);
    this.idle = Infinity;
  }

  /**
   * The sheet for sending hands from `from` to `to`: both ships' hands as
   * they'd stand, the stepper between them, and Send (or Remove, for an order
   * already given). Not if she can't: a popup over her says why.
   */
  #openTransfer(from, to) {
    const team = from.team;
    const order = from.orders.transfers.find((t) => t.to === to);
    const others = from.orders.transfers.filter((t) => t.to !== to);
    const terms = this.#terms(from, to);
    if (terms.why) {
      const at = this.#project(to.x, 0, to.y);
      const why = {
        target: 'Not that ship',
        boats: from.fort ? `No boats aboard the ${to.name}` : 'No boats left aboard',
        rowers: 'No hands to spare to row her boats',
        berths: 'No berths free aboard her',
        hands: terms.max < 1 ? 'No hands to spare' : `She needs ${terms.min}: you can spare ${terms.max}`,
      }[terms.why];
      this.ui.notice(why, at.x, at.y - 40, 'sails');
      return;
    }
    const n = Math.max(terms.min, Math.min(terms.max, order?.n ?? (!from.alive ? terms.max : to.alive ? Math.min(5, terms.max) : terms.min)));
    const { warn, theirs } = this.#errand(to, team, terms.mode, from);
    // The boats it takes, with the hands to bring them back again; or how many times those fetching a battery's people will have to come.
    const many = (k) => (k === 1 ? '1 boat' : `${k} boats`);
    const boats = (k) => (terms.mode === 'boat' ? ` ${many(terms.need(k))}${terms.rowers(k) ? `, with ${terms.rowers(k)} more hands to row back` : ''}.`
      : terms.mode === 'fetch' ? ` ${many(terms.need(k))} will come for them${terms.trips(k) > 1 ? `, ${terms.trips(k)} times` : ''}.` : '');
    const close = () => this.#closeSheet();
    this.#openSheet([from, to], {
      question: `Send hands to the ${to.name}`,
      counts: (k) => [terms.fromCount - k, terms.hostile ? [terms.toCount + k, theirs] : terms.toCount + k],
      n, min: terms.min, max: terms.max,
      note: (k) => this.#errand(to, team, terms.mode, from).note + boats(k),
      warn,
      buttons: [
        { label: order ? 'Remove' : 'Cancel', cls: 'alt', act: () => {
          if (order) from.orders.transfers = others;
          close();
        } },
        { label: (k) => `Send ${k}`, confirm: warn ? (k) => `⚠ Sure? Send ${k}` : null, act: (k) => {
          from.orders.transfers = [...others, { to, n: k }];
          close();
        } },
      ],
    });
  }

  /**
   * What hands sent to `to` (of `team`, going by `mode`, on foot `from` a battery) will do there, as a
   * line for the sheet (`note`); whether it's a fight, to be warned of and
   * asked twice (`warn`); and her own people standing on her deck, what a
   * boarding party will have to beat, as her card shows (`theirs`).
   */
  #errand(to, team, mode, from = null) {
    const hostile = heldAgainst(to, team) && !to.neutral, her = to.fort ? 'its' : 'her', on = to.fort ? 'it' : 'her';
    const turns = mode === 'foot' ? Math.ceil(walk(from, to).seconds / TURN_TIME) : 0;
    const how = mode === 'foot' ? `On foot, about ${turns} turns` : mode === 'over' ? 'Crossing by rope' : mode === 'fetch' ? 'By her boats' : 'By boat';
    let what;
    if (to.neutral) what = 'to take her: her crew won’t fight, but sign on with you';
    else if (hostile) what = to.fort ? 'to storm it' : to.alive ? 'to board her and fight for her' : 'to fight her prize crew for her';
    else if (to.alive) what = `to join ${her} crew`;
    else what = `to take ${on}: ${her} people ${to.fort ? 'are prisoners' : 'go below'}`;
    // Against a ship that fights back: her guns and muskets play on them all the way.
    const warn = hostile ? (mode === 'boat' ? ` ${to.fort ? 'Its' : 'Her'} guns will fire on them.` : '') + ' Too few, and they must yield.' : '';
    const theirs = to.board.onDeck().filter((c) => c.alive && !c.prisoner && c.team === to.side).length;
    return { note: `${how}, ${what}.${warn}`, warn: !!warn, theirs };
  }

  /**
   * A boat of the planning captain's, tapped: where she's bound, with all those sent off with her, how she is, and the orders to send them all to another ship or battery, or back to their own
   * (or keep on). One with nobody but her rowers in her, or off to fetch a battery's people, goes nowhere else.
   */
  #openBoat(boat) {
    const op = boat.op, all = this.combat.boarding.companyOf(boat), many = all.length > 1, k = all.reduce((n, b) => n + b.party.length, 0);
    const close = () => this.#closeSheet(), may = (s) => mayPullTo(boat, s), send = (to) => { for (const b of all) b.orders.to = to; close(); };
    const they = many ? 'they make' : 'she makes', she = many ? 'This one’s' : 'She’s';
    const bound = boat.returning ? 'pulling back' : op.fetch ? `off to fetch hands from ${op.to.name}` : `bound for the ${op.to.name}`;
    const next = boat.orders.to, wet = Math.round(boat.floodFrac * 100), leaks = boat.board.holes.some((h) => h.leak > 0);
    const state = leaks ? ` ${she} holed, and ${wet}% full of water.` : wet > 4 ? ` ${she} ${wet}% full of water.` : '';
    const shut = { label: 'Close', cls: 'alt', act: close };
    this.#openSheet(null, {
      question: `${many ? `${all.length} boats` : 'Boat'} ${bound} · ${k} hands`,
      note: () => (next ? `As the ships sail ${they} for the ${next.name} instead.` : `${many ? 'They’re' : 'She’s'} from the ${boat.mother.name}.`) + state,
      buttons: [
        next ? { label: 'Keep course', cls: 'alt', act: () => send(null) } : shut,
        ...(may(boat.mother) && next !== boat.mother ? [{ label: 'Recall', cls: 'alt', act: () => send(boat.mother) }] : []),
        ...(this.ships.some((s) => s !== boat.mother && may(s)) ? [{ label: 'New target', act: () => this.#pickFor(boat) }] : []),
      ],
    }, boat);
  }

  /** Choose another ship or battery for a boat, and those with her, to make for: any but the one she's bound for now, her own ship too. */
  #pickFor(boat) {
    this.#closeSheet();
    const op = boat.op;
    const targets = this.ships.filter((s) => mayPullTo(boat, s) && (s !== op.to || boat.returning)
      && !this.views[this.ships.indexOf(s)]?.gone);
    if (!targets.length) return;
    this.picking = { from: op.from, targets, boat };
    this.#frameCamera(false);
    this.idle = Infinity;
  }

  /**
   * The sheet for sending a boat on to `to`, and all those with her: all their party go (all in them but the two who row each back), so there's no
   * choosing how many, only whether. A friend may have no room for the boats themselves: he's warned of it, and asked twice.
   */
  #openRedirect(boat, to) {
    const team = boat.team, { boarding } = this.combat, all = boarding.companyOf(boat), n = all.length, home = to === boat.mother;
    const { hands: k, back, kept, rows } = boarding.redirectTerms(all, to);
    const hostile = heldAgainst(to, team), friend = !hostile && to.alive && !to.fort;
    const ours = boarding.handsOf(to, team);
    const { note, warn: fight, theirs } = this.#errand(to, team, 'boat');
    const boats = n > 1 ? 'the boats' : 'the boat', them = n > 1 ? 'them' : 'her', own = boat.mother.name;
    // A consort takes only those she has berths for: the rest come back with the boats. And only as many boats as she has lost: the rest pull back to their own ship.
    const over = friend && !home ? n - kept : 0, left = kept ? `${over} of the ${n} boats` : n > 1 ? `these ${n} boats` : 'this boat';
    const room = !friend || home ? '' : !over ? ` She has room for ${boats} too, and will keep ${them}.`
      : ` No room aboard her for ${left}: ${rows ? `${over > 1 ? 'they row' : 'it rows'} back to the ${own}` : 'cast adrift'}.`;
    const short = back ? ` She has berths for only ${k}: ${back} ${rows ? 'go back too' : 'are left afloat'}.` : '';
    const warn = fight || over > 0 || back > 0;
    this.#openSheet([boat, to], {
      question: home ? `Recall ${boats} to the ${to.name}` : `Send ${n > 1 ? `${n} boats` : boats} to the ${to.name}`,
      counts: () => [back, hostile ? [ours + k, theirs] : ours + k],
      n: k, min: k, max: k, step: false,
      note: () => (home ? 'Everyone comes back aboard, and the boats are hoisted in.' : note + room + short),
      warn,
      buttons: [
        { label: 'Cancel', cls: 'alt', act: () => this.#closeSheet() },
        { label: home ? 'Recall' : `Send ${them}`, confirm: warn ? () => `⚠ Sure? Send ${them}` : null, act: () => {
          for (const b of all) b.orders.to = to;
          this.#closeSheet();
        } },
      ],
    });
  }

  /**
   * Put up the sheet about two ships (`ships`: the one sending and the one
   * receiving, each a chip that opens her condition; null for none). Their
   * ships are ringed on the map while it's up.
   */
  #openSheet(ships, opts, boat = null) {
    this.picking = null;
    this.sheetOf = { ships: ships ?? [], boat };
    const boats = ships?.[0].isBoat ? this.combat.boarding.companyOf(ships[0]).length : 0;
    // A boat's chip opens nothing: she has no condition panel.
    const chips = ships?.map((ship, i) => ({
      name: ship.isBoat ? (boats > 1 ? `${boats} boats` : 'Boat') : ship.name, team: ship.team, zoom: ship.isBoat ? null : () => this.#zoom(ship, i),
    }));
    this.ui.showSheet({ ...opts, ships: chips ?? null });
    this.idle = Infinity;
  }

  /** Close the sheet, and put the ship in hand back on show. */
  #closeSheet() {
    if (!this.sheetOf) return;
    const cleared = this.#choosing;
    this.sheetOf = null;
    this.ui.hideSheet();
    if (this.phase === 'planning' && this.planner && !this.curtain) {
      this.selected[this.planner.team] = this.planner;
      this.#take(this.planner, false);
      if (this.deck.isOpen) this.deck.show(this.planner.team);
      if (cleared) this.#frameCamera(false);
    }
    this.idle = Infinity;
  }

  /** A ship's chip on the sheet: open her condition panel, or close it if it's hers that's open. */
  #zoom(ship, i) {
    const open = this.deck.isOpen && this.deck.team === ship.team && this.#featured(ship.team) === ship;
    if (open) {
      this.deck.close();
    } else {
      this.selected[ship.team] = ship;
      this.#showNames();
      this.deck.show(ship.team);
      this.ui.setSheetZoom(i);
    }
    this.#refit();
    this.idle = Infinity;
  }

  /**
   * Switch one battery to the next kind of shot: round, (with a furnace) heated, chain, grape. If those guns are
   * already loaded with the other shot they must be drawn and reloaded;
   * the other battery is not affected. Before the first move it's free.
   * On a ship whose guns are all in her bow, either button turns theirs.
   */
  toggleAmmo(button) {
    if (this.phase !== 'planning' || this.curtain || !this.planner.alive || this.planner.robot) return;
    const p = this.planner;
    const side = p.shotBattery(button);
    if (p.plan.mortar) {
      this.ui.notice('Her mortar throws only shells');
      return;
    }
    const order = p.plan.furnaces.length ? ['round', 'hot', 'chain', 'grape'] : ['round', 'chain', 'grape'];
    p.ammo[side] = order[(order.indexOf(p.ammo[side]) + 1) % order.length];
    if (this.turn === 1) p.board.rearm(side);
    this.#refreshPlan();
  }

  /**
   * When an ordered side would first bear if the enemy simply held its
   * course. It's only a guess: the enemy may well do something else, and the
   * guns fire whenever the enemy really does come into the arc.
   */
  #predictBearing(p, side) {
    const foes = this.#foesOf(p);
    if (!p.ordered(side, p.orders) || !p.board.batteries.includes(side) || !foes.length) return null;
    const ready = p.readyAt(side);
    const guesses = foes.map((e) => [e, commandFromUV(holdSpeedU(e), 0, e)]);
    for (let i = 0; i <= 60; i++) {
      const t = (i / 60) * TURN_TIME;
      if (t < ready) continue;
      const me = poseAt(p.pose, p.command, t);
      for (const [e, guess] of guesses) if (bears(me, side, poseAt(e.pose, guess, t), p.ammo[side], this.island)) return t;
    }
    return null;
  }

  /**
   * Plot again what the captain has in hand: the course of the ship being
   * plotted (the ship in hand, or her fleet's flagship), the courses of the
   * fleets following theirs, and where the guns of the ship in hand would
   * bear. A ship her own captain sails alone shows no course: he gives it
   * when the ships sail.
   */
  #refreshPlan() {
    const p = this.planner;
    const helm = this.#helmFor(p);
    this.#planLines(p.team);
    for (const [ship, o] of this.overlays) {
      o.primary = ship === helm;
      o.marks = ship === p && !p.robot;
      o.grip = this.#steerable(ship);
      if (ship.team === this.planTeam && !o.reveal) o.visible = ship.alive && !ship.fort && (!ship.robot || !!this.#lineOf(ship));
    }
    for (const ship of new Set([helm, p])) {
      const o = ship && this.overlays.get(ship);
      if (!o?.visible) continue;
      const reload = {};
      const bearing = Object.fromEntries(BATTERIES.map((side) => [side, this.#predictBearing(ship, side)]));
      // Show what the guns will look like at the end of the move.
      for (const side of ship.board.batteries) {
        const t = bearing[side];
        const full = ship.board.reloadOf(side);
        if (t != null) reload[side] = Math.max(0, (TURN_TIME - t) / full);
        else {
          const left = ship.readyIn(side) - TURN_TIME;
          reload[side] = left <= 0 ? 1 : Math.max(0, 1 - left / full);
        }
      }
      o.setPlan(ship.pose, ship.command, { worldPerPx: this.rig.worldPerPixel(), reload, range: this.#ranges(ship), land: this.island });
      o.setOrders(o.marks ? bearing : { port: null, starboard: null });
    }
    // The admiral's other ships keep their rings a size a finger can find.
    for (const [ship, o] of this.overlays) if (ship !== p && ship !== helm && o.visible && !o.reveal && ship.alive) this.#plotFor(ship);
    // On a tow line, her course is only what she's ordered: where the line will bring them both. Not for a ship left to her captain, whose course isn't known.
    const known = (s) => !s.robot || !!this.#lineOf(s);
    const lines = this.combat.tows.filter((t) => t.a.team === this.planTeam && this.#keeps(t) && known(t.a) && known(t.b));
    this.foreseen = lines.length ? foresee(lines) : null;
  }

  /** Keep the Fire, shot and boarding buttons in step with the ship and her guns. */
  #updateGunUI() {
    const p = this.planner ?? this.player;
    const planning = this.phase === 'planning';
    const b = p.board;
    const orders = planning ? p.orders : p.activeOrders;
    const armed = !!(orders.port || orders.starboard) && p.alive;
    // Her own captain has her: he gives her orders, and her buttons say so.
    const robot = p.robot && p.alive && this.phase !== 'ending' && this.phase !== 'over';
    const can = planning && p.alive && !robot;
    this.ui.setFire({ armed, enabled: can, robot });
    // On each side's shot button: how many of her guns are loaded and manned, or
    // while none are, the seconds until the next is, with a ring that fills to it.
    // A galley's or gunboat's two buttons both show her bow guns.
    for (const button of SIDES) {
      const side = p.shotBattery(button);
      const fighting = p.alive && this.phase !== 'ending' && this.phase !== 'over';
      const ready = fighting ? b.readyCount(side) : 0;
      const wait = fighting ? b.readyIn(side) : Infinity;
      const count = !b.sideGuns(side).length ? '✕' : ready ? String(ready) : Number.isFinite(wait) ? `${Math.ceil(wait)}s` : '–';
      this.ui.setAmmo(button, {
        bow: side === BOW,
        only: !!p.plan.mortar,
        name: AMMO[p.ammo[side]].name,
        kind: p.ammo[side],
        warn: b.sideGuns(side).some((g) => g.loaded && !servesFor(g.loaded, p.ammo[side])),
        enabled: can,
        robot,
        reload: ready ? 1 : Number.isFinite(wait) ? 1 - wait / b.reloadOf(side) : 0,
        count,
        ready: ready > 0,
      });
    }
    this.ui.setBoarding({
      grapple: !!orders.grapple || this.#heldBy(p).length > 0, hooked: orders.grapple ? orders.grappleTo?.name ?? null : null,
      towable: this.#consorts(p).length > 0, tow: !!this.picking?.tow || !!orders.tow, towing: orders.tow?.name ?? null, towedBy: planning ? this.#towerOf(p)?.name ?? null : null, board: !!orders.board, ending: planning ? endingOf(p) : null, enabled: can, sends: planning && this.#maySend(p), grappled: this.#grappled(p),
      transfers: planning ? p.orders.transfers.reduce((k, t) => k + t.n, 0) : 0, picking: (this.picking?.send || this.picking?.boat) && (p.fort ? 'fort' : 'ship'),
      markable: this.#mayMark(p), marking: !!this.picking?.mark, marked: orders.target?.name ?? null,
      anchor: !!orders.anchor && !robot, floats: !p.fort,
    });
  }

  /** Drawn range of each battery, which depends on the shot chosen for it, and on how high a battery ashore stands (a ship of the line's chasers' is always round shot's). */
  #ranges(ship) {
    const reach = (side) => reachOf(ship.ammo[side] ?? 'round', ship.stand);
    return { port: reach('port'), starboard: reach('starboard'), bow: reach('bow') };
  }

  /** Re-frame the battle after the panel opens or closes (and rescale the plan's handles). */
  #refit() {
    if (this.phase === 'title') return;
    this.#frameCamera(false);
    if (this.phase === 'planning') requestAnimationFrame(() => this.#refreshPlan());
  }

  #frameCamera(immediate) {
    const p = this.planner ?? this.player;
    const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    const add = (x, y, r) => {
      box.minX = Math.min(box.minX, x - r);
      box.maxX = Math.max(box.maxX, x + r);
      box.minY = Math.min(box.minY, y - r);
      box.maxY = Math.max(box.maxY, y + r);
    };
    // Every ship still in sight; choosing one to throw a line to, only those near enough, if any are; or one to fire on, only his enemies.
    let choice = this.#choosing ? this.picking?.targets ?? this.sheetOf.ships : null;
    if (this.picking?.tow || this.picking?.grapple) {
      const near = choice.filter((s) => !hullsApart(p, s, LINE_NOTED));
      if (near.length) choice = near;
    } else if (this.picking?.send && p.fort) {
      // (A port's too long for a phone to show both ends of it: the batteries, and the ships, near this one. He can look along it for the rest.)
      const near = choice.filter((s) => Math.hypot(s.x - p.x, s.y - p.y) < 2 * GUNS.range);
      if (near.length) choice = near;
    }
    this.ships.forEach((s, i) => {
      if (choice && s !== p && !choice.includes(s)) return;
      if (this.phase === 'deploy' && s.team !== this.planTeam && this.zones[s.team]?.open) return; // (off a port, it's his own ships he's placing: a phone can't show both ends of it, and he can look in there for the rest)
      if (this.phase === 'deploy' && s.posted && Math.hypot(s.x - p.x, s.y - p.y) > 2 * GUNS.range) return; // (and holding one, them and the batteries near: a phone can't show both ends of it)
      if (s.ally && s.fort && !choice) return; // (an ally's batteries look after themselves)
      if (s === p || (!this.views[i]?.gone && !this.views[i]?.hidden)) add(s.x, s.y, s === p ? 34 : 40);
    });
    if (this.phase === 'deploy') {
      // Deploying: his own zone, all of it (or coming at a port, the middle of it, where his ships are laid); or if that's a whole port, only his ships as they lie in it.
      const zone = this.zones[this.planTeam];
      if (!zone.open) for (const q of (zone.usual ?? zone).corners()) add(q.x, q.y, 8);
    } else if (choice) {
      // Nothing more: the nearer the better.
    } else if (this.phase === 'planning' || this.phase === 'title') {
      // Everywhere the ship in hand could plot a move to, and where the enemy could reach.
      const o = this.overlay;
      for (const fan of [o?.fan, ...(o?.enemyFans ?? [])]) {
        if (!fan) continue;
        for (let i = 0; i < fan.points.length; i += 3) add(fan.points[i].x, fan.points[i].y, 24);
      }
    } else {
      // Look ahead along both ships' courses so the camera leads the action.
      for (const s of this.ships) {
        const f = s.forward;
        add(s.x + f.x * s.speed * 1.5, s.y + f.y * s.speed * 1.5, 40);
      }
    }
    const small = this.viewport.w < 560;
    // Keep the ships clear of the ship's-condition panel when it's open on a
    // phone, below it; on a wide screen it floats in the middle, over the sea.
    const panel = this.deck.isOpen && small ? this.deck.panel.getBoundingClientRect() : null;
    const pads = {
      padTop: panel ? panel.bottom + 10 : small ? Math.max(130, this.speaker.reach + 40) : 90, // (clear of whoever's speaking, too, with room for her knob)
      padBottom: this.cutting ? 70 : 240,
      padSide: 10,
    };
    // The telescope trained on a ship: she stays in the middle, wherever she sails.
    if (this.rig.follow) this.rig.track(box, pads);
    else this.rig.frame(box, { immediate, choosing: !!choice, ...pads });
  }

  /**
   * The ship the telescope is trained on: the one the player last chose, if
   * she's still on the map; else, while planning, the ship in hand; else the
   * first of his squadron still afloat.
   */
  #lookout() {
    const p = this.picked;
    if (p && !this.views[this.ships.indexOf(p)]?.gone) return p;
    if (this.phase === 'planning' && this.planner) return this.planner;
    const team = this.planTeam ?? 'player';
    return this.fleetOf(team).find((s) => s.alive) ?? this.fleetOf(team)[0] ?? this.player;
  }

  /**
   * The ships whose firing arcs are wanted: the one in hand and the one last chosen, whoever's she is. Two captains
   * watching a turn together have no ship in hand, so it's each side's ship on show.
   */
  #chosen() {
    const watching = this.mode === 'two' && this.phase !== 'planning' && this.phase !== 'deploy';
    const ships = watching ? [this.#featured('player'), this.#featured('enemy'), this.picked] : [this.planner, this.picked];
    return new Set(ships.filter((s) => s?.alive));
  }

  /**
   * Lay out the firing arcs to be drawn, and no more, so a crowded sea stays clear: all those of the ships chosen
   * (`#chosen`), and of their enemies' only the batteries with one of them under their guns, or, fainter, with the ship
   * in hand under them at the end of the course plotted for her, as the enemy lies now. (Or, as the settings menu has it, every ship's, or none.) They follow the ships and
   * show reload state: in port and starboard colours for the captain giving orders (you, against the computer), amber
   * for his opponent. Two captains watching a turn together both see their colours.
   */
  #layArcs(dt) {
    const viewer = this.mode === 'one' ? 'player' : this.phase === 'planning' ? this.planTeam : null;
    const fadeTo = this.phase === 'planning' ? 1 : ARC_SAILING;
    this.arcFade += Math.sign(fadeTo - this.arcFade) * Math.min(Math.abs(fadeTo - this.arcFade), ((1 - ARC_SAILING) * dt) / ARC_FADE);
    for (const { own, foe } of this.arcs) own.visible = foe.visible = false;
    if (this.showArcs === 'none' || this.phase === 'title' || this.curtain) return;
    const all = this.showArcs === 'all';
    const chosen = this.#chosen();
    const under = new Map(); // each enemy of theirs, and those of them she might fire on
    for (const s of chosen) for (const o of this.#foesOf(s)) under.set(o, [...(under.get(o) ?? []), s]);
    // Where the ship in hand is bound: nowhere known, if her captain sails her alone.
    const plot = this.phase === 'planning' && chosen.has(this.planner) ? this.overlays.get(this.planner) : null;
    const end = plot?.visible ? plot.endPose : null;
    this.ships.forEach((s, i) => {
      const wanted = chosen.has(s) || (all && (!s.seemsNeutral || s.team === viewer)); // (a prize among the neutrals isn't given away by hers)
      if (!s.alive || s.neutral || this.views[i].hidden || !(wanted || under.has(s))) return;
      const range = this.#ranges(s);
      const bears = (side, pose) => !!arcTarget(s.pose, side, pose, reachOf(s.ammo[side] ?? 'round', s.stand), this.island);
      const plain = (side) => {
        if (wanted) return 1;
        if (!s.board.sideGuns(side).length) return 0;
        if (under.get(s).some((o) => bears(side, o.pose))) return 1;
        return end && under.get(s).includes(this.planner) && bears(side, end) ? ARC_AHEAD : 0;
      };
      const shown = Object.fromEntries(s.board.batteries.map((side) => [side, plain(side)]));
      if (!Object.values(shown).some(Boolean)) return;
      const arc = this.arcs[i][!viewer || s.team === viewer ? 'own' : 'foe'];
      arc.visible = true;
      arc.setShown((side) => shown[side]);
      arc.setRange(range);
      arc.setPose(s.x, s.y, s.heading, s.plan, s.stand);
      arc.setReload(Object.fromEntries(s.board.batteries.map((side) => [side, s.reloadFraction(side)])), this.arcFade);
    });
  }

  /** The player chose a ship (a tap on her, her tab, or N): with the telescope following a ship, it swings to her. */
  #choose(ship) {
    this.picked = ship;
    if (this.rig.follow && this.rig.follow !== ship) {
      this.rig.watch(ship);
      this.#showFollow();
      if (this.phase !== 'title') this.#frameCamera(false);
    }
  }

  /** The telescope button lit while it follows a ship. */
  #showFollow() {
    this.ui.setFollow(this.rig.follow?.name ?? null);
  }

  // ------------------------------------------------------------- simulation

  #simulate(dt) {
    this.acc += dt;
    let steps = 0;
    while (this.acc >= SIM_STEP && steps < 16) {
      this.acc -= SIM_STEP;
      steps++;
      if (this.phase === 'executing' && this.simTime >= TURN_TIME - 1e-6) break;
      for (const s of this.ships) s.step(SIM_STEP);
      this.combat.update(SIM_STEP, this.ships);
      this.simTime += SIM_STEP;
      // Each flagship's wake, for her fleet to follow.
      for (const team of ['player', 'enemy']) for (const line of this.lines[team]) if (line.flag?.alive) line.record();
      this.#handleEvents(this.combat.takeEvents());
      // The din of men fighting hand to hand, steel on steel, for as long as they fight.
      if (this.combat.boarding.fights.length && this.#throttle('fray', 0.5)) {
        this.audio.clash(Math.min(0.4, 0.12 + 0.04 * this.combat.boarding.fights.length));
      }
    }
    if (steps >= 16) this.acc = 0; // tab was in the background; don't spiral
  }

  /** True at most once every `gap` seconds for each key: keeps a hail of grape from deafening. */
  #throttle(key, gap) {
    this.lastSound ??= {};
    if (this.time - (this.lastSound[key] ?? -Infinity) < gap) return false;
    this.lastSound[key] = this.time;
    return true;
  }

  /** This turn's tally for `ship`, or null before the first sailing (and for a ship that joined since). */
  #tally(ship) {
    return this.tallies.get(ship) ?? null;
  }

  /**
   * The turn's butcher's bill, over each ship that suffered: a line for each of
   * men killed, guns dismounted, holes opened and canvas lost, and nothing for
   * what didn't happen. Told once, as the ships heave to, so the chatter of
   * every ball doesn't hide the action.
   */
  #tellTurn() {
    for (const [ship, t] of this.tallies) {
      this.dismounted[ship.origin] += t.guns;
      if (ship.sinking || ship.escaped) continue; // she's going down, or gone: that says it all
      const lost = Math.round((t.sails - ship.board.sailFrac) * 100);
      const lines = [];
      if (t.killed) lines.push(`${t.killed} killed`);
      if (t.guns) lines.push(t.guns === 1 ? '1 gun dismounted' : `${t.guns} guns dismounted`);
      if (t.walls) lines.push(t.walls === 1 ? 'Wall breached' : `${t.walls} breaches in the wall`);
      if (t.holes) lines.push(t.holes === 1 ? '1 hole' : `${t.holes} holes`);
      if (t.helm) lines.push('Helm shot away');
      if (t.furnace) lines.push('Furnace smashed');
      const alight = ship.board.blaze?.shares.lit ?? 0;
      if (alight) lines.push(`Afire: ${Math.max(1, Math.round(alight * 100))}% of ${ship.fort ? 'it' : 'her deck'}`);
      if (lost >= 1) lines.push(`${lost}% of her sails lost`);
      if (lines.length) this.ui.tally(ship.id, lines, ship.neutral ? 'on-neutral' : ship.team === 'player' ? 'on-player' : 'on-enemy');
    }
    this.tallies = new Map();
  }

  /** Damage is gathered for a moment so a whole broadside shows as one set of pop-ups. */
  #pending(ship) {
    let pd = this.pendingDamage.get(ship.id);
    if (!pd) {
      pd = { ship, hits: 0, holes: 0, killed: 0, shot: 0, cut: 0, guns: 0, pumps: 0, torn: 0, masts: [], raked: false, rammed: false, rocks: false, beached: false, captain: false, helm: false, timer: 0.35 };
      this.pendingDamage.set(ship.id, pd);
    }
    return pd;
  }

  #note(e) {
    const t = this.#tally(e.ship);
    if (t) {
      t.killed += e.killed ?? 0;
      t.guns += e.gunsLost ?? 0;
      if (e.leak > 0) t.holes++;
      if (e.helmLost) t.helm = true;
      if (e.furnaceLost) t.furnace = true;
    }
    const pd = this.#pending(e.ship);
    pd.hits++;
    if (e.leak > 0.3) pd.holes++;
    pd.killed += e.killed ?? 0;
    pd.guns += e.gunsLost ?? 0;
    pd.pumps += e.pumpsLost ?? 0;
    pd.torn += e.torn ?? 0;
    if (e.mastsDown) pd.masts.push(...e.mastsDown);
    return pd;
  }

  #flushPopups(dt) {
    for (const [id, pd] of this.pendingDamage) {
      pd.timer -= dt;
      if (pd.timer > 0) continue;
      this.pendingDamage.delete(id);
      const p = this.#project(pd.ship.x, 0, pd.ship.y);
      const who = pd.ship.team === 'player' ? 'on-player' : 'on-enemy';
      const lines = [];
      const head = pd.rammed ? 'Rammed!' : pd.settled ? 'Settled on the bottom!' : pd.rocks ? 'On the rocks!' : pd.beached ? 'Run ashore!' : pd.aground ? 'Aground!' : pd.raked ? 'Raked!' : pd.holes ? 'Holed!' : pd.shell ? 'Shell burst!' : pd.grape ? 'Grapeshot!' : '';
      const dead = pd.killed ? `${pd.killed} killed` : '';
      if (head || dead) lines.push([[head, dead].filter(Boolean).join(' '), pd.rammed || pd.raked ? 'raked' : who]);
      if (pd.captain) lines.push(['Captain killed!', 'raked']);
      if (pd.helm) lines.push([pd.helm, 'raked']);
      if (pd.guns) lines.push([pd.guns === 1 ? 'Gun dismounted' : `${pd.guns} guns dismounted`, who]);
      if (pd.pumps) lines.push([pd.pumps === 1 ? 'Pump wrecked!' : 'Both pumps wrecked!', 'raked']);
      if (pd.shot) lines.push([`Musket fire: ${pd.shot} killed`, who]);
      if (pd.cut) lines.push([`Hand to hand: ${pd.cut} killed`, who]);
      for (const m of pd.masts) lines.push([`${m} down!`, 'raked']);
      if (!pd.masts.length && pd.torn >= 0.01) lines.push([`Sails −${Math.round(pd.torn * 100)}%`, 'sails']);
      if (!lines.length && pd.hits) lines.push([pd.grape ? 'Grapeshot: no one hurt' : 'Hit', who]);
      lines.forEach(([text, cls], k) => this.ui.popup(text, p.x, p.y - 20 + k * 32, cls));
    }
  }

  /**
   * With a mortar in hand, how good its aim is: a dotted ring round the enemy it would be laid on now, within which
   * half its shells would fall. It draws in turn by turn as she lies still and her gunners learn his range.
   */
  #drawFall(ctx, cam) {
    const p = this.planner;
    if (this.phase !== 'planning' || this.curtain || !p?.alive || p.robot || !p.plan.mortar || !p.board.workingGuns) return;
    if (!(p.orders.port || p.orders.starboard)) return;
    const mark = this.combat.mortarMark(p, [], this.#foesOf(p), p.orders.target);
    if (!mark) return;
    const at = cam.toScreen(mark.at.x, mark.at.y);
    drawFallRing(ctx, at.x, at.y, HALF_FALL * mark.spread * cam.scale);
  }

  #handleEvents(events) {
    const listener = this.rig.target;
    for (const e of events) {
      const view = e.ship ? this.views[this.ships.indexOf(e.ship)] : null;
      if (NOISES.has(e.type)) this.ashore?.startle(e.type, e.x, e.y);
      switch (e.type) {
        case 'broadside':
          view?.recoil(e.side);
          if (!e.onTarget && (e.ship.team === 'player' || this.mode === 'two')) {
            const p = this.#project(e.ship.x, 0, e.ship.y);
            this.ui.popup('Out of arc!', p.x, p.y - 50, 'sails');
          }
          break;
        case 'shot': {
          this.effects.muzzle(e);
          const d = Math.hypot(e.x - listener.x, e.y - listener.y);
          this.audio.boom(e.ammo === 'shell' ? 1.3 : 0.8, d);
          this.rig.shake(e.ship.team === 'player' ? 0.5 : 0.3);
          break;
        }
        case 'burst':
          // A mortar shell bursting on a ship's deck, or ashore.
          this.effects.shellBurst(e);
          this.audio.explosion(0.45);
          this.rig.shake(e.ship?.team === 'player' ? 4 : 2.5);
          view?.hit();
          if (e.ship) this.#note(e).shell = true;
          break;
        case 'downSteps':
          // One on the steps to a battery's magazine: it doesn't burst, but goes bounding down them.
          this.fireworks.downSteps(e, (force) => {
            this.audio.clank(force);
            this.rig.shake(force);
          });
          break;
        case 'plume':
          // One falling in the sea: a splash, then the water it throws up as it goes off beneath.
          this.effects.plume(e.x, e.y);
          this.audio.splash(0.6);
          this.audio.plume(PLUME_WAIT);
          break;
        case 'landHit':
          // A ball into the island: the beach, the jungle or a rock throws up its clods and its dust.
          this.effects.landHit(e);
          if (e.ammo !== 'grape' || this.#throttle('landHit', 0.08)) this.audio.thud(e.ammo === 'grape' ? 0.3 : 0.7);
          break;
        case 'ashore': {
          this.effects.ashore(e);
          view?.hit();
          if (e.ground === 'rock') this.audio.crunch();
          else this.audio.thud(1);
          this.rig.shake(e.ground === 'rock' ? 4 : 2);
          const pd = this.#note(e);
          if (e.ground === 'rock') pd.rocks = true;
          else pd.beached = true;
          break;
        }
        case 'aground': {
          // Her keel on the bottom: a rock awash strikes as the shore does; sand only stirs up the water.
          if (e.ground === 'rock') {
            this.effects.ashore(e);
            this.audio.crunch();
            this.rig.shake(3);
          } else {
            this.effects.splash(e.x, e.y, true);
            if (e.severity > 0) this.audio.thud(0.5);
          }
          if (e.ground === 'rock' || e.severity > 0) view?.hit();
          const pd = this.#note(e);
          if (e.ground === 'rock') pd.rocks = true;
          else pd.aground = true;
          break;
        }
        case 'settled':
          // Her hold full in shoal water: she settles on the bottom instead of going down.
          this.effects.sunk(e.x, e.y);
          this.audio.splash(0.6);
          this.#note(e).settled = true;
          break;
        case 'burnt':
          // The fire has destroyed a gun, a pump or her wheel, or brought down a mast.
          if (e.mastsDown.length) {
            this.audio.crunch();
            this.rig.shake(1.5);
          }
          this.#note(e);
          break;
        case 'leapt':
        case 'burned': {
          // A man caught by the fire: over the side, and lost, or burned where he stood.
          if (e.type === 'leapt') this.overboard.lose(e.man, e.ship, e.ox, Math.sign(e.oy) * e.ship.plan.halfWidth(e.ox));
          const t = this.#tally(e.ship);
          if (t) t.killed++;
          break;
        }
        case 'caught': // fire has leapt to her from a ship alongside
        case 'setAlight':
          this.audio.bell();
          break;
        case 'scuttling':
          this.audio.bell();
          this.audio.splash(0.6);
          break;
        case 'magazine':
          this.fireworks.fuse(e.ship, view?.art.scorch, e.shelled);
          break;
        case 'exploded':
          // Her magazine goes up. What it does to the ships about her is told by `blasted` and `debris`.
          this.fireworks.explode(e.ship, view?.art.scorch, (n) => this.rig.shake(n));
          this.audio.explosion(e.size);
          break;
        case 'breached': {
          // A section of a battery's wall comes down in a heap.
          this.effects.wallFall(e);
          this.audio.crunch();
          this.rig.shake(e.ship.team === 'player' ? 3 : 1.5);
          view?.hit();
          const t = this.#tally(e.ship);
          if (t) t.walls = (t.walls ?? 0) + 1;
          break;
        }
        case 'felled': // men cut down on a deck near by; in a boat (`ship` null) there's no card to tell it on
          if (e.ship) this.#note(e);
          break;
        case 'blasted':
          view?.hit();
          this.effects.hit({ ...e, vx: 0, vy: 0 });
          this.audio.crunch();
          this.#note(e);
          break;
        case 'splash':
          this.effects.splash(e.x, e.y, e.small);
          if (!e.small || this.#throttle('splash', 0.08)) this.audio.splash(e.small ? 0.25 : 0.5);
          break;
        case 'hit': {
          if (e.walled) {
            // Stopped by a battery's wall: chips of stone or splinters, and a dull thud.
            this.effects.wallHit(e);
            if (e.ammo !== 'grape' || this.#throttle('landHit', 0.08)) this.audio.thud(e.ammo === 'grape' ? 0.3 : 0.7);
            if (e.ammo !== 'grape') view?.hit();
            break;
          }
          if (e.ammo === 'grape') {
            // A storm of small balls: lighter effects, and not a crack for every one.
            this.effects.hit(e, true);
            if (this.#throttle('grape', 0.07)) this.audio.crack(0.35);
            if (this.#throttle('grapeShake', 0.3)) this.rig.shake(e.ship.team === 'player' ? 1.2 : 0.5);
            this.#note(e).grape = true;
            break;
          }
          this.effects.hit(e);
          view?.hit();
          this.audio.crack(e.face === 'stern' ? 1 : 0.8);
          this.rig.shake(e.ship.team === 'player' ? 2.2 : 1.0);
          const pd = this.#note(e);
          if (e.face === 'stern' && !e.scrape) pd.raked = true;
          break;
        }
        case 'sailHit': {
          this.effects.sailHit(e);
          this.audio.rip();
          this.#note(e);
          if (e.mastsDown.length) {
            this.audio.crunch();
            this.rig.shake(e.ship.team === 'player' ? 2.5 : 1.2);
          }
          break;
        }
        case 'ram': {
          this.effects.ram(e);
          view?.hit();
          this.views[this.ships.indexOf(e.by)]?.hit();
          this.audio.crunch();
          this.rig.shake(4);
          this.#note(e).rammed = true;
          break;
        }
        case 'sunk': {
          this.effects.sunk(e.ship.x, e.ship.y);
          this.audio.boom(1.2, 0);
          this.audio.bell();
          this.rig.shake(4);
          const p = this.#project(e.ship.x, 30, e.ship.y);
          setTimeout(() => this.ui.popup(e.scuttled ? 'Scuttled!' : 'Sunk!', p.x, p.y - 40, 'big'), 350);
          break;
        }
        case 'musket': {
          this.effects.musket(e);
          this.audio.musket(Math.hypot(e.x - listener.x, e.y - listener.y));
          if (e.killed) {
            const whose = e.ship ?? e.of; // (a man on foot ashore counts against the ship he came from)
            this.#pending(whose).shot += e.killed;
            const t = this.#tally(whose);
            if (t) t.killed += e.killed;
          }
          break;
        }
        case 'captain':
          this.#pending(e.ship).captain = true;
          break;
        case 'revived': {
          // A man brought round by her surgeons, a wound the worse for it.
          if (!this.#throttle(`revived${e.ship.id}`, 0.8)) break;
          const p = this.#project(e.x, 4, e.y);
          const text = e.man.captain ? 'The captain lives!' : e.wounds >= 2 ? 'Up again, on two pegs!' : 'Back from the dead: peg leg!';
          this.ui.popup(text, p.x, p.y - 30, 'sails');
          break;
        }
        case 'overboard':
          // A body heaved over the side: a splash alongside.
          this.effects.splash(e.x, e.y);
          if (this.#throttle('overboard', 0.15)) this.audio.splash(0.3);
          break;
        case 'cutAway': {
          // A fallen mast cut loose from her side: its wreck goes over with a great splash.
          for (let i = 0; i < 3; i++) this.effects.splash(e.x + (i - 1) * 3, e.y);
          if (this.#throttle('cutAway', 0.2)) this.audio.splash(0.8);
          const p = this.#project(e.x, 4, e.y);
          this.ui.popup('Wreckage cut away!', p.x, p.y - 30, 'sails');
          break;
        }
        case 'jury': {
          // A jury mast stepped on the stump of one shot away: she can make sail again.
          if (this.#throttle('jury', 0.2)) this.audio.thud(0.5);
          const p = this.#project(e.x, 8, e.y);
          this.ui.popup('Jury mast stepped!', p.x, p.y - 30, 'sails');
          break;
        }
        case 'heaved': {
          // A gun run out through her side by her swabbers: a great splash alongside.
          this.effects.splash(e.x, e.y);
          this.effects.splash(e.x, e.y);
          if (this.#throttle('heaved', 0.2)) this.audio.splash(0.7);
          if (!this.#throttle(`heaved${e.ship.id}`, 1.2)) break;
          const p = this.#project(e.x, 4, e.y);
          this.ui.popup('Gun over the side!', p.x, p.y - 30, 'sails');
          break;
        }
        case 'helm':
          this.#pending(e.ship).helm = e.wrecked ? 'Helm shot away!' : 'Helm unmanned!';
          break;
        case 'escaped': {
          const p = this.#project(e.ship.x, 30, e.ship.y);
          this.ui.popup('Got clear away!', p.x, p.y - 40, 'big');
          break;
        }
        case 'silenced': {
          // A battery's last gun is gone: its people are off, if there's anywhere to go.
          const p = this.#project(e.x, 0, e.y);
          this.ui.notice(`${e.ship.name}: every gun lost`, p.x, p.y - 40, 'word');
          break;
        }
        case 'spiked': {
          this.audio.thud(0.6);
          const p = this.#project(e.x, 0, e.y);
          this.ui.notice(`${e.ship.name}: guns spiked`, p.x, p.y - 40, 'word');
          break;
        }
        case 'struck': {
          this.audio.bell();
          const p = this.#project(e.ship.x, 30, e.ship.y);
          this.ui.popup('Colours struck!', p.x, p.y - 40, 'big');
          break;
        }
        case 'grapple': {
          this.audio.crunch();
          this.rig.shake(1.5);
          const p = this.#project(e.x, 8, e.y);
          this.ui.popup(e.fast ? 'Made fast!' : 'Grappled!', p.x, p.y - 30, 'big');
          break;
        }
        case 'anchor':
          this.audio.splash(e.down ? 0.6 : 0.3); // (its splash is the picture's to make: `Anchors`)
          break;
        case 'tow': {
          this.audio.splash(0.4);
          this.effects.splash(e.x, e.y, false);
          const p = this.#project(e.x, 8, e.y);
          this.ui.popup('Line made fast!', p.x, p.y - 30, 'big');
          break;
        }
        case 'fouled':
          this.effects.splash(e.x, e.y, false);
          if (this.#throttle('fouled', 0.5)) this.audio.splash(0.4);
          break;
        case 'parted': {
          // A tow line carried away by a ship across it: its ends fly back, and are hauled in.
          this.parted.push(new Parted(e));
          this.audio.crack(0.7);
          this.effects.splash(e.x, e.y, false);
          const p = this.#project(e.x, 8, e.y);
          this.ui.popup('Line parted!', p.x, p.y - 30, 'raked');
          break;
        }
        case 'tangle': {
          // Locked together by the ram: said below the ram's own pop-up.
          const p = this.#project(e.x, 8, e.y);
          this.ui.popup('Fouled! Locked together', p.x, p.y + 10, 'raked');
          break;
        }
        case 'castOff': {
          const p = this.#project(e.x, 8, e.y);
          this.ui.popup(e.untangled ? 'Worked free!' : 'Cast off!', p.x, p.y - 30, 'sails');
          break;
        }
        case 'boarded': {
          const p = this.#project(e.x, 8, e.y);
          this.ui.popup('Boarders away!', p.x, p.y - 30, 'raked');
          break;
        }
        case 'melee':
          if (this.#throttle('clash', 0.09)) this.audio.clash(0.5);
          this.#pending(e.lost).cut++;
          if (this.#tally(e.lost)) this.#tally(e.lost).killed++;
          if (e.captain) this.#pending(e.lost).captain = true;
          break;
        case 'captured': {
          this.audio.bell();
          const p = this.#project(e.ship.x, 30, e.ship.y);
          const text = e.possession ? 'Taken possession!' : e.ship.activeOrders.surrender && e.ship.struck ? 'Colours struck!' : 'Carried by boarders!';
          this.ui.popup(text, p.x, p.y - 40, 'big');
          if (e.freed) this.ui.popup(`${e.freed} prisoner${e.freed === 1 ? '' : 's'} freed`, p.x, p.y, 'sails');
          break;
        }
        case 'commissioned': {
          const p = this.#project(e.ship.x, 30, e.ship.y);
          const ours = this.mode === 'one' ? (e.ship.team === 'player' ? 'your' : 'the enemy’s') : `${this.admiralOf(e.ship.team)}’s`;
          this.ui.popup(`Under ${ours} colours!`, p.x, p.y - 40, 'big');
          this.ui.popup(`Prize crew: ${e.crew}`, p.x, p.y, 'sails');
          break;
        }
        case 'wonOver': {
          // A neutral's people throw in their lot with whoever boarded her.
          this.audio.bell();
          this.selected.neutral = null;
          this.#showNames();
          const p = this.#project(e.x, 0, e.y);
          this.ui.notice(`${e.ship.name}: ${e.count === 1 ? 'her last hand joins' : `${e.count} hands join`} ${this.mode === 'one' && e.ship.team === 'player' ? 'you' : this.admiralOf(e.ship.team)}`, p.x, p.y - 40, 'word');
          break;
        }
        case 'sighted': {
          // The French know he's there: they leave off what they were about.
          this.audio.bell();
          const p = this.#project(e.x, 0, e.y);
          this.ui.notice(e.by ? `${e.by.name} has seen you!` : 'They’ve heard your guns!', p.x, p.y - 40, 'word');
          this.#stopRunning();
          this.#tellOnce('seen', SEEN);
          break;
        }
        case 'unmasked': {
          const p = this.#project(e.ship.x, 0, e.ship.y);
          this.ui.notice(`${e.ship.name} shows her true colours!`, p.x, p.y - 40, 'word');
          break;
        }
        case 'retaken': {
          this.audio.bell();
          const p = this.#project(e.ship.x, 30, e.ship.y);
          this.ui.popup(e.fights ? `${e.ship.name} retaken!` : 'Prize crew overpowered!', p.x, p.y - 40, 'big');
          if (e.freed) this.ui.popup(`${e.freed} prisoner${e.freed === 1 ? '' : 's'} freed`, p.x, p.y, 'sails');
          break;
        }
        case 'yield': {
          const p = this.#project(e.x, 8, e.y);
          this.ui.popup(`${e.count} boarder${e.count === 1 ? '' : 's'} yield`, p.x, p.y - 30, 'raked');
          break;
        }
        case 'sheltered': {
          // From a ship going down to a friend grappled with her: those who can't get across in time leap for the water.
          this.overboard.swim(e.ship, e.to, e.swam);
          const p = this.#project(e.to.x, 0, e.to.y);
          setTimeout(() => this.ui.popup(`${e.count} aboard the ${e.to.name}`, p.x, p.y - 20, 'sails'), 900);
          break;
        }
        case 'raft': {
          // Off a ship going down (or blown up), her people leap for it and climb aboard.
          if (e.ship && !e.raft.ashore) this.overboard.abandon(e.ship, e.raft, !!e.ship.exploded);
          const p = this.#project(e.x, 0, e.y);
          setTimeout(() => this.ui.popup(`${e.count} ${e.raft.ashore ? 'got clear' : 'on a raft'}`, p.x, p.y - 20, 'sails'), 900);
          break;
        }
        case 'boatLowered': {
          this.audio.splash(0.3);
          this.effects.splash(e.x, e.y);
          break;
        }
        case 'boatAway': {
          const p = this.#project(e.x, 0, e.y);
          this.ui.popup(`Boat away: ${e.count} hands`, p.x, p.y - 20, 'sails');
          break;
        }
        case 'boatHit': {
          this.effects.hit({ ...e, h: Math.max(0.5, e.h) }, e.ammo === 'grape');
          if (e.ammo !== 'grape') this.audio.crack(0.6);
          if ((e.killed || e.leak) && !e.sunk) {
            const p = this.#project(e.x, 0, e.y);
            this.ui.popup(e.killed ? `${e.killed} killed in the boat` : 'Boat holed!', p.x, p.y - 20, e.boat.team === 'player' ? 'on-player' : 'on-enemy');
          }
          break;
        }
        case 'boatSunk': {
          this.effects.splash(e.x, e.y);
          this.audio.splash(0.6);
          const p = this.#project(e.x, 0, e.y);
          this.ui.popup('Boat sunk!', p.x, p.y - 40, 'raked');
          break;
        }
        case 'boatFouled': {
          // Run into by an enemy: they board her (the boarders' count follows).
          this.audio.bell();
          break;
        }
        case 'noBoat': {
          const p = this.#project(e.x, 0, e.y);
          this.ui.popup('No boat for them: they stay', p.x, p.y - 30, 'sails');
          break;
        }
        case 'boatTurned': {
          const p = this.#project(e.x, 0, e.y);
          this.ui.popup('Boat alters course', p.x, p.y - 20, 'sails');
          break;
        }
        case 'boatBack': {
          const p = this.#project(e.x, 0, e.y);
          this.ui.popup('Boat turns back', p.x, p.y - 20, 'sails');
          break;
        }
        case 'boatHome': {
          const p = this.#project(e.x, 0, e.y);
          this.ui.popup(e.hoisted ? 'Boat hoisted in' : 'Boat’s crew ashore', p.x, p.y - 20, 'sails');
          break;
        }
        case 'transferred': {
          // Taking a struck ship is told by her capture.
          if (e.taken || (e.boarding && e.ship.side === e.from.side)) break; // carried before the last of them were over
          const p = this.#project(e.x, 0, e.y);
          if (e.boarding) this.ui.popup(`${e.count} boarder${e.count === 1 ? '' : 's'} aboard!`, p.x, p.y - 20, 'raked');
          else this.ui.popup(`${e.count} hand${e.count === 1 ? '' : 's'} join her`, p.x, p.y - 20, 'sails');
          break;
        }
        case 'rescued': {
          const p = this.#project(e.x, 0, e.y);
          const saved = e.own + (e.joined ?? 0);
          let text = e.prisoners ? `${e.prisoners} taken prisoner` : e.joined && !e.own ? `${e.joined} join her crew` : `${saved} picked up`;
          if (e.left) text = saved ? `${saved} picked up, no berths for ${e.left}` : `No berths for ${e.left} on the raft`;
          this.ui.popup(text, p.x, p.y - 20, 'sails');
          break;
        }
        case 'noBerths': {
          const p = this.#project(e.x, 0, e.y);
          this.ui.popup(`No berths: ${e.count} go back`, p.x, p.y - 20, 'sails');
          break;
        }
        default:
          break;
      }
    }
  }

  // -------------------------------------------------------------- main loop

  /** Lower the map's resolution if drawing it is consistently slow (`ms`: how long this frame's drawing took). */
  #adaptResolution(ms) {
    const p = this.perf;
    p.time += ms;
    p.frames++;
    if (p.frames < 60) return;
    const avg = p.time / p.frames;
    p.time = 0;
    p.frames = 0;
    if (avg > DRAW_MOST && this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
      this.resize();
    }
  }

  /** The fires crackle, the more the more of the decks in sight is burning. */
  #crackle(dt) {
    let lit = 0;
    for (const s of this.ships) if (s.board.blaze?.alight && !s.sinking && this.rig.inSight(s.x, s.y, 20)) lit += s.board.blaze.lit.length;
    if (lit && Math.random() < dt * Math.min(14, 2 + lit * 0.15)) this.audio.crackle(Math.min(1, 0.3 + lit / 60));
  }

  /** True while anything on the map is moving, so it must be drawn every frame. */
  get #busy() {
    return this.phase === 'executing'
      || this.input.active || this.rig.settling
      || this.effects.air.length > 0 || this.effects.surface.length > 0
      || this.views.some((v) => v.shudder > 0.02 || Math.abs(v.roll) > 0.02 || (v.ship.sinking && !v.gone))
      || Math.max(...Object.values(this.ringAt)) > this.time - RING_CLOSE
      || !!this.picking || !!this.cutting
      || !!this.land?.busy || (this.rig.charting && !!this.chartView?.busy)
      || this.fireworks.busy || this.overboard.busy || this.parted.length > 0 || this.anchors.busy || this.ships.some((s) => s.board.blaze?.alight && !s.sinking && !s.escaped);
  }

  frame(dt) {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    // Only while a turn plays out do the ships sail; between turns and once the battle is decided they lie hove to.
    const moving = this.phase === 'executing' && this.simTime < TURN_TIME - 1e-6;
    // While the ships sail (and a ship blown up goes down), the action runs at the chosen watch speed.
    const sdt = this.phase === 'executing' ? dt * this.speed : dt;

    if (this.phase === 'executing') {
      this.#simulate(sdt);
      this.#showSailing();
      this.#frameCamera(false);
      // A ship that has blown up is seen to go down before the turn is done, and a shell on the steps to a magazine goes on down to it.
      if (this.simTime >= TURN_TIME - 1e-6) {
        if (this.combat.tumbles) {
          this.combat.tumbleOn(sdt, this.ships);
          this.#handleEvents(this.combat.takeEvents());
        } else if (!this.fireworks.blowing) this.#endTurn();
      }
    } else if (this.phase === 'ending' || this.phase === 'over') {
      // The battle is decided and the ships lie still, as at the end of any turn. Only what
      // the result screen does (a prize scuttled) still has news to tell.
      this.#handleEvents(this.combat.takeEvents());
    }

    this.#flushPopups(sdt);
    this.rig.update(dt);
    this.views.forEach((v) => v.update(sdt, this.time, moving, this.effects));
    this.#furlBoats(this.combat.boarding.boats);
    for (const v of this.boatViews.values()) v.update(sdt, this.time, moving, this.effects);
    this.effects.syncBalls(this.combat.balls);
    this.effects.update(sdt);
    for (const q of this.parted) q.update(sdt);
    this.anchors.update(sdt, this.ships, this.effects);
    if (this.parted.length) this.parted = this.parted.filter((q) => !q.done);
    this.fireworks.step(sdt, this.ships.filter((s) => !s.escaped), (s) => !this.#unseen(s));
    if (!moving) this.combat.boarding.swimOn(sdt); // those in the water swim on while the captains plan
    this.overboard.step(sdt, this.combat.boarding.rafts);
    if (this.phase !== 'title') this.#crackle(dt);

    this.#layArcs(dt);

    if (this.phase !== 'title') this.#updateGunUI();
    for (const o of this.overlays.values()) if (o.visible) o.update(this.time);
    const charting = this.rig.charting; // (and then nothing's written by the ships but the speed of the one whose course is plotted)
    if (this.phase === 'planning' && !this.curtain && this.overlay.visible && !this.#choosing) {
      const p = this.#helmFor(this.planner) ?? this.planner;
      const e = this.overlay.endPose;
      const c = this.#project(e.x, 0, e.y);
      const r = this.overlay.ringOn(this.rig) * 1.1;
      this.ui.showSpeedTag(c.x, c.y + r + 6, knotsOf(p.speed), knotsOf(p.command.v1), !p.dismasted, p.orders.anchor);
    } else if (this.phase === 'deploy' && !this.curtain && this.planner?.team === this.planTeam && !this.planner.fort) {
      // The way she'll start with, as her knob sets it.
      const p = this.planner;
      const c = this.#project(p.x, 0, p.y);
      const k = knotsOf(p.speed);
      this.ui.showSpeedTag(c.x, c.y + (p.plan.length / 2) * this.rig.scale + 18, k, k);
    } else {
      this.ui.hideSpeedTag();
    }

    // Water on the cards (sails and hands are in the condition panel), and the deck plan if it's open:
    // each side's ship on show.
    this.ui.setMapProgress(this.phase === 'title' ? 1 : this.land?.made ?? 1);
    if (this.phase !== 'title') {
      this.#gauge();
      if (this.ui.settingsOpen) this.ui.setMapCost(this.#mapCost);
      for (const team of ['player', 'enemy']) {
        const s = this.#featured(team);
        this.ui.showCard(team, !!s);
        if (!s) continue; // (nobody has come yet)
        const b = s.board;
        this.ui.setWater(team, s.floodFrac, s.alive ? b.inflow - b.pumping : 0, HOLD.fastLeak, s.fort ? b.wallFrac : null);
        // A squadron (or a duel won into a squadron by a prize): a tab for each of the side's ships,
        // each fleet's side by side (flagship first), ringed round.
        const fleet = this.fleetOf(team);
        const many = this.#mustered(team) > 1 || fleet.length > 1;
        const order = [];
        const group = new Map();
        this.lines[team].forEach((l, k) => {
          if (!l.formed) return;
          for (const x of l.members) if (fleet.includes(x)) { order.push(x); group.set(x, k); }
        });
        for (const x of fleet) if (!group.has(x)) order.push(x);
        this.tabShips[team] = many ? order : [];
        this.ui.setFleet(team, this.tabShips[team].map((x) => ({
          name: x.name,
          short: shortName(x.name),
          on: x === s,
          out: x.sinking ? '✕' : x.escaped ? '»' : x.alive ? null : '⚑',
          water: x.floodFrac,
          walls: x.fort ? x.board.wallFrac : null,
          rising: x.alive && x.board.inflow - x.board.pumping > 0.05,
          auto: x.robot && x.alive,
          group: group.get(x) ?? null,
        })));
        this.ui.setCardAuto(team, !many && s.robot && s.alive);
      }
    }

    // Her own captain's mark by each ship he has, seen from afar.
    for (const v of this.views) v.auto = v.ship.robot && v.ship.alive;
    this.#forget();

    // Water bars over ships, unless the player has put them away (and out of the way while he chooses one of them, or they'd lie across her neighbours).
    this.views.forEach((v) => {
      const s = v.ship;
      const p = this.#project(s.x, 0, s.y);
      const offset = 22 * this.rig.scale + 14;
      const shown = p.visible && !v.gone && !v.hidden && this.phase !== 'title' && !charting;
      this.ui.placeShipBar(s, p.x, p.y - offset, shown && s.alive && !s.fort && this.showWater && !this.#choosing);
      this.ui.placeTally(s.id, p.x, p.y - offset - 8, shown);
    });
    this.ui.layoutTallies();

    // Before a battle only the start screen's picture shows, and it covers the map.
    if (this.phase === 'title') {
      if (this.beach) {
        const { w, h } = this.viewport;
        this.beach.step(dt);
        this.beach?.draw(this.ctx, this.sea, w, h, this.pixelRatio, this.time, dt); // (he may have landed, and been hushed at once)
      } else this.scene.frame(dt);
      return;
    }

    // Draw the map: every frame while anything moves, otherwise a few times a
    // second, which is plenty for the swell and spares the battery.
    this.idle += dt;
    if (!this.#busy && this.idle < 1 / IDLE_FPS - 0.004) return;
    const drawDt = Math.min(0.1, this.idle);
    this.idle = 0;
    const t0 = performance.now();
    this.#draw(drawDt);
    if (this.deck.isOpen) this.deck.setSteps(this.#showable(this.deck.team).length > 1);
    this.deck.update({ player: this.#featured('player'), enemy: this.#featured('enemy'), neutral: this.#featured('neutral') }, this.waterMarks);
    this.#adaptResolution(performance.now() - t0);
  }

  /**
   * Grappling lines, and any thrown over for men to cross by: from each man holding one to where its iron bit on the
   * other ship, sagging a little until they're hauled taut, drawn in pixels
   * like the ships. A ram's lock is a snarl of fouled rigging and timber.
   */
  #drawLines(ctx, cam) {
    const p = cam.scale / ART_UNIT; // CSS pixels a pixel of art
    if (p * this.pixelRatio < 0.5) return;
    const art = ART_UNIT;
    const dev = snapper(ctx);
    const world = (ship, lx, ly) => {
      const c = Math.cos(ship.heading);
      const sn = Math.sin(ship.heading);
      return cam.toScreen(ship.x + lx * c - ly * sn, ship.y + lx * sn + ly * c);
    };
    const far = p * this.pixelRatio < 1;
    /** Whether a rope between two points lies wholly off one side of the screen. */
    const unseen = (a, b) => Math.max(a.x, b.x) < -SIGHT_PAD || Math.max(a.y, b.y) < -SIGHT_PAD || Math.min(a.x, b.x) > cam.w + SIGHT_PAD || Math.min(a.y, b.y) > cam.h + SIGHT_PAD;
    /**
     * A line of pixels along the screen points `pts`, each pixel a pixel of art, those side by side in a row laid as one.
     * From far off, where they're finer than the screen's, a plain stroke.
     */
    const line = (pts, col) => {
      if (far) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1 / this.pixelRatio;
        ctx.beginPath();
        pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
        ctx.stroke();
        return;
      }
      ctx.fillStyle = col;
      let [x0, x1, y0] = [0, 0, NaN]; // the row being laid
      const lay = () => {
        if (!Number.isNaN(y0)) ctx.fillRect(dev(x0 * p), dev(y0 * p), dev((x1 + 1) * p) - dev(x0 * p), dev(p));
      };
      for (let k = 0; k < pts.length - 1; k++) {
        const [a, b] = [pts[k], pts[k + 1]];
        const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / p));
        for (let i = 0; i <= n; i++) {
          const x = Math.round((a.x + ((b.x - a.x) * i) / n) / p);
          const y = Math.round((a.y + ((b.y - a.y) * i) / n) / p);
          if (y === y0 && x >= x0 - 1 && x <= x1 + 1) {
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            continue;
          }
          lay();
          [x0, x1, y0] = [x, x, y];
        }
      }
      lay();
    };
    /** A rope from (x, y) on `s` to (ox, oy) on `o`, each in her own frame, its iron hooked over the other's rail. */
    const rope = (s, x, y, o, ox, oy) => {
      const a = world(s, x, y);
      const b = world(o, ox, oy);
      if (unseen(a, b)) return;
      const length = Math.hypot(b.x - a.x, b.y - a.y) / cam.scale;
      const pts = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t + ropeSag(length, t) * cam.scale });
      }
      line(pts.map((q) => ({ x: q.x, y: q.y + p })), RAMPS.wood[2]);
      line(pts, RAMPS.wood[5]);
      ctx.fillStyle = RAMPS.iron[1];
      ctx.fillRect(dev(b.x - p), dev(b.y - p), dev(2 * p), dev(2 * p));
    };
    for (const l of this.combat.boarding.links) {
      if (l.tangled > 0) {
        const at = world(l.b, l.lb.x, l.lb.y);
        const r = Math.max(4, art * 2.4) * p;
        for (let i = 0; i < 5; i++) {
          const a = i * 1.7 + l.a.id;
          const pts = [0, 1, 2].map((k) => ({ x: at.x + Math.cos(a + k * 1.6) * r * (1 - k * 0.2), y: at.y + Math.sin(a + k * 1.6) * r * (1 - k * 0.2) }));
          line(pts, i % 2 ? RAMPS.wood[5] : RAMPS.wood[2]);
        }
      }
      for (const r of this.combat.boarding.ropes(l)) {
        if (!r.foul) rope(r.ship, r.x, r.y, r.other, r.ox, r.oy);
      }
    }
    // (A boat's one line, from her bow.)
    for (const { iron } of this.combat.boarding.boats) if (iron) rope(iron.a, iron.la.x, iron.la.y, iron.b, iron.lb.x, iron.lb.y);
    for (const t of this.combat.tows) drawTow(ctx, cam, t, this.ships, this.time);
    for (const q of this.parted) q.draw(ctx, cam);
    // A line thrown over for hands sent across, or one the grapplers have let go, while there's a man on it.
    for (const s of this.ships) {
      for (const c of s.board.crew) {
        const w = c.crossing;
        if (w?.rope && w.own) rope(w.from, w.x0, w.y0, w.to, w.x1, w.y1);
      }
    }
  }

  /**
   * Rings on the water round the ships on show, so the captain can match a
   * card to a ship on the map: round the ship the condition panel shows,
   * boldly; in a fleet action, with the panel shut, round each card's ship.
   * A duel needs none. A ring closes in on a ship just chosen.
   */
  #drawRings(ctx, cam) {
    if (this.phase === 'title' || this.curtain || this.#choosing) return;
    const watch = this.combat.boarding.watch, eyes = watch && !watch.warned ? this.ships.filter((s) => s.unaware && s.alive && !this.#unseen(s)) : [];
    if (eyes.length) drawLookout(ctx, cam, eyes, watch.sees);
    if (this.phase === 'deploy') return;
    const fleet = !this.#duel || this.fleetOf('player').length > 1 || this.fleetOf('enemy').length > 1;
    for (const team of ['player', 'enemy', 'neutral']) {
      const ship = this.#featured(team);
      // (A neutral has no card: only the panel shows her, or a tap just now.)
      const shown = this.deck.isOpen ? this.deck.team === team : team === 'neutral' ? ship && ship === this.picked : fleet;
      // (Gone down, her people's raft is ringed in her place.)
      const want = !shown || !ship ? null : this.views[this.ships.indexOf(ship)]?.gone ? this.#raftOf(ship) : ship;
      if (want !== this.ringed[team]) {
        this.ringed[team] = want;
        this.ringAt[team] = want ? this.time : -Infinity;
      }
      // On the chart, where all's so small, the gold ring about the ghost of the ship in hand is enough to tell her by.
      if (!want || (cam.charting && this.phase === 'planning' && !this.deck.isOpen && want === this.overlay.ship && this.overlay.visible)) continue;
      const fresh = Math.max(0, 1 - (this.time - this.ringAt[team]) / RING_CLOSE);
      drawShownRing(ctx, cam, want, { team, bold: this.deck.isOpen, fresh });
    }
  }

  /**
   * The planning captain's orders between ships, for his eyes only: a dashed gold line from the side of each of his
   * ships to the side of each she sends hands to, with how many; his boats sent on to another ship, a line to her; and,
   * for as long as the order stands and nothing holds yet, a line to the ship she's to tow or grapple, and on the
   * line from the ship in hand, whether it will reach. While he chooses a ship for any of these, a line close about the hull of each he may choose (green, if a line thrown this turn
   * will reach her), and of the ship the order is for; and the same about the ships the sheet is for while it's up.
   */
  #drawTransfers(ctx, cam) {
    if (this.curtain || (this.phase !== 'planning' && this.phase !== 'prizes')) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const placed = []; // where words lie already
    const reached = new Set(); // the ships a line thrown this turn would reach
    // Is there room for words here, clear of every ship and of the words already written?
    const room = (x, y, w) => {
      if (placed.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 4 && Math.abs(q.y - y) < 28)) return false;
      for (let i = 0; i <= 6; i++) {
        const at = cam.toWorld(x - w / 2 + (w * i) / 6, y);
        if (this.ships.some((s, k) => !this.views[k]?.gone && nearestOnHull(s, at.x, at.y).d < 16 / cam.scale)) return false;
      }
      return true;
    };
    const label = (text, x, y, colour = '#ffd35e') => {
      const w = ctx.measureText(text).width + 12;
      placed.push({ x, y, w });
      ctx.fillStyle = 'rgba(8, 24, 40, 0.8)';
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 12, w, 24, 12);
      ctx.fill();
      ctx.fillStyle = colour;
      ctx.fillText(text, x, y + 1);
    };
    // The nearest place to (x, y) on the screen with room for the words: there, or by turns below, above
    // and to either side. Null if there's none.
    const clear = (text, x, y) => {
      const w = ctx.measureText(text).width + 12;
      const { w: wide } = this.viewport;
      const hold = (u) => Math.max(w / 2 + 4, Math.min(wide - w / 2 - 4, u));
      for (let r = 0; r <= 154; r += 14) {
        for (const [dx, dy] of r ? [[0, 1], [0, -1], [1 + w / 2 / r, 0], [-1 - w / 2 / r, 0]] : [[0, 0]]) {
          const [u, v] = [hold(x + dx * r), y + dy * r];
          if (room(u, v, w)) return { x: u, y: v };
        }
      }
      return null;
    };
    const beside = (text, x, y, colour) => {
      const at = clear(text, x, y) ?? { x, y };
      label(text, at.x, at.y, colour);
    };
    // A dashed gold line by some points of the screen, a ball at the one end and a barb at the other.
    const dashed = (pts) => {
      const [a] = pts, b = pts.at(-1), c = pts.at(-2), d = Math.hypot(b.x - c.x, b.y - c.y) || 1, ux = (b.x - c.x) / d, uy = (b.y - c.y) / d;
      for (const [width, stroke] of [[6, 'rgba(8, 24, 40, 0.7)'], [3, '#ffd35e']]) {
        ctx.setLineDash([10, 8]);
        ctx.lineWidth = width;
        ctx.strokeStyle = ctx.fillStyle = stroke;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        for (const p of pts.slice(1, -1)) ctx.lineTo(p.x, p.y);
        ctx.lineTo(b.x - ux * 6, b.y - uy * 6);
        ctx.stroke();
        ctx.setLineDash([]);
        const w = width / 2;
        ctx.beginPath();
        ctx.arc(a.x, a.y, 3 + w, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(b.x + ux * w, b.y + uy * w);
        ctx.lineTo(b.x - ux * (9 + w) - uy * (5 + w), b.y - uy * (9 + w) + ux * (5 + w));
        ctx.lineTo(b.x - ux * (9 + w) + uy * (5 + w), b.y - uy * (9 + w) - ux * (5 + w));
        ctx.closePath();
        ctx.fill();
      }
    };
    // Hands going on foot from one battery to another: a line along the very path they'll take, their number half way.
    const trail = (from, to, text) => {
      const pts = (walk(from, to)?.path ?? [from, to]).map((p) => cam.toScreen(p.x, p.y));
      dashed(pts);
      let left = pts.reduce((l, p, k) => (k ? l + Math.hypot(p.x - pts[k - 1].x, p.y - pts[k - 1].y) : 0), 0) / 2, k = 1;
      for (let l; k < pts.length - 1 && left > (l = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y)); k++) left -= l;
      const l = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y) || 1;
      beside(text, pts[k - 1].x + ((pts[k].x - pts[k - 1].x) * left) / l, pts[k - 1].y + ((pts[k].y - pts[k - 1].y) * left) / l);
    };
    // ...and from the side of one ship (or a boat) to the side of another, so a line passing over a ship between them isn't taken for two that end at her.
    const line = (from, to, text, colour) => {
      const gap = from.isBoat ? { pa: from, pb: nearestOnHull(to, from.x, from.y) } : hullGap(from, to);
      let a = cam.toScreen(gap.pa.x, gap.pa.y);
      let b = cam.toScreen(gap.pb.x, gap.pb.y);
      // Side by side, there's little to see of it: let it run in over both rails a bit.
      const [ma, mb] = [cam.toScreen(from.x, from.y), cam.toScreen(to.x, to.y)];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const [ux, uy] = d > 4 ? [(b.x - a.x) / d, (b.y - a.y) / d] : (() => {
        const m = Math.hypot(mb.x - ma.x, mb.y - ma.y) || 1;
        return [(mb.x - ma.x) / m, (mb.y - ma.y) / m];
      })();
      const more = Math.max(0, SHORTEST_LINE - d) / 2;
      a = { x: a.x - ux * more, y: a.y - uy * more };
      b = { x: b.x + ux * more, y: b.y + uy * more };
      dashed([a, b]);
      if (text) beside(text, (a.x + b.x) / 2, (a.y + b.y) / 2, colour);
    };
    // ...or to a battery, in a boat: along the way she'd pull, to where she lands them, and from there as they'd go on foot, up to the back of it.
    const boarding = this.combat.boarding;
    // It's the way from where she'll be when the boat's put over, by the course she has plotted.
    const landing = (from, fort, text, others = false) => {
      const way = boarding.wayTo(fort, from.isBoat || !from.command ? from : poseAt(from.pose, from.command, TURN_TIME)), on = ({ x, y }) => cam.toScreen(x, y);
      if (others) for (const w of way.others) drawWayAshore(ctx, { path: w.path.map(on), faint: true });
      const first = way.course[0] ?? way, off = from.isBoat ? from : nearestOnHull(from, first.x, first.y);
      drawWayAshore(ctx, { course: [off, ...way.course, way].map(on), path: way.path?.map(on) ?? [on(way), on(nearestOnHull(fort, way.x, way.y))] });
      const at = on(way);
      if (text) beside(text, at.x, at.y + 26);
    };
    const byBoat = (from, to) => to.fort && (from.isBoat || (!from.fort && boarding.transferTerms(from, to).mode === 'boat'));
    if (this.phase === 'planning') {
      // A battery chosen to send hands to: the way the boats would take to it, and, faint, by wherever else there's a way up to it. (Till he's chosen one, no way is
      // shown to any.)
      const [one, other] = this.sheetOf && !this.sheetOf.tow ? this.sheetOf.ships : [];
      if (other && byBoat(one, other)) landing(one, other, 'Landing', true);
      const shown = (from, to) => one === from && other === to;
      for (const ship of this.fleetOf(this.planTeam ?? 'player')) {
        for (const t of ship.orders.transfers ?? []) {
          const ashore = byBoat(ship, t.to);
          if (ashore && shown(ship, t.to)) continue;
          (ashore ? landing : ship.fort && t.to.fort ? trail : line)(ship, t.to, `👤 ${t.n}`);
        }
      }
      // (Boats going along together have one line between them, from the foremost.)
      const told = new Set();
      for (const boat of boarding.boats) {
        const { to } = boat.orders;
        if (boat.team !== this.planTeam || !to || told.has(boat)) continue;
        const all = boarding.companyOf(boat).filter((b) => b.orders.to === to), off = (b) => Math.hypot(b.x - to.x, b.y - to.y);
        all.forEach((b) => told.add(b));
        if (all.some((b) => shown(b, to))) continue;
        (to.fort ? landing : line)(all.reduce((a, b) => (off(b) < off(a) ? b : a)), to, `👤 ${all.reduce((n, b) => n + b.party.length, 0)}`);
      }
      // Tow lines ordered: a line to the ship it's for till it's made fast, and, for the ship in hand alone (with a
      // fleet's the map is too crowded to read), what will come of it this turn. They stay while he chooses a ship for another
      // order, but wordless, not to be taken for that one's prospects.
      const tows = this.combat.tows;
      const said = (ship, o) => (this.#choosing || ship !== this.planner ? null : o?.text ?? 'Too far');
      for (const ship of this.fleetOf(this.planTeam ?? 'player')) {
        const to = ship.orders.tow;
        if (to && ship.alive && !tows.some((t) => t.joins(ship, to))) {
          const o = this.#lineOutlook(ship, to);
          line(ship, to, said(ship, o), o?.good ? GOOD : undefined);
        }
        // The irons too: to the ship they're for, or, for any ship in reach, to the one they'll likely go to, if she's near.
        const hook = ship.orders.grapple ? ship.orders.grappleTo : null;
        if (hook && ship.alive && !this.combat.boarding.linkOf(ship, hook)) {
          const o = this.#lineOutlook(ship, hook, true);
          line(ship, hook, said(ship, o), o?.good ? GOOD : undefined);
        }
        const likely = this.picking?.grapple && this.picking.from === ship ? null : this.#likelyHook(ship);
        if (likely) line(ship, likely.to, said(ship, likely.outlook), likely.outlook.good ? GOOD : undefined);
      }
      for (const t of tows) {
        if (!t.other(this.planner) || this.#keeps(t)) continue;
        const [p, q] = [cam.toScreen(t.a.x, t.a.y), cam.toScreen(t.b.x, t.b.y)];
        beside('Casting off', (p.x + q.x) / 2, (p.y + q.y) / 2);
      }
      // Choosing whom to throw it to: only the colour of the line about each hull says whether it would reach her.
      if (this.picking?.mark) label(`Tap ${this.picking.targets.some((s) => s.seemsNeutral) ? 'a ship' : 'an enemy'} to fire on first`, this.viewport.w / 2, 100);
      if (this.picking?.send) label(!this.picking.from.fort ? 'Tap a ship to send hands to' : this.picking.targets.some((s) => !s.fort) ? 'Tap a battery, or a ship outlined' : 'Tap a battery to send hands to', this.viewport.w / 2, 100);
      if (this.picking?.boat) label(this.picking.targets.some((s) => s.fort) ? 'Tap a ship or battery' : 'Tap a ship: their own takes them back', this.viewport.w / 2, 100);
      if (this.picking?.tow || this.picking?.grapple) {
        label(this.picking.tow ? `Tap a ship for the ${this.picking.from.name} to tow` : 'Tap a ship, or the sea for any in reach', this.viewport.w / 2, 100);
        for (const s of this.picking.targets) {
          if (this.#lineOutlook(this.picking.from, s, !!this.picking.grapple)?.good) reached.add(s);
        }
      }
    }
    ctx.restore();
    const { from, targets = [], boat } = this.picking ?? {};
    const giver = this.sheetOf?.tow ? this.sheetOf.ships[0] : !boat && !targets.includes(from) ? from : null; // whose order it is
    if (giver) drawHullRing(ctx, cam, giver, '#ffcf5a');
    for (const s of [...targets, ...(this.sheetOf?.ships ?? []).filter((o) => o !== giver)]) if (!s.isBoat) drawHullRing(ctx, cam, s, reached.has(s) ? GOOD : null);
  }

  /**
   * The battle on a chart, the glass drawn back past all its art (chartView.js): the land and shallows in flat colours, the edge
   * of the map, the zones while they deploy, the firing arcs, and a mark for each ship and boat; while the captains plan, the course and ghost of the ship
   * in hand alone (or her flagship's). While he chooses a ship for an order, those he may choose.
   */
  #drawChart(ctx, cam, w, h, dt) {
    this.chartView?.drawGround(ctx, cam, w, h);
    this.#drawEdge(ctx, cam, w, h, 0);
    if (this.#choosing) {
      ctx.fillStyle = 'rgba(6, 20, 36, 0.4)';
      ctx.fillRect(0, 0, w, h);
    } else for (const a of this.arcs) {
      a.own.draw(ctx, cam);
      a.foe.draw(ctx, cam);
    }
    this.#drawZones(ctx, cam);
    if (this.phase === 'planning' && !this.curtain && !this.#choosing) this.overlay.draw(ctx, cam, this.showArcs !== 'none');
    this.#drawRings(ctx, cam);
    const seen = this.views.filter((v) => !v.gone && !v.hidden).map((v) => v.ship).filter((s) => !s.sinking);
    this.chartView?.drawShips(ctx, cam, seen, this.combat.boarding.boats);
    if (this.#choosing) this.#drawTransfers(ctx, cam);
    for (const v of [...this.views, ...this.boatViews.values()]) v.keep(cam, this.time, dt);
  }

  /**
   * The battle map, bottom to top: the sea, the land (and, while deploying or plotting, the line the ship in hand would take the
   * ground on), the clouds' shadows on it, the ships' shadows, where
   * each ship could sail, the firing arcs, the plotted course and ghost, foam, the ships, by night
   * the light of their lanterns and of the guns' flashes, then smoke, shot and spray, and the clouds (seen only from high up) over all.
   */
  #draw(dt) {
    const ctx = this.ctx;
    const pr = this.pixelRatio;
    const { w, h } = this.viewport;
    const cam = this.rig;
    ctx.setTransform(pr, 0, 0, pr, 0, 0);
    // The chart's drawn up while there's nothing better to do, or as it's wanted.
    if (cam.charting || !this.land || this.land.made === 1) this.chartView?.step(cam.charting);
    if (cam.charting) return this.#drawChart(ctx, cam, w, h, dt);
    this.sea.draw(ctx, cam, w, h, this.time, dt);
    this.land?.draw(ctx, cam, pr, this.time);
    for (const v of this.wrecks) v.draw(ctx, cam, this.time, dt);
    this.ashore?.step(dt, cam);
    this.ashore?.drawLow(ctx, cam, pr);
    const waited = this.staged?.fetch && this.terms.goal?.fetch;
    if (waited && !this.staged.fetched) drawWaiting(ctx, cam, pr, this.staged.fetch, waited, this.time, this.phase === 'planning' || this.phase === 'deploy');
    // While she's placed or her course is plotted, the line the ship in hand would take the ground on.
    const sounding = (this.phase === 'planning' || this.phase === 'deploy') && !this.curtain && this.planner?.alive ? this.planner : null;
    if (sounding) this.land?.drawSoundings(ctx, cam, sounding.stats.draught);
    this.#drawEdge(ctx, cam, w, h);
    drawCloudShadows(ctx, cam, this.time);
    // Choosing a ship to throw a line to or fire on, the courses and arcs are cleared away and the sea darkened, so the ships he may choose stand out.
    const choosing = this.#choosing;
    const overlays = choosing || this.cutting ? [] : [...this.overlays.values()].filter((o) => o.visible);
    ctx.imageSmoothingEnabled = false;
    const { rafts } = this.combat.boarding;
    const spot = (o, reach) => cam.inSight(o.x, o.y, reach, SIGHT_PAD) && { ...cam.toScreen(o.x, o.y), s: cam.scale, time: this.time };
    layShadows(ctx, (g) => {
      // Those going down first: their shadows are paled on the layer, which mustn't touch another's (`ShipArt.drawShadow`).
      for (const down of [true, false]) for (const v of this.views) if (Boolean(v.ship.sinking) === down) v.drawShadow(g, cam, this.time);
      for (const r of rafts) { const at = spot(r, RAFT_SIGHT); if (at) shadeRaft(g, r, at); }
      for (const v of this.boatViews.values()) v.drawShadow(g, cam);
      this.fireworks.drawShadows(g, cam, pr);
    });
    for (const o of overlays) o.drawFans(ctx, cam);
    if (choosing) {
      ctx.fillStyle = 'rgba(6, 20, 36, 0.4)';
      ctx.fillRect(0, 0, w, h);
    } else for (const a of this.arcs) {
      a.own.draw(ctx, cam);
      a.foe.draw(ctx, cam);
    }
    for (const o of overlays) o.draw(ctx, cam, this.showArcs !== 'none');
    if (this.phase === 'planning' && !this.curtain && !choosing) for (const [s, track] of this.foreseen ?? []) drawForeseen(ctx, cam, s.plan, track);
    this.effects.drawSurface(ctx, cam);
    const glass = glassOf(ctx, cam, pr, this.time);
    this.fireworks.drawLow(glass);
    this.#drawRings(ctx, cam);
    drawSlain(ctx, this.combat.boarding.slain, (f) => spot(f, 2));
    for (const r of rafts) {
      const at = spot(r, RAFT_SIGHT);
      if (!at) continue;
      // The castaways hail the nearest ship afloat, whoever's she is.
      let toward = null;
      let best = Infinity;
      for (const s of this.ships) {
        if (!s.alive && s.sinking) continue;
        const d = Math.hypot(s.x - r.x, s.y - r.y);
        if (d < best) { best = d; toward = Math.atan2(s.y - r.y, s.x - r.x); }
      }
      drawRaft(ctx, r, { ...at, toward, coming: (c) => this.overboard.has(c) });
    }
    this.anchors.draw(ctx, cam, this.ships.filter((s) => cam.inSight(s.x, s.y, s.plan.length + ANCHOR_SIGHT) && !this.#unseen(s)));
    for (const v of this.boatViews.values()) v.draw(ctx, cam, this.time, dt);
    this.overboard.drawLow(glass);
    for (const v of this.views) v.draw(ctx, cam, this.time, dt);
    if (waited && this.staged.fetched) drawPassenger(ctx, cam, pr, this.staged.fetched, waited, this.time, { scene: !!this.cutting, cheering: !!this.cutting?.cheering });
    const night = lightNow() === 'night';
    this.fireworks.drawLights(glass, night);
    if (night) {
      for (const v of this.views) if (!v.gone && !v.hidden && !v.ship.sinking) drawFirelight(glass, v.ship);
      for (const v of this.views) v.drawLight(ctx, cam, this.time);
      for (const lamp of this.land?.lamps ?? []) drawLamp(ctx, cam, this.time, lamp);
      this.effects.drawGlow(ctx, cam);
    }
    for (const v of this.boatViews.values()) v.drawCrossing(ctx);
    for (const v of this.views) v.drawCrossing(ctx);
    this.ashore?.drawHigh(ctx, cam, pr);
    this.overboard.drawHigh(glass);
    this.#drawLines(ctx, cam);
    this.#drawTransfers(ctx, cam);
    this.#drawFall(ctx, cam);
    // The enemy marked for the guns of the ship in hand, for her captain's eyes only.
    if (this.phase === 'planning' && !this.curtain && !this.picking && this.planner?.alive && this.planner.orders.target) drawMark(ctx, cam, this.planner.orders.target);
    this.#drawZones(ctx, cam);
    this.fireworks.drawHigh(glass);
    this.effects.drawAir(ctx, cam);
    drawClouds(ctx, cam, this.time);
  }
}
