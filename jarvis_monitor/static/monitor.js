/* monitor.js: live Linux stats, system specs, and a console that answers questions about them. */
(() => {
    'use strict';
    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const u = n => `calc(var(--u)*${n})`;

    // script.js reads window.__mon each frame
    const mon = window.__mon = { tgt: null, cores: false, auto: true, busy: false };
    let d = null, spec = null, peak = 1e6, lastState = 'idle', lastSwitch = 0, timer = null;

    const rate = b => b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB/s' : (b / 1e3).toFixed(0) + ' KB/s';
    const gib = b => (b / 2 ** 30).toFixed(1);
    const dur = s => { const h = Math.floor(s / 3600); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${Math.floor(s / 60) % 60}m`; };
    const short = x => x.replace(/\s*\(rev [0-9a-f]+\)/i, '').replace(' Corporation', '');
    const key = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));

    // ---------------------------------------------------------------- layout
    // Panels hidden from the original dashboard (delete a name to bring that panel back)
    const HIDE = ['NEURAL STATE', 'SEED / INPUT', 'TUNING', 'LAYERS', 'LIVE CONFIG'];
    const findPanel = title => $$('.p').find(el => { const h = $('.h', el); return h && h.textContent.startsWith(title); });
    HIDE.forEach(t => { const p = findPanel(t); if (p) p.style.display = 'none'; });
    const spectrum = findPanel('SPECTRUM'), telem = findPanel('TELEMETRY');
    if (spectrum) spectrum.style.top = u(70);
    if (telem) telem.style.top = u(180);

    ['CPU', 'RAM', 'NET', 'GPU'].forEach((l, i) => { const b = $$('.bar')[i]; if (b) b.firstElementChild.textContent = l; });

    function mkPanel(left, top, title, num, id) {
        const p = document.createElement('div');
        p.className = 'p';
        p.style.cssText = `left:${u(left)};top:${u(top)};width:${u(250)}`;
        p.innerHTML = `<div class="box"><div class="h">${title}<i>/ ${num}</i></div><div id="${id}"></div></div>`;
        $('#hud').appendChild(p);
        setTimeout(() => p.classList.add('on'), 1700);
    }
    mkPanel(24, 357, 'LIVE STATS', '05', 'liverows');
    mkPanel(1006, 70, 'SYSTEM SPECS', '06', 'specrows');

    const row = (l, v, k) => `<div style="display:flex;justify-content:space-between;gap:${u(8)}"><span class="dim" style="flex:none">${l}</span><span class="hi"${k ? ` data-m="${k}"` : ''} style="text-align:right">${v}</span></div>`;

    const LIVE = [['cput', 'CPU TEMP'], ['freq', 'CPU FREQ'], ['cld', 'LOAD AVG'], ['ram', 'RAM'], ['swp', 'SWAP'],
                  ['gutil', 'GPU LOAD'], ['gput', 'GPU TEMP'], ['gpw', 'GPU POWER'], ['vram', 'VRAM'],
                  ['dn', 'NET ↓'], ['up', 'NET ↑'], ['dsk', 'DISK /'], ['bat', 'BATTERY'], ['utime', 'UPTIME'], ['topp', 'TOP PROC']];
    $('#liverows').innerHTML = LIVE.map(([k, l]) => row(l, '--', k)).join('');

    function specList() {
        const s = spec, g = s.nvidia;
        const rows = [
            ['MODEL', s.model || '—'], ['HOST', s.host], ['OS', s.os], ['KERNEL', s.kernel],
            ['CPU', s.cpu], ['CORES', `${s.cores_physical}C / ${s.cores_logical}T`],
            ['MAX CLOCK', s.cpu_max_mhz ? `${(s.cpu_max_mhz / 1000).toFixed(2)} GHz` : 'n/a'],
            ['RAM', `${gib(s.ram_total)} GiB`], ['SWAP', `${gib(s.swap_total)} GiB`],
            ['GPU', g ? g.name : (s.gpus[0] ? short(s.gpus[0]) : 'n/a')],
            ['VRAM', g ? `${gib(g.vram)} GiB` : 'n/a'], ['DRIVER', g ? g.driver : 'n/a']
        ];
        (g ? s.gpus.filter(x => !/nvidia/i.test(x)) : s.gpus.slice(1)).forEach(x => rows.push(['IGPU', short(x)]));
        s.disks.forEach(x => rows.push(['DISK ' + x.mount, `${gib(x.total)} GiB`]));
        return rows;
    }
    function renderSpecs() {
        $('#specrows').innerHTML = spec ? specList().map(([l, v]) => row(l, v)).join('') : row('SPECS', 'loading…');
    }
    renderSpecs();

    const set = (k, v) => { const el = $(`[data-m="${k}"]`); if (el) el.textContent = v; };
    const vcs = $$('#vc b');

    // ---------------------------------------------------------------- live data
    function paintCores(cores) {
        const n = cores.length, k = vcs.length;
        vcs.forEach((b, i) => {
            const a = Math.floor(i * n / k), z = Math.max(a + 1, Math.floor((i + 1) * n / k));
            const s = cores.slice(a, z), v = s.reduce((x, y) => x + y, 0) / s.length;
            b.style.transition = 'height .6s';
            b.style.height = clamp(v, 4, 100) + '%';
        });
    }

    function autoState(load) {
        const now = performance.now();
        if (!mon.auto || mon.busy || now < 6000 || now - lastSwitch < 4000) return;
        let s = lastState;
        if (lastState === 'idle' && load > .35) s = load > .75 ? 'speaking' : 'thinking';
        else if (lastState === 'thinking') s = load > .75 ? 'speaking' : load < .25 ? 'idle' : 'thinking';
        else if (lastState === 'speaking' && load < .65) s = load < .25 ? 'idle' : 'thinking';
        if (s !== lastState) { lastState = s; lastSwitch = now; key({ idle: '1', thinking: '2', speaking: '3' }[s]); }
    }

    function apply(s) {
        d = s;
        const c = s.cpu, g = s.gpu, bw = s.net.down + s.net.up;
        peak = Math.max(peak * .98, bw, 1e6);
        mon.tgt = [c.total / 100, s.ram.percent / 100, bw / peak, g ? g.util / 100 : 0];
        mon.cores = true;
        paintCores(c.cores);
        autoState(Math.max(c.total, g ? g.util : 0) / 100);

        const root = s.disks.find(x => x.mount === '/') || s.disks[0], top = s.top[0];
        set('cput', c.temp != null ? `${c.temp.toFixed(0)}°C` : 'N/A');
        set('freq', c.freq ? `${(c.freq / 1000).toFixed(2)} GHz` : 'N/A');
        set('cld', c.load.map(x => x.toFixed(2)).join(' '));
        set('ram', `${gib(s.ram.used)}/${gib(s.ram.total)} G`);
        set('swp', `${Math.round(s.ram.swap)}%`);
        set('gutil', g ? `${g.util}%` : 'N/A');
        set('gput', g ? `${g.temp}°C` : 'N/A');
        set('gpw', g && g.power != null ? `${g.power.toFixed(0)} W` : 'N/A');
        set('vram', g ? `${gib(g.mem_used)}/${gib(g.mem_total)} G` : 'N/A');
        set('dn', rate(s.net.down));
        set('up', rate(s.net.up));
        set('dsk', root ? `${root.percent}%` : 'N/A');
        set('bat', s.battery ? `${Math.round(s.battery.percent)}%${s.battery.plugged ? ' ⚡' : ''}` : 'AC');
        set('utime', dur(s.uptime));
        set('topp', top ? `${top.name.slice(0, 14)} ${top.cpu}%` : '--');
    }

    // ---------------------------------------------------------------- console
    const log = $('#log'), inp = $('#inp');
    const say = (t, c = 'a') => {
        const el = document.createElement('div');
        el.className = c; el.textContent = t; log.appendChild(el);
        while (log.children.length > 40) log.removeChild(log.firstChild);
        return el;
    };
    const CMDS = {
        mon() { say('specs · top · temps · gpu · disks · net · logs [prev] · auto [on|off] — or just ask a question'); },
        top() { d.top.forEach(p => say(`${p.name.slice(0, 22).padEnd(22)} cpu ${p.cpu}%  mem ${p.mem}%`)); },
        temps() {
            Object.entries(d.temps).forEach(([k, v]) => say(`${k.padEnd(16)} ${v}°C`));
            Object.entries(d.fans).forEach(([k, v]) => say(`${k.padEnd(16)} ${v} RPM`));
        },
        gpu() {
            const g = d.gpu;
            if (!g) return say('no NVIDIA GPU data (install nvidia-ml-py)');
            say(`${g.name} · ${g.util}% · ${g.temp}°C · ${g.power != null ? g.power.toFixed(0) + ' W' : 'n/a'} · ${gib(g.mem_used)}/${gib(g.mem_total)} GiB`);
        },
        disks() { d.disks.forEach(x => say(`${x.mount.padEnd(14)} ${x.percent}%  ${gib(x.used)}/${gib(x.total)} GiB`)); },
        net() { say(`down ${rate(d.net.down)} · up ${rate(d.net.up)}`); },
        logs(a) {
            fetch('/api/logs?boot=' + (a[0] === 'prev' ? -1 : 0)).then(r => r.json())
                .then(j => (j.lines.length ? j.lines.slice(-12) : ['no kernel warnings']).forEach(l => say(l.slice(0, 120), 's')))
                .catch(() => say('backend offline'));
        },
        specs() {
            if (!spec) return say('specs still loading');
            specList().forEach(([l, v]) => say(`${l.padEnd(10)} ${v}`));
        },
        auto(a) { mon.auto = a[0] === undefined ? !mon.auto : a[0] === 'on'; say('auto state → ' + (mon.auto ? 'on' : 'off')); }
    };

    // ---- natural-language answers about telemetry and specs
    const feel = c => c < 60 ? 'running cool' : c < 80 ? 'warm but fine' : 'running hot';
    function answer(q) {
        const t = q.toLowerCase();
        if (!/[a-z]/.test(t)) return null;
        const w = re => re.test(t);
        const cpuW = w(/\b(cpu|processor)\b/), gpuW = w(/\b(gpu|graphics|nvidia|rtx|video card)\b/);
        const tempW = w(/\b(temp|temps|temperature|temperatures|hot|heat|thermal|warm|cool)\b/);
        const useW = w(/\b(usage|used|use|load|loaded|util|utilization|busy|percent|percentage|using)\b|%|how much/);
        const c = d && d.cpu, g = d && d.gpu, nv = spec && spec.nvidia;
        const noGpu = 'No NVIDIA GPU readings available.';

        const I = [
            ['live', cpuW && tempW, () => c.temp != null ? `CPU is at ${c.temp.toFixed(0)}°C, ${feel(c.temp)}.` : 'This machine exposes no CPU temperature sensor.'],
            ['live', gpuW && tempW, () => g ? `GPU is at ${g.temp}°C, ${feel(g.temp)}.` : noGpu],
            ['live', tempW, () => 'Temperatures: ' + [...Object.entries(d.temps).map(([k, v]) => `${k} ${v.toFixed(0)}°C`), g ? `GPU ${g.temp}°C` : null].filter(Boolean).join(', ') + '.'],
            ['live', w(/\b(processes|process|eating|hogging|hog|heaviest)\b|using the most|what'?s using|what is using|top apps/), () => 'Busiest right now: ' + d.top.slice(0, 3).map(p => `${p.name} (${p.cpu}%)`).join(', ') + '.'],
            ['live', w(/\b(vram|video memory|gpu memory)\b/), () => g ? `VRAM: ${gib(g.mem_used)} of ${gib(g.mem_total)} GiB in use.` : noGpu],
            ['live', gpuW && useW, () => g ? `${g.name}: ${g.util}% load, ${gib(g.mem_used)}/${gib(g.mem_total)} GiB VRAM, ${g.temp}°C${g.power != null ? `, ${g.power.toFixed(0)} W` : ''}.` : noGpu],
            ['spec', gpuW, () => {
                const extra = spec.gpus.filter(x => !/nvidia/i.test(x)).map(short);
                const main = nv ? `${nv.name}, ${gib(nv.vram)} GiB VRAM, driver ${nv.driver}.` : (spec.gpus.map(short).join('; ') || 'No GPU detected.');
                return main + (nv && extra.length ? ` Also: ${extra.join('; ')}.` : '');
            }],
            ['live', cpuW && w(/\b(clock|freq|frequency|ghz|mhz|speed)\b/), () => c.freq ? `CPU is running at ${(c.freq / 1000).toFixed(2)} GHz${spec && spec.cpu_max_mhz ? ` (max ${(spec.cpu_max_mhz / 1000).toFixed(2)} GHz)` : ''}.` : 'CPU frequency is not exposed on this machine.'],
            ['live', cpuW && useW, () => `CPU load is ${Math.round(c.total)}% across ${c.cores.length} threads${c.freq ? ` at ${(c.freq / 1000).toFixed(2)} GHz` : ''}${c.temp != null ? `, ${c.temp.toFixed(0)}°C` : ''}. Load average ${c.load.map(x => x.toFixed(2)).join(' ')}.`],
            ['spec', cpuW || w(/\b(cores?|threads?)\b/), () => `${spec.cpu}, ${spec.cores_physical} cores / ${spec.cores_logical} threads${spec.cpu_max_mhz ? `, up to ${(spec.cpu_max_mhz / 1000).toFixed(2)} GHz` : ''}.`],
            ['live', w(/\bswap\b/), () => `Swap is at ${Math.round(d.ram.swap)}%.`],
            ['live', w(/\b(ram|memory|mem)\b/) && w(/\b(total|installed|size|capacity)\b/), () => `${gib(d.ram.total)} GiB of RAM installed.`],
            ['live', w(/\b(ram|memory|mem)\b/), () => `RAM is ${Math.round(d.ram.percent)}% used: ${gib(d.ram.used)} of ${gib(d.ram.total)} GiB. Swap ${Math.round(d.ram.swap)}%.`],
            ['live', w(/\b(disk|disks|storage|ssd|nvme|drive|drives|space)\b/), () => d.disks.map(x => `${x.mount} ${x.percent}% used (${gib(x.used)} of ${gib(x.total)} GiB)`).join('; ') + '.'],
            ['live', w(/\b(network|internet|download|upload|bandwidth|wifi|net)\b/), () => `Download ${rate(d.net.down)}, upload ${rate(d.net.up)}.`],
            ['live', w(/\b(battery|charge|charging|plugged)\b/), () => d.battery ? `Battery at ${Math.round(d.battery.percent)}%, ${d.battery.plugged ? 'plugged in' : 'on battery'}.` : 'No battery detected.'],
            ['live', w(/\b(uptime|up time)\b|how long.*\b(on|up|running)\b/), () => `Up for ${dur(d.uptime)}.`],
            ['live', w(/\bfans?\b/), () => Object.keys(d.fans).length ? Object.entries(d.fans).map(([k, v]) => `${k} ${v} RPM`).join(', ') + '.' : 'No fan sensors are exposed on this machine.'],
            ['spec', w(/\b(os|distro|kernel|operating system|linux|cachyos|arch)\b/), () => `${spec.os}, kernel ${spec.kernel}.`],
            ['spec', w(/\b(laptop|machine|computer|hostname|model)\b/), () => `${spec.model || 'Unknown model'}, hostname ${spec.host}.`],
            ['spec', w(/\b(specs?|specifications|hardware|configuration)\b/), () => `${spec.model || spec.host} · ${spec.cpu} (${spec.cores_physical}C/${spec.cores_logical}T) · ${gib(spec.ram_total)} GiB RAM · ${nv ? nv.name : (spec.gpus[0] ? short(spec.gpus[0]) : 'no GPU')} · ${spec.os}. Full list is in the specs panel.`],
            ['live', w(/\b(status|health|diagnostics?|overview|stats|telemetry|report)\b|how('s| is| are) (my |the )?(system|pc|machine|laptop|things)/), () => {
                const p = [`CPU ${Math.round(c.total)}%${c.temp != null ? ` at ${c.temp.toFixed(0)}°C` : ''}`, `RAM ${Math.round(d.ram.percent)}%`];
                if (g) p.push(`GPU ${g.util}% at ${g.temp}°C`);
                const root = d.disks.find(x => x.mount === '/') || d.disks[0];
                if (root) p.push(`disk ${root.percent}%`);
                p.push(`net ↓${rate(d.net.down)} ↑${rate(d.net.up)}`);
                return p.join(', ') + '.';
            }],
            ['none', w(/\b(errors?|crash\w*|freez\w*|froze)\b/), () => 'Type "logs" for kernel warnings from this boot, or "logs prev" for the previous boot.']
        ];
        const hit = I.find(x => x[1]);
        if (!hit) return null;
        if (hit[0] === 'live' && !d) return 'I cannot reach the telemetry feed. Is the monitor server running?';
        if (hit[0] === 'spec' && !spec) return 'Specs are still loading, try again in a moment.';
        return hit[2]();
    }

    // thinking -> speaking (typed out) -> idle, like the original console
    function reply(text) {
        clearTimeout(timer);
        mon.busy = true;
        key('2');
        timer = setTimeout(() => {
            key('3');
            const line = say('');
            let i = 0;
            const tick = () => {
                line.textContent = text.slice(0, ++i);
                if (i < text.length) timer = setTimeout(tick, 18);
                else timer = setTimeout(() => { key('1'); lastState = 'idle'; lastSwitch = performance.now(); mon.busy = false; }, 600);
            };
            tick();
        }, 600);
    }

    document.addEventListener('keydown', e => {
        if (e.target !== inp || e.key !== 'Enter') return;
        const raw = inp.value.trim();
        const [c, ...a] = raw.toLowerCase().split(/\s+/);
        if (CMDS.hasOwnProperty(c) && (a.length === 0 || ['logs', 'auto'].includes(c))) {
            e.stopImmediatePropagation();
            say('> ' + raw, 'u');
            inp.value = '';
            if (!d && !['mon', 'logs', 'auto', 'specs'].includes(c)) return say('backend offline');
            return CMDS[c](a);
        }
        const r = answer(raw);
        if (r === null) return; // not about the system: the original J.A.R.V.I.S. replies handle it
        e.stopImmediatePropagation();
        say('> ' + raw, 'u');
        inp.value = '';
        reply(r);
    }, true);

    // ---------------------------------------------------------------- connection
    fetch('/api/specs').then(r => r.json()).then(j => { spec = j; renderSpecs(); }).catch(() => {});
    function connect() {
        if (location.protocol === 'file:') return;
        const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
        ws.onmessage = e => apply(JSON.parse(e.data));
        ws.onclose = () => { mon.tgt = null; mon.cores = false; d = null; setTimeout(connect, 1500); };
    }
    connect();
})();