(() => {
    'use strict';

    const W = 1280,
        H = 720;
    const LAYER_KEYS = ['core', 'iris', 'inner', 'shell', 'caps', 'band', 'streak', 'arcs'];
    const PALETTES = {
        ember: {
            rgb: [255, 154, 61],
            hex: '#ff9a3d'
        },
        ocean: {
            rgb: [61, 180, 255],
            hex: '#3db4ff'
        },
        aurora: {
            rgb: [61, 255, 180],
            hex: '#3dffb4'
        },
        ice: {
            rgb: [191, 233, 255],
            hex: '#bfe9ff'
        }
    };
    const PRESET_PALETTE = {
        jarvis: 'ember',
        skynet: 'ocean',
        minimal: 'ice'
    };
    const SLIDERS = [
  ['density', 'DENSITY', 0.3, 2, 0.05],
  ['glow', 'GLOW', 0, 2.5, 0.05],
  ['speed', 'SPEED', 0, 3, 0.05],
  ['brightness', 'BRIGHT', 0.3, 2, 0.05],
  ['coreRadius', 'CORE R', 0.3, 1.5, 0.05]
];
    const DEFAULTS = {
        preset: 'jarvis',
        palette: 'ember',
        state: 'idle',
        density: 1,
        glow: 1,
        speed: 1,
        brightness: 1,
        coreRadius: 0.95,
        seed: 7,
        interactive: true,
        autoRotate: true,
        layers: Object.fromEntries(LAYER_KEYS.map(k => [k, true]))
    };
    const cur = JSON.parse(JSON.stringify(DEFAULTS));

    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const rnd = (a, b) => a + Math.random() * (b - a);
    const pad = (n, l = 2) => String(n).padStart(l, '0');

    let orb = null,
        orbOK = false;

    function makeOrb() {
        if (orb && orb.destroy) {
            try {
                orb.destroy();
            } catch (e) {}
        }
        orb = null;
        orbOK = false;
        if (typeof window.HoloOrb !== 'function') return;
        try {
            orb = new HoloOrb({
                container: '#orb',
                preset: cur.preset,
                palette: cur.palette,
                density: cur.density,
                glow: cur.glow,
                speed: cur.speed,
                brightness: cur.brightness,
                coreRadius: cur.coreRadius,
                seed: cur.seed,
                layers: cur.layers,
                interactive: cur.interactive,
                autoRotate: cur.autoRotate,
                state: cur.state
            });
            orbOK = !!orb.ok;
        } catch (e) {
            console.error(e);
        }
    }

    function oset(o) {
        if (orbOK) orb.set(o);
    }

    const hud = $('#hud');
    const panels = [];

    function P(x, y, w, html, d, cls = '') {
        const el = document.createElement('div');
        el.className = 'p ' + cls;
        el.style.left = `calc(var(--u)*${x})`;
        el.style.top = `calc(var(--u)*${y})`;
        if (w) el.style.width = `calc(var(--u)*${w})`;
        el.innerHTML = html;
        el.dataset.d = d;
        hud.appendChild(el);
        panels.push(el);
        return el;
    }

    const sliderHTML = SLIDERS.map(([k, l, a, b, s]) =>
        `<div class="sl"><span class="dim">${l}</span><input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${cur[k]}"><output data-o="${k}">${(+cur[k]).toFixed(2)}</output></div>`).join('');
    const layerHTML = LAYER_KEYS.map(k =>
        `<div class="tg on2" data-layer="${k}"><span class="t">${k.toUpperCase()}</span><span class="k"></span></div>`).join('');
    const swatchHTML = Object.entries(PALETTES).map(([k, v]) =>
        `<div class="sw" data-pal="${k}" title="${k}" style="background:linear-gradient(135deg,${v.hex},#000 140%)"></div>`).join('');

    P(24, 14, 330, `<div class="hi" style="font-size:calc(var(--u)*13);letter-spacing:.2em">ARC.REACTOR</div><div class="dim">HOLO-ORB INTERFACE // BUILD <span id="bld">0.1.0</span></div>`, 0.3);
    P(926, 14, 330, `<div style="text-align:right"><span class="hi" id="clk">00:00:00</span><br><span class="dim">UPTIME <span id="upt">00:00:00</span> · FPS <span id="fps">--</span></span></div>`, 0.5);

    P(24, 70, 250, `<div class="box"><div class="h">NEURAL STATE<i>/ 01</i></div>
  <div class="row"><button class="btn act" data-state="idle">IDLE</button><button class="btn" data-state="thinking">THINK</button><button class="btn" data-state="speaking">SPEAK</button></div>
  <div class="dim">MODE&nbsp;&nbsp;<span class="hi" id="st">IDLE</span></div>
  <div class="dim">LEVEL&nbsp;<span class="hi n" id="lv">0.00</span></div></div>`, 1.0);

    P(24, 178, 250, `<div class="box"><div class="h">SPECTRUM<i>/ 02</i></div>
  <div class="row" style="justify-content:space-between">${swatchHTML}</div>
  <div class="row"><button class="btn act" data-preset="jarvis">JARVIS</button><button class="btn" data-preset="skynet">SKYNET</button><button class="btn" data-preset="minimal">MIN</button></div></div>`, 1.3);

    P(24, 288, 250, `<div class="box"><div class="h">SEED / INPUT<i>/ 03</i></div>
  <div class="dim" style="margin-bottom:calc(var(--u)*5)">SEED&nbsp;<span class="hi" id="sd">0007</span></div>
  <div class="row"><button class="btn" data-act="seed">RANDOMIZE</button><button class="btn" data-act="reset">RESET</button></div>
  <div class="tg on2" data-tg="interactive"><span class="t">POINTER REACT</span><span class="k"></span></div>
  <div class="tg on2" data-tg="autoRotate"><span class="t">AUTO ROTATE</span><span class="k"></span></div></div>`, 1.6);

    P(24, 448, 250, `<div class="box"><div class="h">TELEMETRY<i>/ 04</i></div>
  <div class="bar"><span class="dim">CORE</span><span class="tr"><b data-bar="0"></b></span><span data-bv="0">0%</span></div>
  <div class="bar"><span class="dim">FLUX</span><span class="tr"><b data-bar="1"></b></span><span data-bv="1">0%</span></div>
  <div class="bar"><span class="dim">LINK</span><span class="tr"><b data-bar="2"></b></span><span data-bv="2">0%</span></div>
  <div class="bar"><span class="dim">NEURAL</span><span class="tr"><b data-bar="3"></b></span><span data-bv="3">0%</span></div>
  <div class="vcols" id="vc">${'<b></b>'.repeat(16)}</div></div>`, 1.9);

    P(1006, 70, 250, `<div class="box"><div class="h">TUNING<i>/ 05</i></div>${sliderHTML}</div>`, 1.1);
    P(1006, 232, 250, `<div class="box"><div class="h">LAYERS<i>/ 06 · <span id="mask">FF</span></i></div><div class="grid2">${layerHTML}</div></div>`, 1.4);
    P(1006, 380, 250, `<div class="box"><div class="h">LIVE CONFIG<i>/ 07</i></div><div id="cfg"></div>
  <div class="row" style="margin:calc(var(--u)*6) 0 0"><button class="btn sm" data-act="copy">COPY JS</button><button class="btn sm" data-act="shot">SNAPSHOT</button></div></div>`, 1.7);

    P(318, 540, 644, `<div class="box"><div class="h">COMMAND CONSOLE<i>/ TYPE "help"</i></div>
  <div id="log"></div><div id="cmd"><span>&gt;</span><input id="inp" autocomplete="off" spellcheck="false" placeholder="ask J.A.R.V.I.S. or type a command…"></div></div>`, 2.1);

    const title = document.createElement('div');
    title.id = 'title';
    title.innerHTML = '<b>J.A.R.V.I.S.</b><small>JUST A RATHER VERY INTELLIGENT SYSTEM // ARC.REACTOR</small>';
    title.style.opacity = 0;
    hud.appendChild(title);
    panels.push(title);
    title.dataset.d = 0.8;

    const stageCSS = document.createElement('style');
    stageCSS.textContent = `#hud{left:50%;top:50%;right:auto;bottom:auto;width:calc(var(--u)*${W});height:calc(var(--u)*${H});transform:translate(-50%,-50%)}`;
    document.head.appendChild(stageCSS);

    const logEl = $('#log'),
        inp = $('#inp');
    const cfgEl = $('#cfg');

    function applyAccent() {
        const p = PALETTES[cur.palette] || PALETTES.ember;
        const r = document.documentElement.style;
        r.setProperty('--ac', p.hex);
        r.setProperty('--ac-rgb', p.rgb.join(','));
    }

    function maskHex() {
        return LAYER_KEYS.reduce((m, k, i) => m | (cur.layers[k] ? 1 << i : 0), 0).toString(16).toUpperCase().padStart(2, '0');
    }

    function syncUI() {
        $$('[data-state]').forEach(b => b.classList.toggle('act', b.dataset.state === cur.state));
        $$('[data-preset]').forEach(b => b.classList.toggle('act', b.dataset.preset === cur.preset));
        $$('[data-pal]').forEach(b => b.classList.toggle('act', b.dataset.pal === cur.palette));
        $$('[data-layer]').forEach(t => t.classList.toggle('on2', !!cur.layers[t.dataset.layer]));
        $$('[data-tg]').forEach(t => t.classList.toggle('on2', !!cur[t.dataset.tg]));
        SLIDERS.forEach(([k]) => {
            const i = $(`input[data-k="${k}"]`);
            i.value = cur[k];
            $(`[data-o="${k}"]`).textContent = (+cur[k]).toFixed(2);
        });
        $('#st').textContent = cur.state.toUpperCase();
        $('#sd').textContent = pad(cur.seed, 4);
        $('#mask').textContent = maskHex();
        applyAccent();
        renderCfg();
    }

    function renderCfg() {
        const L = (k, v) => `<span class="kk">${k}:</span> <span class="vv">${v}</span>`;
        cfgEl.innerHTML = [
    L('preset', `'${cur.preset}'`), L('palette', `'${cur.palette}'`), L('state', `'${cur.state}'`),
    L('density', (+cur.density).toFixed(2)), L('glow', (+cur.glow).toFixed(2)), L('speed', (+cur.speed).toFixed(2)),
    L('brightness', (+cur.brightness).toFixed(2)), L('coreRadius', (+cur.coreRadius).toFixed(2)),
    L('seed', cur.seed), L('layers', '0x' + maskHex())
  ].join('\n');
    }

    function cfgJS() {
        const lay = LAYER_KEYS.filter(k => !cur.layers[k]).map(k => `${k}:false`).join(', ');
        return `new HoloOrb({\n  container: '#orb',\n  preset: '${cur.preset}',\n  palette: '${cur.palette}',\n  density: ${(+cur.density).toFixed(2)},\n  glow: ${(+cur.glow).toFixed(2)},\n  speed: ${(+cur.speed).toFixed(2)},\n  brightness: ${(+cur.brightness).toFixed(2)},\n  coreRadius: ${(+cur.coreRadius).toFixed(2)},\n  seed: ${cur.seed},\n  interactive: ${cur.interactive},\n  autoRotate: ${cur.autoRotate},\n  layers: { ${lay} }\n});`;
    }

    function setState(s) {
        if (!['idle', 'thinking', 'speaking'].includes(s)) return false;
        cur.state = s;
        if (orbOK) orb.setState(s);
        if (s !== 'speaking' && orbOK) orb.setLevel(0);
        syncUI();
        return true;
    }

    function setPalette(p) {
        if (!PALETTES[p]) return false;
        cur.palette = p;
        oset({
            palette: p
        });
        syncUI();
        return true;
    }

    function setPreset(p) {
        if (!PRESET_PALETTE[p]) return false;
        cur.preset = p;
        cur.palette = PRESET_PALETTE[p];
        const pr = window.HoloOrb && HoloOrb.PRESETS && HoloOrb.PRESETS[p];
        LAYER_KEYS.forEach(k => cur.layers[k] = pr && pr.layers ? pr.layers[k] !== false : true);
        oset({
            preset: p,
            palette: cur.palette,
            layers: {
                ...cur.layers
            }
        });
        syncUI();
        return true;
    }

    function setSeed(n) {
        cur.seed = clamp(Math.round(+n) || 0, 0, 9999);
        oset({
            seed: cur.seed
        });
        syncUI();
    }

    function setLayer(k, v) {
        if (!LAYER_KEYS.includes(k)) return false;
        cur.layers[k] = v === undefined ? !cur.layers[k] : !!v;
        oset({
            layers: {
                ...cur.layers
            }
        });
        syncUI();
        return true;
    }

    function setNum(k, v) {
        const d = SLIDERS.find(s => s[0] === k);
        if (!d) return false;
        cur[k] = clamp(+v, d[2], d[3]);
        if (k === 'density') {
            clearTimeout(setNum.t);
            setNum.t = setTimeout(() => oset({
                density: cur.density
            }), 90);
        } else oset({
            [k]: cur[k]
        });
        $(`[data-o="${k}"]`).textContent = cur[k].toFixed(2);
        renderCfg();
        return true;
    }

    function setFlag(k, v) {
        cur[k] = v === undefined ? !cur[k] : !!v;
        oset({
            [k]: cur[k]
        });
        syncUI();
    }

    function resetAll() {
        Object.assign(cur, JSON.parse(JSON.stringify(DEFAULTS)));
        if (orbOK) {
            orb.set({
                preset: cur.preset,
                palette: cur.palette,
                density: cur.density,
                glow: cur.glow,
                speed: cur.speed,
                brightness: cur.brightness,
                coreRadius: cur.coreRadius,
                seed: cur.seed,
                layers: {
                    ...cur.layers
                },
                interactive: true,
                autoRotate: true
            });
            orb.setState('idle');
        }
        talk.stop();
        syncUI();
    }

    function say(txt, cls = 's') {
        const d = document.createElement('div');
        d.className = cls;
        d.textContent = txt;
        logEl.appendChild(d);
        while (logEl.children.length > 40) logEl.removeChild(logEl.firstChild);
        return d;
    }
    const REPLIES = [
  [/\b(hello|hi|hey|cze[sś][cć]|siema|yo)\b/i, 'Good evening, All systems nominal. The orb is yours.'],
  [/\b(who|kim jeste|what are you)\b/i, 'I am J.A.R.V.I.S. — a HoloOrb interface running on ARC.Reactor. No backend, no strings.'],
  [/\b(status|system|diagnos)/i, () => `Core temp ${$('[data-bv="0"]').textContent}, flux ${$('[data-bv="1"]').textContent}, link ${$('[data-bv="2"]').textContent}. Preset ${cur.preset}, palette ${cur.palette}, seed ${cur.seed}.`],
  [/\b(time|godzin|date)\b/i, () => `It is ${new Date().toLocaleTimeString()} on ${new Date().toLocaleDateString()}.`],
  [/\b(ARC|software|plugin)/i, 'arc.reactor ships tiny CDN plugins: border-beam, metal-fx, liquid-glass and this HoloOrb. One script tag, zero dependencies.'],
  [/\b(thanks|thank|dzi[eę]ki)/i, 'Always a pleasure. Shall I run a full diagnostic or just keep glowing?'],
  [/\b(joke|dowcip|funny)/i, 'I would tell a UDP joke, but you might not get it.']
];
    const FALLBACK = [
  'Processing complete. Though I suspect the real question is which palette suits your mood.',
  'Understood. I have routed that through the arc reactor and the answer is: more glow.',
  'Analysing… the probability of success is high. The probability of me staying modest is lower.',
  'Noted. Try "palette ocean", "preset skynet" or "seed random" for a different view.'
];
    const talk = {
        tm: null,
        raf: 0,
        active: false,
        stop() {
            clearTimeout(this.tm);
            this.active = false;
        },
        async reply(text) {
            this.stop();
            this.active = true;
            setState('thinking');
            await new Promise(r => this.tm = setTimeout(r, rnd(900, 1600)));
            if (!this.active) return;
            let out = FALLBACK[Math.floor(Math.random() * FALLBACK.length)];
            for (const [re, a] of REPLIES)
                if (re.test(text)) {
                    out = typeof a === 'function' ? a() : a;
                    break;
                }
            setState('speaking');
            const line = say('', 'a');
            let i = 0;
            const tick = () => {
                if (!this.active) return;
                i = Math.min(out.length, i + 1);
                line.textContent = out.slice(0, i);
                if (i < out.length) this.tm = setTimeout(tick, 26);
                else this.tm = setTimeout(() => {
                    this.active = false;
                    setState('idle');
                }, 700);
            };
            tick();
        }
    };
    const CMDS = {
        help() {
            say('state idle|thinking|speaking · palette ember|ocean|aurora|ice · preset jarvis|skynet|minimal\nseed <n|random> · layer <name> [on|off] · set <density|glow|speed|brightness|coreRadius> <n>\nrotate · pointer · reset · clear · fullscreen · restart — anything else is a prompt');
        },
        state(a) {
            setState(a[0]) ? say(`state → ${a[0]}`) : say('usage: state idle|thinking|speaking');
        },
        palette(a) {
            setPalette(a[0]) ? say(`palette → ${a[0]}`) : say('usage: palette ember|ocean|aurora|ice');
        },
        preset(a) {
            setPreset(a[0]) ? say(`preset → ${a[0]}`) : say('usage: preset jarvis|skynet|minimal');
        },
        seed(a) {
            setSeed(a[0] === 'random' || a[0] === undefined ? Math.random() * 9999 : a[0]);
            say(`seed → ${cur.seed}`);
        },
        layer(a) {
            setLayer(a[0], a[1] === undefined ? undefined : a[1] === 'on') ? say(`layer ${a[0]} → ${cur.layers[a[0]] ? 'on' : 'off'}`) : say('layers: ' + LAYER_KEYS.join(' '));
        },
        set(a) {
            setNum(a[0], a[1]) ? say(`${a[0]} → ${cur[a[0]].toFixed(2)}`) : say('usage: set <key> <value>');
        },
        rotate() {
            setFlag('autoRotate');
            say('autoRotate → ' + cur.autoRotate);
        },
        pointer() {
            setFlag('interactive');
            say('interactive → ' + cur.interactive);
        },
        reset() {
            resetAll();
            say('defaults restored');
        },
        clear() {
            logEl.innerHTML = '';
        },
        fullscreen() {
            toggleFS();
        },
        restart() {
            boot();
        }
    };

    function run(line) {
        line = line.trim();
        if (!line) return;
        say('> ' + line, 'u');
        const [c, ...a] = line.split(/\s+/);
        if (CMDS[c.toLowerCase()]) CMDS[c.toLowerCase()](a.map(x => x.toLowerCase()));
        else talk.reply(line);
    }
    inp.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') {
            run(inp.value);
            inp.value = '';
        }
        if (e.key === 'Escape') inp.blur();
    });

    hud.addEventListener('click', e => {
        const t = e.target.closest('[data-state],[data-preset],[data-pal],[data-layer],[data-tg],[data-act]');
        if (!t) return;
        talk.stop();
        if (t.dataset.state) setState(t.dataset.state);
        else if (t.dataset.preset) setPreset(t.dataset.preset);
        else if (t.dataset.pal) setPalette(t.dataset.pal);
        else if (t.dataset.layer) setLayer(t.dataset.layer);
        else if (t.dataset.tg) setFlag(t.dataset.tg);
        else if (t.dataset.act === 'seed') setSeed(Math.random() * 9999);
        else if (t.dataset.act === 'reset') resetAll();
        else if (t.dataset.act === 'copy') {
            (navigator.clipboard ? navigator.clipboard.writeText(cfgJS()) : Promise.reject()).then(() => say('config copied to clipboard'), () => say(cfgJS()));
        } else if (t.dataset.act === 'shot') {
            const c = $('#orb canvas');
            if (!c) return say('no canvas to snapshot');
            try {
                const a = document.createElement('a');
                a.download = `jarvis-orb-${cur.seed}.png`;
                a.href = c.toDataURL('image/png');
                a.click();
                say('snapshot saved');
            } catch (err) {
                say('snapshot blocked by browser');
            }
        }
    });
    hud.addEventListener('input', e => {
        const k = e.target.dataset && e.target.dataset.k;
        if (k) setNum(k, e.target.value);
    });

    function toggleFS() {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
    }
    addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key.toLowerCase();
        if (k === '1') {
            talk.stop();
            setState('idle');
        } else if (k === '2') {
            talk.stop();
            setState('thinking');
        } else if (k === '3') {
            talk.stop();
            setState('speaking');
        } else if (k === 'p') {
            const n = Object.keys(PALETTES);
            setPalette(n[(n.indexOf(cur.palette) + 1) % n.length]);
        } else if (k === 's') setSeed(Math.random() * 9999);
        else if (k === 'r') boot();
        else if (k === 'f') toggleFS();
        else if (k === '/') {
            e.preventDefault();
            inp.focus();
        }
    });

    let t0 = 0,
        booted = false,
        bannerDone = false,
        bootLines = [];
    const BOOT = [
  [0.4, 'ARC.REACTOR KERNEL 0.1.0 ........ OK'],
  [1.0, 'MOUNTING HOLO-ORB RENDERER ...... OK'],
  [1.6, 'LINKING NEURAL STATE BUS ........ OK'],
  [2.3, 'CALIBRATING ARC REACTOR CORE .... OK'],
  [3.0, 'SPECTRUM MAP: EMBER / OCEAN / AURORA / ICE'],
  [3.8, 'ALL SYSTEMS NOMINAL.']
];

    function boot() {
        talk.stop();
        panels.forEach(p => {
            p.classList.remove('on');
            p.style.opacity = 0;
        });
        logEl.innerHTML = '';
        $('#banner').classList.remove('on');
        $('#keys').classList.remove('on');
        $('#orb').style.transition = 'none';
        $('#orb').style.opacity = 0;
        bootLines = BOOT.map(b => ({
            t: b[0],
            s: b[1],
            done: false
        }));
        t0 = performance.now();
        booted = false;
        bannerDone = false;
        if (orbOK) {
            orb.setState('thinking');
        }
    }
    const start = performance.now();

    const cv = $('#fx'),
        cx = cv.getContext('2d');
    let dpr = 1,
        S = 1,
        OX = 0,
        OY = 0,
        vw = 0,
        vh = 0;

    function resize() {
        dpr = Math.min(devicePixelRatio || 1, 2);
        vw = innerWidth;
        vh = innerHeight;
        cv.width = vw * dpr;
        cv.height = vh * dpr;
        S = Math.min(vw / W, vh / H);
        OX = (vw - W * S) / 2;
        OY = (vh - H * S) / 2;
    }
    addEventListener('resize', resize);
    resize();
    let mx = -1,
        my = -1;
    addEventListener('mousemove', e => {
        mx = (e.clientX - OX) / S;
        my = (e.clientY - OY) / S;
    });
    addEventListener('mouseleave', () => {
        mx = -1;
    });

    const ease = x => x < 0 ? 0 : x > 1 ? 1 : 1 - Math.pow(1 - x, 3);

    function line(a, b, c, d, p) {
        if (p <= 0) return;
        cx.beginPath();
        cx.moveTo(a, b);
        cx.lineTo(a + (c - a) * p, b + (d - b) * p);
        cx.stroke();
    }

    let level = 0,
        energy = 0;

    function drawFX(t, tt) {
        const rgb = (PALETTES[cur.palette] || PALETTES.ember).rgb.join(',');
        const col = a => `rgba(${rgb},${a})`;
        cx.setTransform(dpr, 0, 0, dpr, 0, 0);
        cx.clearRect(0, 0, vw, vh);
        cx.setTransform(dpr * S, 0, 0, dpr * S, dpr * OX, dpr * OY);
        cx.lineWidth = 1;
        cx.lineCap = 'butt';

        const f = ease((tt - 0.1) / 1.6),
            f2 = ease((tt - 0.5) / 1.6);
        cx.strokeStyle = col(.55);
        const c = 22;
        line(10 + c, 10, W - 10 - c, 10, f);
        line(10 + c, H - 10, W - 10 - c, H - 10, f);
        line(10, 10 + c, 10, H - 10 - c, f2);
        line(W - 10, 10 + c, W - 10, H - 10 - c, f2);
        line(10, 10 + c, 10 + c, 10, f);
        line(W - 10 - c, 10, W - 10, 10 + c, f);
        line(10, H - 10 - c, 10 + c, H - 10, f);
        line(W - 10 - c, H - 10, W - 10, H - 10 - c, f);
        cx.strokeStyle = col(1);
        cx.lineWidth = 2.5;
        const br = ease((tt - 0.3) / 0.8) * 34;
  [[10, 10, 1, 1], [W - 10, 10, -1, 1], [10, H - 10, 1, -1], [W - 10, H - 10, -1, -1]].forEach(([x, y, sx, sy]) => {
            cx.beginPath();
            cx.moveTo(x + sx * (br + c * .4), y);
            cx.lineTo(x + sx * c * .4, y);
            cx.lineTo(x, y + sy * c * .4);
            cx.lineTo(x, y + sy * (br + c * .4));
            cx.stroke();
        });
        cx.lineWidth = 1;
        const tb = ease((tt - 0.8) / 0.9);
        cx.strokeStyle = col(.7);
        line(400, 10, 440, 66, tb);
        line(440, 66, 840, 66, tb);
        line(840, 66, 880, 10, tb);
        const tk = ease((tt - 1.2) / 1.4);
        cx.strokeStyle = col(.35);
        for (let i = 0; i < 80 * tk; i++) {
            const x = 40 + i * 15.5;
            cx.beginPath();
            cx.moveTo(x, H - 10);
            cx.lineTo(x, H - (i % 5 ? 15 : 20));
            cx.stroke();
        }
        for (let i = 0; i < 40 * tk; i++) {
            const y = 70 + i * 14;
            const L = i % 5 ? 4 : 8;
            cx.beginPath();
            cx.moveTo(10, y);
            cx.lineTo(10 + L, y);
            cx.moveTo(W - 10, y);
            cx.lineTo(W - 10 - L, y);
            cx.stroke();
        }

        const ring = ease((tt - 1.4) / 1.6);
        if (ring > 0) {
            const X = W / 2,
                Y = H / 2;
            const spd = cur.state === 'thinking' ? 2.6 : cur.state === 'speaking' ? 1.3 : .5;
            cx.save();
            cx.translate(X, Y);
            cx.globalAlpha = ring;
            const R1 = 268;
            cx.save();
            cx.rotate(t * .12 * spd);
            for (let i = 0; i < 120; i++) {
                const a = i / 120 * Math.PI * 2,
                    L = i % 10 === 0 ? 11 : i % 5 === 0 ? 7 : 3.5;
                cx.strokeStyle = col(i % 10 === 0 ? .85 : .4);
                cx.beginPath();
                cx.moveTo(Math.cos(a) * R1, Math.sin(a) * R1);
                cx.lineTo(Math.cos(a) * (R1 + L), Math.sin(a) * (R1 + L));
                cx.stroke();
            }
            cx.restore();
            cx.lineWidth = 2;
            cx.save();
            cx.rotate(-t * .35 * spd);
            cx.strokeStyle = col(.75);
    [[0, .9], [1.6, 2.2], [3.3, 4.4], [4.9, 5.4]].forEach(([a, b]) => {
                cx.beginPath();
                cx.arc(0, 0, 252, a, b);
                cx.stroke();
            });
            cx.restore();
            cx.save();
            cx.rotate(t * .5 * spd);
            cx.lineWidth = 1;
            cx.strokeStyle = col(.45);
            cx.setLineDash([2, 6]);
            cx.beginPath();
            cx.arc(0, 0, 287, 0, Math.PI * 2);
            cx.stroke();
            cx.restore();
            cx.setLineDash([]);
            cx.lineWidth = 3;
            cx.strokeStyle = col(.18);
            cx.beginPath();
            cx.arc(0, 0, 300, Math.PI * .72, Math.PI * 1.28 + Math.PI * 0, false);
            cx.stroke();
            cx.strokeStyle = col(1);
            cx.shadowColor = `rgb(${rgb})`;
            cx.shadowBlur = 10;
            cx.beginPath();
            cx.arc(0, 0, 300, Math.PI * .72, Math.PI * (.72 + .56 * clamp(level, 0, 1)), false);
            cx.stroke();
            cx.beginPath();
            cx.arc(0, 0, 300, Math.PI * 1.72, Math.PI * (1.72 + .56 * clamp(level, 0, 1)), false);
            cx.stroke();
            cx.shadowBlur = 0;
            cx.lineWidth = 1;
            cx.strokeStyle = col(.45);
            line(-W / 2 + 290, 0, -W / 2 + 290 + (W / 2 - 290 - 318) * 1, 0, 0);
            cx.beginPath();
            cx.moveTo(-318, 0);
            cx.lineTo(-300, 0);
            cx.moveTo(318, 0);
            cx.lineTo(300, 0);
            cx.moveTo(0, -318);
            cx.lineTo(0, -300);
            cx.moveTo(0, 318);
            cx.lineTo(0, 300);
            cx.stroke();
            cx.fillStyle = col(.9);
            cx.font = '9px monospace';
            cx.textAlign = 'left';
            cx.fillText(cur.state.toUpperCase(), 312, -6);
            cx.fillText('LV ' + level.toFixed(2), 312, 8);
            cx.textAlign = 'right';
            cx.fillText('SEED ' + pad(cur.seed, 4), -312, -6);
            cx.fillText(cur.palette.toUpperCase(), -312, 8);
            cx.restore();
        }

        if (mx >= 0 && tt > 3.5) {
            cx.strokeStyle = col(.9);
            cx.lineWidth = 1;
            cx.beginPath();
            cx.arc(mx, my, 9, 0, Math.PI * 2);
            cx.moveTo(mx - 15, my);
            cx.lineTo(mx - 5, my);
            cx.moveTo(mx + 5, my);
            cx.lineTo(mx + 15, my);
            cx.moveTo(mx, my - 15);
            cx.lineTo(mx, my - 5);
            cx.moveTo(mx, my + 5);
            cx.lineTo(mx, my + 15);
            cx.stroke();
            cx.fillStyle = col(.8);
            cx.font = '8px monospace';
            cx.textAlign = 'left';
            cx.fillText(`X ${pad(Math.round(mx), 4)}  Y ${pad(Math.round(my), 4)}`, mx + 14, my - 12);
        }
    }

    let last = performance.now(),
        fpsAcc = 0,
        fpsN = 0,
        frame = 0;
    const bars = $$('[data-bar]'),
        bvs = $$('[data-bv]'),
        vcs = $$('#vc b');
    const bv = [.3, .4, .8, .3];

    function loop(now) {
        const dt = Math.min(.1, (now - last) / 1000);
        last = now;
        const t = (now - start) / 1000,
            tt = (now - t0) / 1000;
        fpsAcc += dt;
        fpsN++;
        frame++;
        if (fpsAcc > .5) {
            $('#fps').textContent = Math.round(fpsN / fpsAcc);
            fpsAcc = 0;
            fpsN = 0;
        }

        panels.forEach(p => {
            if (!p.classList.contains('on') && tt >= +p.dataset.d) {
                p.classList.add('on');
                if (p === title) p.style.opacity = 1;
            }
        });
        bootLines.forEach(b => {
            if (!b.done && tt >= b.t) {
                b.done = true;
                say(b.s, 's');
            }
        });
        const fade = clamp((tt - .3) / 1.6, 0, 1);
        $('#orb').style.opacity = fade;
        if (!bannerDone && tt > 4.4) {
            bannerDone = true;
            booted = true;
            $('#banner').classList.add('on');
            $('#keys').classList.add('on');
            setState('idle');
        }

        let target = 0;
        if (cur.state === 'speaking') target = clamp(.42 + .3 * Math.sin(t * 9) * Math.sin(t * 3.3) + .18 * Math.sin(t * 23.7) + rnd(-.08, .08), 0, 1);
        else if (cur.state === 'thinking') target = .18 + .1 * Math.sin(t * 5);
        level += (target - level) * clamp(dt * 12, 0, 1);
        if (orbOK && cur.state === 'speaking') orb.setLevel(level);

        const tgt = window.__mon && window.__mon.tgt ? window.__mon.tgt : cur.state === 'idle' ? [.34, .30, .88, .22] : cur.state === 'thinking' ? [.66, .72, .92, .91] : [.55 + level * .3, .5 + level * .5, .95, .6 + level * .3];
        for (let i = 0; i < 4; i++) {
            bv[i] += (tgt[i] + Math.sin(t * (1.3 + i * .7) + i) * .04 - bv[i]) * clamp(dt * 3, 0, 1);
            bars[i].style.width = clamp(bv[i], 0, 1) * 100 + '%';
            if (frame % 6 === 0) bvs[i].textContent = Math.round(clamp(bv[i], 0, 1) * 100) + '%';
        }
        if (!(window.__mon && window.__mon.cores)) vcs.forEach((b, i) => {
            b.style.height = clamp(8 + (level * 70 + (cur.state === 'thinking' ? 40 : 14)) * (.45 + .55 * Math.abs(Math.sin(t * 4 + i * .9 + Math.sin(t + i)))), 6, 100) + '%';
        });
        if (frame % 6 === 0) $('#lv').textContent = level.toFixed(2);

        if (frame % 15 === 0) {
            const d = new Date(),
                u = Math.floor(t);
            $('#clk').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
            $('#upt').textContent = `${pad(Math.floor(u / 3600))}:${pad(Math.floor(u / 60) % 60)}:${pad(u % 60)}`;
        }
        drawFX(t, tt);
        requestAnimationFrame(loop);
    }

    makeOrb();
    if (window.HoloOrb && HoloOrb.VERSION) $('#bld').textContent = HoloOrb.VERSION;
    if (!orbOK) $('#err').classList.add('on');
    syncUI();
    boot();
    requestAnimationFrame(loop);
    window.__jarvis = {
        cur,
        run,
        get orb() {
            return orb;
        }
    };
})();