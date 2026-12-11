// BLACKOUT! — a lantern platformer. Phaser 3. All art and sound procedural.
const TILE = 32;
const VIEW_W = 960, VIEW_H = 540;

// ---------- tiny WebAudio synth ----------
const Snd = {
  ctx: null, master: null, muted: false, ambientNodes: [],
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  },
  resume() { if (this.ctx && this.ctx.state === "suspended") this.ctx.resume(); },
  tone(freq, dur, type = "sine", vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol = 0.15, freq = 800, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  },
  jump() { this.tone(320, 0.16, "square", 0.08, 640); },
  land() { this.noise(0.07, 0.08, 500); },
  star() { this.tone(880, 0.12, "sine", 0.16); this.tone(1318, 0.2, "sine", 0.14, null, 0.07); },
  oil() { this.tone(220, 0.14, "sine", 0.16, 330); this.tone(440, 0.18, "sine", 0.12, null, 0.09); },
  hurt() { this.tone(300, 0.22, "sawtooth", 0.12, 90); },
  checkpoint() { [392, 494, 587].forEach((f, i) => this.tone(f, 0.25, "triangle", 0.12, null, i * 0.06)); },
  generator() {
    this.tone(55, 0.9, "sawtooth", 0.10, 110);
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.35, "triangle", 0.14, null, 0.15 + i * 0.1));
    this.noise(0.5, 0.05, 3000, 0.2);
  },
  click() { this.tone(660, 0.06, "triangle", 0.1); },
  win() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.3, "triangle", 0.14, null, i * 0.11)); },
  gameover() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.3, "triangle", 0.13, null, i * 0.13)); },
  ambient(worldIdx) {
    this.stopAmbient();
    if (!this.ctx || this.muted) return;
    const roots = [110, 98, 123.47];
    const root = roots[worldIdx % 3];
    [root, root * 1.5].forEach((f) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = "sine"; o.frequency.value = f; g.gain.value = 0.018;
      o.connect(g); g.connect(this.master); o.start();
      this.ambientNodes.push(o);
    });
  },
  stopAmbient() { this.ambientNodes.forEach((o) => { try { o.stop(); } catch (e) {} }); this.ambientNodes = []; },
};

// ---------- save ----------
const Save = {
  data: { unlocked: 1, stars: {}, best: {}, muted: false },
  load() {
    try {
      const raw = localStorage.getItem("blackout-save");
      if (raw) this.data = Object.assign(this.data, JSON.parse(raw));
    } catch (e) {}
    Snd.muted = !!this.data.muted;
  },
  store() { try { localStorage.setItem("blackout-save", JSON.stringify(this.data)); } catch (e) {} },
  totalStars() { return Object.values(this.data.stars).reduce((a, b) => a + b, 0); },
};

// ---------- procedural textures ----------
function makeTextures(scene) {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const T = TILE;
  // solid tile: dark block with lit top edge
  g.clear();
  g.fillStyle(0x2a3358, 1); g.fillRect(0, 0, T, T);
  g.fillStyle(0x3d4a7a, 1); g.fillRect(0, 0, T, 6);
  g.fillStyle(0x1c2442, 1); g.fillRect(0, T - 5, T, 5);
  g.lineStyle(1, 0x141c38, 0.8); g.strokeRect(0.5, 0.5, T - 1, T - 1);
  g.fillStyle(0x46548c, 0.5); g.fillRect(4, 12, 5, 3); g.fillRect(20, 20, 6, 3);
  g.generateTexture("tile", T, T);
  // ghost tile
  g.clear();
  g.fillStyle(0x9fd8ff, 0.35); g.fillRect(0, 0, T, T);
  g.lineStyle(2, 0xcfeeff, 0.9); g.strokeRect(1, 1, T - 2, T - 2);
  g.fillStyle(0xeaf7ff, 0.8); g.fillRect(6, 6, 4, 4); g.fillRect(T - 10, T - 10, 4, 4);
  g.generateTexture("ghost", T, T);
  // spikes
  g.clear();
  g.fillStyle(0xb8c4e8, 1);
  for (let i = 0; i < 4; i++) g.fillTriangle(i * 8, T, i * 8 + 4, 8, i * 8 + 8, T);
  g.fillStyle(0x6b7bb0, 1); g.fillRect(0, T - 4, T, 4);
  g.generateTexture("spike", T, T);
  // star (Phaser 3.60 Graphics has no fillStar — draw the 5-point polygon manually)
  g.clear();
  g.fillStyle(0xffd94d, 1);
  const starPts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 11 : 5;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    starPts.push({ x: 12 + Math.cos(a) * r, y: 12 + Math.sin(a) * r });
  }
  g.fillPoints(starPts, true);
  g.fillStyle(0xfff3b0, 1); g.fillCircle(12, 12, 3);
  g.generateTexture("star", 24, 24);
  // oil can
  g.clear();
  g.fillStyle(0xd94f3d, 1); g.fillRoundedRect(4, 8, 16, 18, 3);
  g.fillStyle(0xa83224, 1); g.fillRect(9, 3, 6, 6);
  g.fillStyle(0xffd94d, 1); g.fillRect(7, 14, 10, 4);
  g.generateTexture("oil", 24, 28);
  // brazier
  g.clear();
  g.fillStyle(0x555f7d, 1); g.fillTriangle(4, 26, 28, 26, 16, 34);
  g.fillRect(14, 34, 4, 8);
  g.fillStyle(0xff9d3d, 1); g.fillCircle(16, 20, 9);
  g.fillStyle(0xffd94d, 1); g.fillCircle(16, 22, 5);
  g.generateTexture("brazier", 32, 44);
  // generator (off / on drawn as one texture, tint swapped)
  g.clear();
  g.fillStyle(0x3d4a7a, 1); g.fillRoundedRect(2, 10, 44, 34, 4);
  g.fillStyle(0x2a3358, 1); g.fillRect(6, 16, 16, 12);
  g.fillStyle(0xffd94d, 1); g.fillCircle(36, 20, 4);
  g.fillStyle(0x8fa3d9, 1); g.fillRect(6, 34, 36, 3);
  g.fillStyle(0x222b4d, 1); g.fillRect(10, 44, 6, 6); g.fillRect(32, 44, 6, 6);
  g.generateTexture("generator", 48, 52);
  // Ada (player): dress, head, hair puffs, lantern arm
  g.clear();
  g.fillStyle(0xff5c8a, 1); g.fillTriangle(12, 16, 4, 38, 20, 38); // dress
  g.fillStyle(0x8a4b2a, 1); g.fillCircle(12, 10, 6); // head
  g.fillStyle(0x1c1410, 1); g.fillCircle(7, 4, 4); g.fillCircle(17, 4, 4); g.fillRect(6, 2, 12, 5); // hair
  g.fillStyle(0x8a4b2a, 1); g.fillRect(17, 18, 7, 3); // arm
  g.fillStyle(0xffd94d, 1); g.fillCircle(26, 24, 4); // lantern glow core
  g.lineStyle(1.5, 0x8a6d2a, 1); g.strokeRect(22, 19, 8, 10);
  g.fillStyle(0x222222, 1); g.fillRect(8, 38, 3, 4); g.fillRect(14, 38, 3, 4); // shoes
  g.generateTexture("ada", 30, 44);
  // wisp
  g.clear();
  g.fillStyle(0x141024, 0.95); g.fillCircle(14, 14, 12);
  g.fillTriangle(4, 20, 24, 20, 14, 30);
  g.fillStyle(0xff5c5c, 1); g.fillCircle(10, 13, 2.2); g.fillCircle(18, 13, 2.2);
  g.generateTexture("wisp", 28, 32);
  // glow sprite (radial, for additive light + darkness erase)
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const cx = c.getContext("2d");
  const grad = cx.createRadialGradient(128, 128, 10, 128, 128, 128);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.55, "rgba(255,255,255,0.85)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  cx.fillStyle = grad; cx.fillRect(0, 0, 256, 256);
  scene.textures.addCanvas("glow", c);
  g.destroy();
}

function makeSkyline(scene, key, color, seed, litWindows) {
  const rnd = new Phaser.Math.RandomDataGenerator([seed]);
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const W = 960, H = 300;
  let x = 0;
  while (x < W) {
    const bw = rnd.between(40, 110), bh = rnd.between(70, 240);
    g.fillStyle(color, 1); g.fillRect(x, H - bh, bw, bh);
    if (rnd.frac() < 0.4) { // water tank / mast
      g.fillRect(x + bw / 2 - 2, H - bh - 26, 4, 26);
      g.fillCircle(x + bw / 2, H - bh - 28, 7);
    }
    if (litWindows) {
      g.fillStyle(0xffd94d, 0.75);
      for (let i = 0; i < 6; i++) if (rnd.frac() < 0.5) g.fillRect(x + rnd.between(5, bw - 9), H - bh + rnd.between(8, Math.max(10, bh - 16)), 4, 5);
    }
    x += bw + rnd.between(2, 14);
  }
  g.generateTexture(key, W, H);
  g.destroy();
}

// ---------- Boot ----------
class BootScene extends Phaser.Scene {
  constructor() { super("Boot"); }
  create() {
    Save.load();
    makeTextures(this);
    WORLDS.forEach((w, i) => {
      makeSkyline(this, "sky-far-" + i, w.far, "far" + i, false);
      makeSkyline(this, "sky-near-" + i, w.near, "near" + i, true);
    });
    this.scene.start("Title");
  }
}

// ---------- Title ----------
class TitleScene extends Phaser.Scene {
  constructor() { super("Title"); }
  create() {
    Snd.stopAmbient();
    const w = WORLDS[0];
    this.cameras.main.setBackgroundColor(w.sky);
    this.add.tileSprite(0, VIEW_H - 150, VIEW_W, 300, "sky-far-0").setOrigin(0, 0.5).setAlpha(0.8);
    this.add.tileSprite(0, VIEW_H - 90, VIEW_W, 300, "sky-near-0").setOrigin(0, 0.5);
    // moon + glow
    this.add.image(820, 80, "glow").setScale(0.7).setTint(0xfff3b0).setAlpha(0.5);
    this.add.circle(820, 80, 26, 0xf5eed0);
    const ada = this.add.image(150, VIEW_H - 120, "ada").setScale(2.4);
    this.add.image(150 + 42, VIEW_H - 120 + 20, "glow").setScale(1.1).setTint(0xffc46b).setAlpha(0.55).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: ada, y: ada.y - 6, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });

    this.add.text(VIEW_W / 2, 92, "BLACKOUT!", { fontFamily: "Arial Black, Arial", fontSize: "76px", color: "#ffd94d", stroke: "#1c2442", strokeThickness: 8 }).setOrigin(0.5);
    this.add.text(VIEW_W / 2, 152, "Your lantern makes the ground real.", { fontFamily: "Arial", fontSize: "22px", color: "#cfe0ff" }).setOrigin(0.5);
    this.add.text(VIEW_W / 2, 196, "NEPA took the light again. Ada, 12, has her grandfather's lantern\nand 12 generators to relight across Lagos.", { fontFamily: "Arial", fontSize: "17px", color: "#9db1dd", align: "center", lineSpacing: 5 }).setOrigin(0.5);

    const btn = (x, y, label, cb, size = "26px") => {
      const t = this.add.text(x, y, label, { fontFamily: "Arial Black, Arial", fontSize: size, color: "#0b1026", backgroundColor: "#ffd94d", padding: { x: 22, y: 10 } })
        .setOrigin(0.5).setInteractive({ useHandCursor: true });
      t.on("pointerover", () => t.setBackgroundColor("#ffe98a"));
      t.on("pointerout", () => t.setBackgroundColor("#ffd94d"));
      t.on("pointerdown", () => { Snd.init(); Snd.resume(); Snd.click(); cb(); });
      return t;
    };
    btn(VIEW_W / 2, 300, "▶  START", () => this.scene.start("Game", { level: 0 }));
    btn(VIEW_W / 2, 364, "LEVELS", () => this.showLevels(), "20px");
    btn(VIEW_W / 2, 418, "HOW TO PLAY", () => this.showHelp(), "20px");
    const stars = Save.totalStars();
    this.add.text(VIEW_W / 2, 478, `★ ${stars} / 36    ·    Levels unlocked: ${Save.data.unlocked} / 12`, { fontFamily: "Arial", fontSize: "16px", color: "#ffd94d" }).setOrigin(0.5);
    this.add.text(VIEW_W / 2, 512, "Keyboard + mouse · touch buttons on mobile · M = mute", { fontFamily: "Arial", fontSize: "13px", color: "#7286b3" }).setOrigin(0.5);

    this.input.keyboard.on("keydown-M", () => this.toggleMute());
    this.input.keyboard.on("keydown-SPACE", () => { Snd.init(); Snd.resume(); this.scene.start("Game", { level: 0 }); });
    this.input.keyboard.on("keydown-ENTER", () => { Snd.init(); Snd.resume(); this.scene.start("Game", { level: 0 }); });
  }
  toggleMute() {
    Snd.muted = !Snd.muted; Save.data.muted = Snd.muted; Save.store();
    if (Snd.muted) Snd.stopAmbient();
  }
  panel() {
    const c = this.add.container(0, 0).setDepth(50);
    const bg = this.add.rectangle(VIEW_W / 2, VIEW_H / 2, 640, 420, 0x0e1430, 0.97).setStrokeStyle(2, 0xffd94d);
    c.add(bg);
    const close = this.add.text(VIEW_W / 2 + 290, VIEW_H / 2 - 190, "✕", { fontFamily: "Arial", fontSize: "26px", color: "#ffd94d" }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    close.on("pointerdown", () => c.destroy());
    c.add(close);
    return c;
  }
  showLevels() {
    const c = this.panel();
    c.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 170, "SELECT LEVEL", { fontFamily: "Arial Black, Arial", fontSize: "28px", color: "#ffd94d" }).setOrigin(0.5));
    for (let i = 0; i < 12; i++) {
      const col = i % 4, row = Math.floor(i / 4);
      const x = VIEW_W / 2 - 210 + col * 140, y = VIEW_H / 2 - 90 + row * 92;
      const unlocked = i < Save.data.unlocked;
      const st = Save.data.stars[i] || 0;
      const t = this.add.text(x, y, `${i + 1}\n${"★".repeat(st)}${"☆".repeat(3 - st)}`, {
        fontFamily: "Arial Black, Arial", fontSize: "20px", align: "center",
        color: unlocked ? "#0b1026" : "#5a6a94", backgroundColor: unlocked ? "#ffd94d" : "#232c4f", padding: { x: 16, y: 8 },
      }).setOrigin(0.5);
      if (unlocked) {
        t.setInteractive({ useHandCursor: true });
        t.on("pointerdown", () => { Snd.click(); this.scene.start("Game", { level: i }); });
      }
      c.add(t);
      c.add(this.add.text(x, y + 38, WORLDS[LEVELS[i].world].name.split(" ")[0], { fontFamily: "Arial", fontSize: "11px", color: "#9db1dd" }).setOrigin(0.5));
    }
  }
  showHelp() {
    const c = this.panel();
    const lines = [
      "HOW TO PLAY", "",
      "Move:  ← →  or  A / D        Jump:  SPACE / W / ↑",
      "Touch: on-screen buttons.  Pause: P or Esc.  Mute: M.", "",
      "• Ghost platforms are solid ONLY inside your lantern light.",
      "• Your lantern burns oil — light shrinks as oil runs out.",
      "  At zero oil, the darkness drains your health.",
      "• Kerosene cans refill oil. Braziers refill, heal and checkpoint.",
      "• Dark wisps cannot enter your light. Push them back with it.",
      "• Reach the generator to relight the street. 12 in all.",
      "• Stars (3 per level) are optional — for explorers.",
    ];
    c.add(this.add.text(VIEW_W / 2, VIEW_H / 2, lines.join("\n"), { fontFamily: "Arial", fontSize: "18px", color: "#e6efff", align: "center", lineSpacing: 8 }).setOrigin(0.5));
  }
}

// ---------- Game ----------
class GameScene extends Phaser.Scene {
  constructor() { super("Game"); }

  init(data) { this.levelIdx = data.level || 0; }

  create() {
    Snd.init(); Snd.resume();
    const L = LEVELS[this.levelIdx];
    const W = WORLDS[L.world];
    this.world = W;
    this.cameras.main.setBackgroundColor(W.sky);
    Snd.ambient(L.world);

    const rows = L.map.length, cols = L.map[0].length;
    this.levelW = cols * TILE; this.levelH = rows * TILE;
    this.physics.world.setBounds(0, 0, this.levelW, this.levelH + 200);
    this.cameras.main.setBounds(0, 0, Math.max(this.levelW, VIEW_W), this.levelH);

    // parallax skylines (fixed, tiled)
    this.farSky = this.add.tileSprite(0, 0, VIEW_W, VIEW_H, "sky-far-" + L.world).setOrigin(0).setScrollFactor(0).setDepth(-3).setAlpha(0.85);
    this.farSky.tilePositionY = 300 - VIEW_H + 120;
    this.nearSky = this.add.tileSprite(0, 0, VIEW_W, VIEW_H, "sky-near-" + L.world).setOrigin(0).setScrollFactor(0).setDepth(-2);
    this.nearSky.tilePositionY = 300 - VIEW_H + 60;
    // sky stars
    const starG = this.add.graphics().setScrollFactor(0).setDepth(-4);
    const rnd = new Phaser.Math.RandomDataGenerator(["stars" + this.levelIdx]);
    starG.fillStyle(0xffffff, 0.8);
    for (let i = 0; i < 70; i++) starG.fillCircle(rnd.between(0, VIEW_W), rnd.between(0, 260), rnd.frac() < 0.2 ? 2 : 1);
    this.add.circle(880, 56, 20, 0xf5eed0).setScrollFactor(0).setDepth(-4);

    this.solids = this.physics.add.staticGroup();
    this.ghosts = [];       // {img, body, x0, moving, phase, solidUntil}
    this.spikes = this.physics.add.staticGroup();
    this.oils = this.physics.add.staticGroup();
    this.stars = this.physics.add.staticGroup();
    this.braziers = [];
    this.wisps = [];
    this.spawn = { x: 64, y: 64 };
    this.generator = null;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ch = L.map[r][c];
        const x = c * TILE + TILE / 2, y = r * TILE + TILE / 2;
        if (ch === "#") this.solids.create(x, y, "tile");
        else if (ch === "G") this.addGhost(x, y, false);
        else if (ch === "M") { this.addGhost(x - TILE, y, true); this.addGhost(x, y, true); this.addGhost(x + TILE, y, true); }
        else if (ch === "^") this.spikes.create(x, y, "spike");
        else if (ch === "o") { const o = this.oils.create(x, y + 2, "oil"); o.body.setSize(18, 22); o.refreshBody(); }
        else if (ch === "*") { const s = this.stars.create(x, y, "star"); s.body.setSize(20, 20); s.refreshBody(); this.tweens.add({ targets: s, y: y - 5, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" }); }
        else if (ch === "B") { const b = this.add.image(x, y + 2, "brazier").setDepth(2); this.braziers.push({ x, y: y + 2, img: b, lit: false }); }
        else if (ch === "E") { this.generator = this.physics.add.staticImage(x, y - 10, "generator").setDepth(2); }
        else if (ch === "P") this.spawn = { x, y };
        else if (ch === "W") this.addWisp(x, y);
      }
    }
    // group moving-ghost tiles that share a center: mark group center for oscillation
    this.ghosts.forEach((gh) => { if (gh.moving) { gh.cx = gh.baseX; } });

    // player
    this.player = this.physics.add.sprite(this.spawn.x, this.spawn.y, "ada").setDepth(5);
    this.player.body.setSize(18, 40);
    this.player.setCollideWorldBounds(false);
    this.checkpoint = { x: this.spawn.x, y: this.spawn.y };
    this.health = 100; this.oil = 100; this.starsGot = 0;
    this.invulnUntil = 0; this.finished = false; this.dead = false;
    this.elapsedMs = 0; // active-play time only (excludes pause / game-over / win panel)

    this.physics.add.collider(this.player, this.solids);
    this.bindWispOverlaps();
    this.ghosts.forEach((gh) => this.physics.add.collider(this.player, gh.img));
    this.physics.add.overlap(this.player, this.oils, (p, o) => { o.destroy(); this.oil = Math.min(100, this.oil + 45); Snd.oil(); this.floatText(p.x, p.y - 30, "+ OIL", "#ffd94d"); });
    this.physics.add.overlap(this.player, this.stars, (p, s) => { s.destroy(); this.starsGot++; Snd.star(); this.floatText(p.x, p.y - 30, "★", "#ffd94d"); });
    this.physics.add.overlap(this.player, this.spikes, () => this.hurt(25, true));
    if (this.generator) this.physics.add.overlap(this.player, this.generator, () => this.relight());

    // light glow + darkness overlay
    this.glow = this.add.image(0, 0, "glow").setTint(0xffc46b).setAlpha(0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(8);
    this.dark = this.add.renderTexture(0, 0, VIEW_W, VIEW_H).setOrigin(0).setScrollFactor(0).setDepth(9);
    this.fireflies = this.add.particles(0, 0, "glow", {
      speed: { min: 4, max: 16 }, lifespan: 2600, quantity: 1, frequency: 260,
      scale: { start: 0.05, end: 0 }, alpha: { start: 0.7, end: 0 }, tint: 0xffe98a, blendMode: "ADD",
    }).setDepth(7);
    this.fireflies.startFollow(this.player, 0, 0, false);
    this.fireflies.setEmitZone({ source: new Phaser.Geom.Circle(0, 0, 90), type: "random", quantity: 1 });

    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.setDeadzone(160, 90);

    this.buildHUD(L);
    this.buildTouchControls();
    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys("W,A,S,D,SPACE,P,ESC,M,R");
    this.coyoteUntil = 0; this.jumpBufferedUntil = 0; this.wasGrounded = false;
    this.input.keyboard.on("keydown-P", () => this.togglePause());
    this.input.keyboard.on("keydown-ESC", () => this.togglePause());
    this.input.keyboard.on("keydown-M", () => { Snd.muted = !Snd.muted; Save.data.muted = Snd.muted; Save.store(); if (Snd.muted) Snd.stopAmbient(); else Snd.ambient(L.world); });
    this.input.keyboard.on("keydown-R", () => { if (!this.finished) this.scene.restart({ level: this.levelIdx }); });

    // intro card
    const intro = this.add.container(0, 0).setDepth(60).setScrollFactor(0);
    intro.add(this.add.rectangle(VIEW_W / 2, 120, 760, 92, 0x0e1430, 0.92).setStrokeStyle(2, 0xffd94d));
    intro.add(this.add.text(VIEW_W / 2, 104, `${L.name}  ·  ${W.name}`, { fontFamily: "Arial Black, Arial", fontSize: "24px", color: "#ffd94d" }).setOrigin(0.5));
    intro.add(this.add.text(VIEW_W / 2, 140, L.hint, { fontFamily: "Arial", fontSize: "15px", color: "#cfe0ff" }).setOrigin(0.5));
    this.time.delayedCall(3400, () => this.tweens.add({ targets: intro, alpha: 0, duration: 500, onComplete: () => intro.destroy() }));
  }

  addGhost(x, y, moving) {
    const img = this.physics.add.staticImage(x, y, "ghost").setDepth(1);
    img.setAlpha(0.25);
    const gh = { img, baseX: x, y, moving, phase: (x / TILE) % 3, solidUntil: 0, lastX: x };
    this.ghosts.push(gh);
    return gh;
  }

  addWisp(x, y) {
    const w = this.physics.add.sprite(x, y, "wisp").setDepth(4);
    w.body.setAllowGravity(false);
    w.setData({ dir: 1, homeX: x, range: 110, speed: 55 });
    this.wisps.push(w);
  }

  bindWispOverlaps() {
    this.wisps.forEach((w) => {
      this.physics.add.overlap(this.player, w, () => {
        if (this.time.now < this.invulnUntil || this.finished || this.dead) return;
        this.hurt(20, false);
        const dir = this.player.x < w.x ? -1 : 1;
        this.player.setVelocity(dir * 260, -240);
      });
    });
  }

  buildHUD(L) {
    const hud = this.add.container(0, 0).setDepth(40).setScrollFactor(0);
    hud.add(this.add.rectangle(8, 8, 320, 64, 0x0e1430, 0.75).setOrigin(0).setStrokeStyle(1, 0x3d4a7a));
    hud.add(this.add.text(18, 14, "♥", { fontFamily: "Arial", fontSize: "15px", color: "#ff5c8a" }));
    this.hpBar = this.add.rectangle(40, 16, 150, 12, 0xff5c8a).setOrigin(0);
    hud.add(this.hpBar);
    hud.add(this.add.text(18, 38, "🔥", { fontFamily: "Arial", fontSize: "13px" }));
    this.oilBar = this.add.rectangle(40, 40, 150, 12, 0xffb84d).setOrigin(0);
    hud.add(this.oilBar);
    this.hudStars = this.add.text(206, 14, "★ 0/3", { fontFamily: "Arial Black, Arial", fontSize: "16px", color: "#ffd94d" });
    hud.add(this.hudStars);
    this.hudTime = this.add.text(206, 38, "0:00", { fontFamily: "Arial", fontSize: "15px", color: "#cfe0ff" });
    hud.add(this.hudTime);
    hud.add(this.add.text(VIEW_W / 2, 16, L.name, { fontFamily: "Arial Black, Arial", fontSize: "17px", color: "#e6efff", stroke: "#0b1026", strokeThickness: 3 }).setOrigin(0.5, 0));
    // Scene-level (not in the scrollFactor-0 HUD container) so its hit area
    // stays aligned with the drawn icon when the camera scrolls.
    const pauseBtn = this.add.text(VIEW_W - 16, 12, "❚❚", { fontFamily: "Arial", fontSize: "20px", color: "#ffd94d", backgroundColor: "#0e1430", padding: { x: 8, y: 4 } }).setOrigin(1, 0).setScrollFactor(0).setDepth(41).setInteractive({ useHandCursor: true });
    pauseBtn.on("pointerdown", () => this.togglePause());
    this.pauseBtn = pauseBtn;
  }

  buildTouchControls() {
    this.touch = { left: false, right: false, jump: false };
    const mk = (x, y, label, key) => {
      const t = this.add.text(x, y, label, { fontFamily: "Arial Black, Arial", fontSize: "26px", color: "#ffd94d", backgroundColor: "#0e1430", padding: { x: 16, y: 12 } })
        .setOrigin(0.5).setScrollFactor(0).setDepth(45).setAlpha(0.85).setInteractive();
      t.on("pointerdown", () => { this.touch[key] = true; });
      t.on("pointerup", () => { this.touch[key] = false; });
      t.on("pointerout", () => { this.touch[key] = false; });
      return t;
    };
    mk(56, VIEW_H - 52, "◀", "left");
    mk(140, VIEW_H - 52, "▶", "right");
    mk(VIEW_W - 64, VIEW_H - 52, "▲", "jump");
  }

  floatText(x, y, msg, color) {
    const t = this.add.text(x, y, msg, { fontFamily: "Arial Black, Arial", fontSize: "16px", color, stroke: "#0b1026", strokeThickness: 3 }).setOrigin(0.5).setDepth(30);
    this.tweens.add({ targets: t, y: y - 26, alpha: 0, duration: 800, onComplete: () => t.destroy() });
  }

  hurt(amount, respawn) {
    if (this.time.now < this.invulnUntil || this.finished || this.dead) return;
    this.health -= amount;
    this.invulnUntil = this.time.now + 900;
    Snd.hurt();
    this.cameras.main.shake(120, 0.006);
    this.player.setTint(0xff8888);
    this.time.delayedCall(180, () => this.player.clearTint());
    if (this.health <= 0) { this.gameOver(); return; }
    if (respawn) {
      this.player.setPosition(this.checkpoint.x, this.checkpoint.y);
      this.player.setVelocity(0, 0);
      this.oil = Math.max(this.oil, 40);
    }
  }

  gameOver() {
    this.dead = true;
    Snd.gameover(); Snd.stopAmbient();
    this.player.setTint(0x666688);
    const c = this.add.container(0, 0).setDepth(70).setScrollFactor(0);
    c.add(this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x05070f, 0.72));
    c.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 70, "THE DARK WINS... THIS TIME", { fontFamily: "Arial Black, Arial", fontSize: "34px", color: "#ff8aa5" }).setOrigin(0.5));
    c.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 26, "Ada's lantern went out. Relight it and try again.", { fontFamily: "Arial", fontSize: "17px", color: "#cfe0ff" }).setOrigin(0.5));
    this.menuBtn(c, VIEW_W / 2, VIEW_H / 2 + 40, "↻  TRY AGAIN", () => this.scene.restart({ level: this.levelIdx }));
    this.menuBtn(c, VIEW_W / 2, VIEW_H / 2 + 104, "MENU", () => this.scene.start("Title"));
  }

  menuBtn(container, x, y, label, cb) {
    // Scene-level (NOT inside the scrollFactor-0 container): Phaser 3.60
    // hit-tests interactive Container children with the camera scroll applied,
    // so clicks miss by the scroll offset once the camera has moved.
    const t = this.add.text(x, y, label, { fontFamily: "Arial Black, Arial", fontSize: "22px", color: "#0b1026", backgroundColor: "#ffd94d", padding: { x: 20, y: 9 } })
      .setOrigin(0.5).setScrollFactor(0).setDepth(71).setInteractive({ useHandCursor: true });
    t.on("pointerover", () => t.setBackgroundColor("#ffe98a"));
    t.on("pointerout", () => t.setBackgroundColor("#ffd94d"));
    t.on("pointerdown", () => { Snd.click(); cb(); });
    if (container) (container._btns = container._btns || []).push(t);
    return t;
  }

  destroyOverlay(c) {
    if (!c) return;
    (c._btns || []).forEach((b) => b.destroy());
    c.destroy();
  }

  togglePause() {
    if (this.finished || this.dead) return;
    if (this.paused) {
      this.paused = false;
      this.physics.world.resume();
      this.destroyOverlay(this.pauseUI);
      this.pauseUI = null;
    } else {
      this.paused = true;
      this.physics.world.pause();
      const c = this.add.container(0, 0).setDepth(70).setScrollFactor(0);
      c.add(this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x05070f, 0.7));
      c.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 80, "PAUSED", { fontFamily: "Arial Black, Arial", fontSize: "36px", color: "#ffd94d" }).setOrigin(0.5));
      this.menuBtn(c, VIEW_W / 2, VIEW_H / 2 - 10, "RESUME", () => this.togglePause());
      this.menuBtn(c, VIEW_W / 2, VIEW_H / 2 + 54, "RESTART LEVEL", () => { this.paused = false; this.physics.world.resume(); this.scene.restart({ level: this.levelIdx }); });
      this.menuBtn(c, VIEW_W / 2, VIEW_H / 2 + 118, "MENU", () => { this.paused = false; this.physics.world.resume(); this.scene.start("Title"); });
      this.pauseUI = c;
    }
  }

  relight() {
    if (this.finished || this.dead) return;
    this.finished = true;
    Snd.generator(); Snd.stopAmbient();
    this.player.setVelocity(0, 0);
    const secs = Math.floor(this.elapsedMs / 1000);
    // save
    const prevStars = Save.data.stars[this.levelIdx] || 0;
    Save.data.stars[this.levelIdx] = Math.max(prevStars, this.starsGot);
    const prevBest = Save.data.best[this.levelIdx];
    if (!prevBest || secs < prevBest) Save.data.best[this.levelIdx] = secs;
    Save.data.unlocked = Math.max(Save.data.unlocked, Math.min(12, this.levelIdx + 2));
    Save.store();
    // celebration: sparks + lights come on (darkness fades)
    const sparks = this.add.particles(this.generator.x, this.generator.y, "glow", {
      speed: { min: 40, max: 180 }, lifespan: 900, quantity: 26, scale: { start: 0.12, end: 0 },
      tint: [0xffd94d, 0xff9d3d, 0xfff3b0], blendMode: "ADD", emitting: false,
    }).setDepth(15);
    sparks.explode(40);
    this.tweens.add({ targets: this.dark, alpha: 0.25, duration: 1200 });
    this.cameras.main.flash(400, 255, 220, 130);
    this.time.delayedCall(1100, () => {
      if (this.levelIdx === 11) { this.scene.start("Win"); return; }
      const c = this.add.container(0, 0).setDepth(70).setScrollFactor(0);
      c.add(this.add.rectangle(VIEW_W / 2, VIEW_H / 2, 520, 330, 0x0e1430, 0.96).setStrokeStyle(2, 0xffd94d));
      c.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 118, "💡 GENERATOR RELIT!", { fontFamily: "Arial Black, Arial", fontSize: "30px", color: "#ffd94d" }).setOrigin(0.5));
      const mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, "0");
      c.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 62, `Stars  ${"★".repeat(this.starsGot)}${"☆".repeat(3 - this.starsGot)}      Time  ${mm}:${ss}`, { fontFamily: "Arial", fontSize: "19px", color: "#e6efff" }).setOrigin(0.5));
      c.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 26, `${this.levelIdx + 1} of 12 generators lit`, { fontFamily: "Arial", fontSize: "15px", color: "#9db1dd" }).setOrigin(0.5));
      this.menuBtn(c, VIEW_W / 2, VIEW_H / 2 + 34, "NEXT  ▶", () => this.scene.start("Game", { level: this.levelIdx + 1 }));
      this.menuBtn(c, VIEW_W / 2 - 130, VIEW_H / 2 + 98, "REPLAY", () => this.scene.restart({ level: this.levelIdx }));
      this.menuBtn(c, VIEW_W / 2 + 130, VIEW_H / 2 + 98, "MENU", () => this.scene.start("Title"));
    });
  }

  update(time, deltaMs) {
    if (this.paused) return;
    if (!this.finished && !this.dead) this.elapsedMs += Math.min(deltaMs, 100);
    const dt = Math.min(deltaMs, 50) / 1000;
    const p = this.player;
    const cam = this.cameras.main;
    this.farSky.tilePositionX = cam.scrollX * 0.25;
    this.nearSky.tilePositionX = cam.scrollX * 0.5;

    // lantern radius from oil
    const radius = 70 + this.oil * 1.15; // 70..185

    // moving ghost platforms (grouped by phase from map M tiles)
    this.ghosts.forEach((gh) => {
      if (!gh.moving) return;
      const off = Math.sin(time / 900 + gh.phase) * 56;
      const nx = gh.baseX + off;
      const dx = nx - gh.lastX;
      gh.img.x = nx; gh.img.refreshBody();
      // carry player standing on it
      if (p.body.touching.down && Math.abs(p.y + 22 - (gh.y - TILE / 2)) < 10 && Math.abs(p.x - nx) < 56) p.x += dx;
      gh.lastX = nx;
    });

    // ghost solidity: solid iff in light (with 0.5s memory)
    this.ghosts.forEach((gh) => {
      const d = Phaser.Math.Distance.Between(p.x, p.y, gh.img.x, gh.y);
      if (d <= radius + 46) gh.solidUntil = time + 500;
      const solid = time <= gh.solidUntil;
      gh.img.body.enable = solid;
      gh.img.setAlpha(solid ? 0.95 : 0.22);
    });

    if (!this.finished && !this.dead) {
      // input
      const left = this.cursors.left.isDown || this.keys.A.isDown || this.touch.left;
      const right = this.cursors.right.isDown || this.keys.D.isDown || this.touch.right;
      const jumpDown = this.cursors.up.isDown || this.keys.W.isDown || this.keys.SPACE.isDown || this.touch.jump;
      const grounded = p.body.blocked.down || p.body.touching.down;
      if (grounded) { this.coyoteUntil = time + 110; if (!this.wasGrounded && p.body.velocity.y >= 0) Snd.land(); }
      this.wasGrounded = grounded;
      if (jumpDown && !this.jumpHeld) this.jumpBufferedUntil = time + 120;
      this.jumpHeld = jumpDown;

      const SPEED = 235;
      if (left) { p.setVelocityX(-SPEED); p.setFlipX(true); }
      else if (right) { p.setVelocityX(SPEED); p.setFlipX(false); }
      else p.setVelocityX(0);

      if (time <= this.jumpBufferedUntil && time <= this.coyoteUntil) {
        p.setVelocityY(-465);
        this.jumpBufferedUntil = 0; this.coyoteUntil = 0;
        Snd.jump();
      }
      // variable jump height
      if (!jumpDown && p.body.velocity.y < -180) p.setVelocityY(-180);

      // oil + darkness drain
      this.oil = Math.max(0, this.oil - 1.55 * dt);
      if (this.oil <= 0) {
        this.health -= 7 * dt;
        if (this.health <= 0) { this.health = 0; this.gameOver(); }
      }

      // braziers
      this.braziers.forEach((b) => {
        if (Math.abs(p.x - b.x) < 30 && Math.abs(p.y - b.y) < 40) {
          if (!b.lit || this.checkpoint.x !== b.x) {
            b.lit = true;
            this.checkpoint = { x: b.x, y: b.y - 20 };
            this.oil = 100;
            this.health = Math.min(100, this.health + 25);
            Snd.checkpoint();
            this.floatText(b.x, b.y - 44, "CHECKPOINT", "#ffb84d");
          } else {
            this.oil = Math.min(100, this.oil + 30 * dt);
          }
        }
      });

      // wisps: patrol; cannot enter light
      this.wisps.forEach((w) => {
        const d = w.data.values;
        const distP = Phaser.Math.Distance.Between(p.x, p.y, w.x, w.y);
        if (distP < radius + 34) {
          const dir = w.x < p.x ? -1 : 1;
          w.setVelocityX(dir * 130);
        } else {
          w.setVelocityX(d.dir * d.speed);
          if (Math.abs(w.x - d.homeX) > d.range) d.dir *= -1;
        }
        w.y += Math.sin(time / 240 + d.homeX) * 0.4;
      });

      // fell out of the world
      if (p.y > this.levelH + 60) this.hurt(20, true);
    }

    // light rendering
    const sx = p.x - cam.scrollX, sy = p.y - cam.scrollY;
    this.glow.setPosition(p.x, p.y + 4);
    const gs = (radius * 2) / 256;
    this.glow.setScale(gs);
    this.dark.clear();
    this.dark.fill(0x04060f, this.finished ? 0.55 : 0.86);
    this.dark.erase("glow", sx - 128 * gs, sy - 128 * gs, undefined, gs, gs);
    this.braziers.forEach((b) => {
      const bx = b.x - cam.scrollX, by = b.y - cam.scrollY;
      if (bx > -80 && bx < VIEW_W + 80) this.dark.erase("glow", bx - 42, by - 42, undefined, 0.33, 0.33);
    });
    if (this.generator) {
      const gx = this.generator.x - cam.scrollX, gy = this.generator.y - cam.scrollY;
      const flick = 0.3 + Math.sin(time / 160) * 0.04;
      this.dark.erase("glow", gx - 64 * flick * 2, gy - 64 * flick * 2, undefined, flick * 2, flick * 2);
    }

    // HUD
    this.hpBar.width = Math.max(0, this.health * 1.5);
    this.oilBar.width = Math.max(0, this.oil * 1.5);
    this.oilBar.fillColor = this.oil < 25 ? 0xff5c5c : 0xffb84d;
    this.hudStars.setText(`★ ${this.starsGot}/3`);
    const secs = Math.floor(this.elapsedMs / 1000);
    this.hudTime.setText(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`);
  }
}

// ---------- Win ----------
class WinScene extends Phaser.Scene {
  constructor() { super("Win"); }
  create() {
    Snd.stopAmbient(); Snd.win();
    this.cameras.main.setBackgroundColor(0x14304d);
    this.add.tileSprite(0, VIEW_H - 150, VIEW_W, 300, "sky-far-2").setOrigin(0, 0.5);
    this.add.tileSprite(0, VIEW_H - 90, VIEW_W, 300, "sky-near-2").setOrigin(0, 0.5);
    // every window lit
    const g = this.add.graphics();
    const rnd = new Phaser.Math.RandomDataGenerator(["winlights"]);
    g.fillStyle(0xffd94d, 0.95);
    for (let i = 0; i < 240; i++) g.fillRect(rnd.between(10, VIEW_W - 14), rnd.between(VIEW_H - 210, VIEW_H - 30), 4, 5);
    this.add.image(VIEW_W / 2, VIEW_H / 2 - 60, "glow").setScale(2.6).setTint(0xffc46b).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD);
    this.add.image(VIEW_W / 2, VIEW_H / 2 - 60, "ada").setScale(3);
    this.add.text(VIEW_W / 2, 96, "💡 LAGOS LIGHTS UP!", { fontFamily: "Arial Black, Arial", fontSize: "46px", color: "#ffd94d", stroke: "#1c2442", strokeThickness: 6 }).setOrigin(0.5);
    const total = Save.totalStars();
    const totalTime = Object.values(Save.data.best).reduce((a, b) => a + b, 0);
    const mm = Math.floor(totalTime / 60), ss = String(totalTime % 60).padStart(2, "0");
    this.add.text(VIEW_W / 2, 160, `All 12 generators relit. Ada did it.\nStars: ${total} / 36      Best total time: ${mm}:${ss}`, { fontFamily: "Arial", fontSize: "19px", color: "#e6efff", align: "center", lineSpacing: 6 }).setOrigin(0.5);
    const btn = (y, label, cb) => {
      const t = this.add.text(VIEW_W / 2, y, label, { fontFamily: "Arial Black, Arial", fontSize: "22px", color: "#0b1026", backgroundColor: "#ffd94d", padding: { x: 20, y: 9 } }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      t.on("pointerdown", () => { Snd.click(); cb(); });
    };
    btn(VIEW_H / 2 + 90, "PLAY AGAIN", () => this.scene.start("Game", { level: 0 }));
    btn(VIEW_H / 2 + 154, "MENU", () => this.scene.start("Title"));
    const sparks = this.add.particles(VIEW_W / 2, VIEW_H / 2 - 60, "glow", {
      speed: { min: 30, max: 140 }, lifespan: 1400, quantity: 2, frequency: 120,
      scale: { start: 0.1, end: 0 }, tint: [0xffd94d, 0xff9d3d], blendMode: "ADD",
    });
    sparks.setEmitZone({ source: new Phaser.Geom.Circle(0, 0, 260), type: "random", quantity: 2 });
  }
}

// ---------- boot ----------
new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: VIEW_W,
  height: VIEW_H,
  backgroundColor: "#0b1026",
  physics: { default: "arcade", arcade: { gravity: { y: 950 }, debug: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, GameScene, WinScene],
});
