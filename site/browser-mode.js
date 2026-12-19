/* browser-mode.js: shows the VIEWER's own system info using only browser APIs (no backend needed). */
(() => {
    'use strict';
    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const u = n => `calc(var(--u)*${n})`;
    const nav = navigator, ua = nav.userAgentData;
    const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
    const dpr = +devicePixelRatio.toFixed(2);

    // script.js reads window.__mon each frame
    const mon = window.__mon = { tgt: null, cores: false, auto: true, busy: false };
    let lastState = 'idle', lastSwitch = 0, timer = null, maxFps = 60, hi = {}, isBrave = false;
    const S = { fps: 0, pressure: null, battery: null, storage: null, hist: Array(16).fill(0) };

    const key = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
    const gib = b => (b / 2 ** 30).toFixed(1);
    const mb = b => (b / 2 ** 20).toFixed(0);
    const hm = s => isFinite(s) ? `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m` : '--';
    const pageTime = () => { const t = performance.now() / 1000; return `${Math.floor(t / 60)}m ${Math.floor(t % 60)}s`; };

    // ---------------------------------------------------------------- what the browser will tell us
    const gpu = (() => {
        try {
            const gl2 = document.createElement('canvas').getContext('webgl2');
            const gl = gl2 || document.createElement('canvas').getContext('webgl');
            if (!gl) return { name: 'unavailable', gl2: false, masked: false };
            const ext = gl.getExtension('WEBGL_debug_renderer_info');
            const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).replace(/^ANGLE \(/, '').replace(/\)$/, '').trim();
            return { name, gl2: !!gl2, masked: /^(brave|)$/i.test(name) };
        } catch (e) { return { name: 'unavailable', gl2: false, masked: false }; }
    })();
    const gpuLabel = () => gpu.masked ? (isBrave ? 'masked by Brave' : 'masked by browser') : gpu.name;

    function osName() {
        if (ua && ua.platform) return ua.platform;
        const s = nav.userAgent;
        return /Windows/.test(s) ? 'Windows' : /Android/.test(s) ? 'Android' : /iPhone|iPad/.test(s) ? 'iOS'
            : /Mac OS X/.test(s) ? 'macOS' : /CrOS/.test(s) ? 'ChromeOS' : /Linux/.test(s) ? 'Linux' : 'Unknown';
    }
    function browser() {
        let pick = null;
        if (ua && ua.brands) {
            const b = ua.brands.filter(x => !/not.?a.?brand/i.test(x.brand));
            pick = b.find(x => !/chromium/i.test(x.brand)) || b[0];
        }
        if (isBrave) return `Brave (Chromium ${pick ? pick.version : '?'})`;
        if (pick) return `${pick.brand} ${pick.version}`;
        const m = nav.userAgent.match(/(Firefox|Edg|OPR|Chrome|Version)\/(\d+)/);
        return m ? `${m[1] === 'Version' ? 'Safari' : m[1]} ${m[2]}` : 'Unknown';
    }
    const threads = () => nav.hardwareConcurrency ? `${nav.hardwareConcurrency}${isBrave ? ' (masked)' : ''}` : 'blocked';

    if (nav.brave && nav.brave.isBrave) nav.brave.isBrave().then(v => { isBrave = !!v; renderSpecs(); }).catch(() => {});
    if (ua && ua.getHighEntropyValues) ua.getHighEntropyValues(['architecture', 'bitness', 'model']).then(v => { hi = v; renderSpecs(); }).catch(() => {});
    if (nav.getBattery) nav.getBattery().then(b => { S.battery = b; }).catch(() => {});
    if ('PressureObserver' in window) {
        try {
            const po = new PressureObserver(r => { S.pressure = r[r.length - 1].state; });
            po.observe('cpu', { sampleInterval: 1000 }).catch(() => {});
        } catch (e) { /* not supported or blocked */ }
    }
    const readStorage = () => nav.storage && nav.storage.estimate && nav.storage.estimate().then(e => { S.storage = e; renderSpecs(); }).catch(() => {});
    readStorage();

    let frames = 0, tStart = performance.now();
    (function raf(now) {
        frames++;
        if (now - tStart >= 1000) {
            S.fps = frames * 1000 / (now - tStart);
            maxFps = Math.max(60, maxFps * .98, S.fps);
            S.hist.push(S.fps); S.hist.shift();
            frames = 0; tStart = now;
        }
        requestAnimationFrame(raf);
    })(performance.now());

    // ---------------------------------------------------------------- layout
    const HIDE = ['NEURAL STATE', 'SEED / INPUT', 'TUNING', 'LAYERS', 'LIVE CONFIG'];
    const findPanel = title => $$('.p').find(el => { const h = $('.h', el); return h && h.textContent.startsWith(title); });
    HIDE.forEach(t => { const p = findPanel(t); if (p) p.style.display = 'none'; });
    const spectrum = findPanel('SPECTRUM'), telem = findPanel('TELEMETRY');
    if (spectrum) spectrum.style.top = u(70);
    if (telem) telem.style.top = u(180);
    ['CPU', 'HEAP', 'NET', 'FPS'].forEach((l, i) => { const b = $$('.bar')[i]; if (b) b.firstElementChild.textContent = l; });

    function mkPanel(left, top, title, num, id, hasNote) {
        const p = document.createElement('div');
        p.className = 'p';
        p.style.cssText = `left:${u(left)};top:${u(top)};width:${u(250)}`;
        p.innerHTML = `<div class="box"><div class="h">${title}<i>/ ${num}</i></div><div id="${id}"></div>${hasNote ? `<div id="${id}-note" class="dim" style="margin-top:${u(6)};font-size:${u(8)}"></div>` : ''}</div>`;
        $('#hud').appendChild(p);
        setTimeout(() => p.classList.add('on'), 1700);
    }
    mkPanel(24, 357, 'LIVE STATS', '05', 'liverows');
    mkPanel(1006, 70, 'YOUR SYSTEM', '06', 'specrows', true);

    const row = (l, v, k) => `<div style="display:flex;justify-content:space-between;gap:${u(8)}"><span class="dim" style="flex:none">${l}</span><span class="hi"${k ? ` data-m="${k}"` : ''} style="text-align:right">${v}</span></div>`;
    const LIVE = [['pres', 'CPU PRESSURE'], ['fps', 'FPS'], ['heap', 'JS HEAP'], ['net', 'NETWORK'], ['dl', 'DOWNLINK'], ['rtt', 'LATENCY'],
                  ['online', 'ONLINE'], ['bat', 'BATTERY'], ['batt', 'BATTERY TIME'], ['stor', 'SITE STORAGE'], ['page', 'PAGE OPEN'], ['clock', 'LOCAL TIME']];
    $('#liverows').innerHTML = LIVE.map(([k, l]) => row(l, '--', k)).join('');

    function specList() {
        return [
            ['OS', osName()], ['BROWSER', browser()],
            ['ARCH', hi.architecture ? `${hi.architecture}${hi.bitness ? ' ' + hi.bitness + '-bit' : ''}` : 'blocked'],
            ['DEVICE', hi.model || (ua && ua.mobile ? 'mobile' : 'desktop / laptop')],
            ['CPU THREADS', threads()],
            ['MEMORY', nav.deviceMemory ? `~${nav.deviceMemory}${nav.deviceMemory >= 8 ? '+' : ''} GB` : 'blocked'],
            ['GPU', gpuLabel()], ['WEBGL2', gpu.gl2 ? 'yes' : 'no'],
            ['SCREEN', `${screen.width}×${screen.height} @${dpr}x`], ['COLOR', `${screen.colorDepth}-bit`],
            ['TOUCH', nav.maxTouchPoints ? `${nav.maxTouchPoints} points` : 'none'],
            ['SITE QUOTA', S.storage ? `${gib(S.storage.quota)} GiB` : 'n/a'],
            ['LANGUAGE', nav.language], ['TIMEZONE', Intl.DateTimeFormat().resolvedOptions().timeZone]
        ];
    }
    function renderSpecs() {
        $('#specrows').innerHTML = specList().map(([l, v]) => row(l, v)).join('');
        const n = $('#specrows-note');
        if (n) n.textContent = isBrave
            ? 'BRAVE MASKS OR BLOCKS MOST OF THIS ON PURPOSE. CHROME OR EDGE SHOW MORE.'
            : 'REPORTED BY YOUR BROWSER. WEBSITES CANNOT READ CPU/GPU LOAD, TEMPERATURES OR RAM USAGE.';
    }
    renderSpecs();

    const set = (k, v) => { const el = $(`[data-m="${k}"]`); if (el) el.textContent = v; };
    const vcs = $$('#vc b');

    // ---------------------------------------------------------------- live updates (once a second)
    function autoState(load) {
        const now = performance.now();
        if (!mon.auto || mon.busy || now < 6000 || now - lastSwitch < 4000) return;
        let s = lastState;
        if (lastState === 'idle' && load > .35) s = load > .75 ? 'speaking' : 'thinking';
        else if (lastState === 'thinking') s = load > .75 ? 'speaking' : load < .25 ? 'idle' : 'thinking';
        else if (lastState === 'speaking' && load < .65) s = load < .25 ? 'idle' : 'thinking';
        if (s !== lastState) { lastState = s; lastSwitch = now; key({ idle: '1', thinking: '2', speaking: '3' }[s]); }
    }

    function tick() {
        const mem = performance.memory, b = S.battery;
        const cpuF = { nominal: .15, fair: .5, serious: .8, critical: .95 }[S.pressure] || 0;
        const heapF = mem ? mem.usedJSHeapSize / mem.jsHeapSizeLimit : 0;
        const netF = conn && conn.downlink != null ? clamp(conn.downlink / 10, 0, 1) : 0;
        mon.tgt = [cpuF, heapF, netF, clamp(S.fps / maxFps, 0, 1)];
        mon.cores = true;
        vcs.forEach((el, i) => { el.style.transition = 'height .6s'; el.style.height = clamp((S.hist[i] || 0) / maxFps * 100, 4, 100) + '%'; });
        autoState(cpuF);

        set('pres', S.pressure ? S.pressure.toUpperCase() : 'N/A');
        set('fps', S.fps.toFixed(0));
        set('heap', mem ? `${mb(mem.usedJSHeapSize)}/${mb(mem.jsHeapSizeLimit)} MB` : 'N/A');
        set('net', conn ? ((conn.effectiveType || conn.type || 'n/a').toUpperCase() + (conn.saveData ? ' · SAVER' : '')) : 'N/A');
        set('dl', conn && conn.downlink != null ? `${conn.downlink} Mbps` : 'N/A');
        set('rtt', conn && conn.rtt != null ? `${conn.rtt} ms` : 'N/A');
        set('online', nav.onLine ? 'YES' : 'NO');
        set('bat', b ? `${Math.round(b.level * 100)}%${b.charging ? ' ⚡' : ''}` : 'N/A');
        set('batt', b ? (b.charging ? (isFinite(b.chargingTime) ? hm(b.chargingTime) + ' to full' : '--') : (isFinite(b.dischargingTime) ? hm(b.dischargingTime) + ' left' : '--')) : 'N/A');
        set('stor', S.storage ? `${mb(S.storage.usage)} MB` : 'N/A');
        set('page', pageTime());
        set('clock', new Date().toLocaleTimeString());
    }
    tick();
    setInterval(tick, 1000);

    // ---------------------------------------------------------------- console
    const log = $('#log'), inp = $('#inp');
    const say = (t, c = 'a') => {
        const el = document.createElement('div');
        el.className = c; el.textContent = t; log.appendChild(el);
        while (log.children.length > 40) log.removeChild(log.firstChild);
        return el;
    };
    const CMDS = {
        mon() { say('specs · or just ask: cpu, gpu, ram, battery, network, screen, fps, os'); },
        specs() { specList().forEach(([l, v]) => say(`${String(l).padEnd(11)} ${v}`)); }
    };

    function answer(q) {
        const t = q.toLowerCase();
        if (!/[a-z]/.test(t)) return null;
        const w = re => re.test(t);
        const cpuW = w(/\b(cpu|processor)\b/), gpuW = w(/\b(gpu|graphics|nvidia|rtx|video card)\b/);
        const tempW = w(/\b(temp|temps|temperature|temperatures|hot|heat|thermal|warm|cool)\b/);
        const useW = w(/\b(usage|used|use|load|loaded|util|utilization|busy|percent|percentage|using)\b|%|how much/);
        const dm = nav.deviceMemory, mem = performance.memory, b = S.battery;
        const no = what => `Browsers can't read ${what}; websites aren't allowed to, for privacy. Only a local agent can show that.`;

        const I = [
            [tempW, () => no('temperatures')],
            [gpuW && useW, () => no('GPU load') + ` Your GPU is reported as: ${gpuLabel()}.`],
            [cpuW && useW, () => S.pressure
                ? `CPU pressure is ${S.pressure.toUpperCase()}. Browsers only report nominal, fair, serious or critical, not a percentage.`
                : no('CPU load') + ' (CPU pressure is Chrome/Edge desktop only.)'],
            [gpuW, () => `${gpuLabel()}. WebGL2 ${gpu.gl2 ? 'is' : 'is not'} available.`],
            [cpuW || w(/\b(cores?|threads?)\b/), () => `${threads()} logical threads${hi.architecture ? `, ${hi.architecture} architecture` : ''}.`],
            [w(/\b(ram|memory|mem|heap)\b/), () => `Your browser reports about ${dm ? dm + (dm >= 8 ? '+' : '') + ' GB' : 'an unknown amount'} of RAM, rounded on purpose; live usage is hidden.${mem ? ` This page uses ${mb(mem.usedJSHeapSize)} MB of JS heap.` : ''}`],
            [w(/\b(fps|frame ?rate|smooth|lag|stutter)\b/), () => `Rendering at ${S.fps.toFixed(0)} fps (peak ${maxFps.toFixed(0)}).`],
            [w(/\b(screen|display|resolution|monitor)\b/), () => `${screen.width}×${screen.height} at ${dpr}x pixel ratio, ${screen.colorDepth}-bit colour.`],
            [w(/\b(battery|charge|charging|plugged)\b/), () => b ? `Battery at ${Math.round(b.level * 100)}%, ${b.charging ? 'charging' : 'on battery'}.` : "Your browser doesn't expose battery info (Chromium only)."],
            [w(/\b(network|internet|wifi|connection|bandwidth|download|latency|ping)\b/), () => conn
                ? `Connection looks like ${(conn.effectiveType || 'unknown').toUpperCase()}, about ${conn.downlink != null ? conn.downlink : '?'} Mbps down, ${conn.rtt != null ? conn.rtt : '?'} ms latency (browser estimates).`
                : "Your browser doesn't expose network details."],
            [w(/\b(storage|disk|space|drive|ssd)\b/), () => S.storage
                ? `This site may use up to ${gib(S.storage.quota)} GiB, ${mb(S.storage.usage)} MB used so far. Browsers can't see your whole disk.`
                : "Browsers can't see your disk."],
            [w(/\b(os|operating system|platform|browser|linux|windows|mac|android)\b/), () => `${osName()} · ${browser()}.`],
            [w(/\b(uptime|up time)\b|how long/), () => `Browsers can't see system uptime. This page has been open for ${pageTime()}.`],
            [w(/\b(processes|process|fans?)\b/), () => no('processes or fans')],
            [w(/\b(specs?|specifications|hardware|status|overview|system|device|machine|laptop|computer|telemetry)\b/), () =>
                `${osName()} · ${browser()} · ${threads()} threads · ${dm ? '~' + dm + (dm >= 8 ? '+' : '') + ' GB' : 'RAM blocked'} · ${gpuLabel()} · ${screen.width}×${screen.height}.`]
        ];
        const hit = I.find(x => x[0]);
        return hit ? hit[1]() : null;
    }

    function reply(text) {
        clearTimeout(timer);
        mon.busy = true;
        key('2');
        timer = setTimeout(() => {
            key('3');
            const line = say('');
            let i = 0;
            const type = () => {
                line.textContent = text.slice(0, ++i);
                if (i < text.length) timer = setTimeout(type, 18);
                else timer = setTimeout(() => { key('1'); lastState = 'idle'; lastSwitch = performance.now(); mon.busy = false; }, 600);
            };
            type();
        }, 600);
    }

    document.addEventListener('keydown', e => {
        if (e.target !== inp || e.key !== 'Enter') return;
        const raw = inp.value.trim();
        const c = raw.toLowerCase();
        if (CMDS.hasOwnProperty(c)) {
            e.stopImmediatePropagation();
            say('> ' + raw, 'u');
            inp.value = '';
            return CMDS[c]();
        }
        const r = answer(raw);
        if (r === null) return; // not about the system: the original J.A.R.V.I.S. replies handle it
        e.stopImmediatePropagation();
        say('> ' + raw, 'u');
        inp.value = '';
        reply(r);
    }, true);
})();