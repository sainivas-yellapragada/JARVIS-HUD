"""Hardware stats collector: psutil for the basics, NVML for NVIDIA GPUs."""
import subprocess
import time

import psutil

try:
    import pynvml
except ImportError:  # GPU stats are optional
    pynvml = None

NIC_SKIP = ("docker", "br-", "veth", "virbr")
FS_OK = {"ext4", "btrfs", "xfs", "f2fs", "ntfs", "ntfs3", "exfat", "vfat"}


class Collector:
    def __init__(self, use_gpu=True):
        self.gpu = None
        if use_gpu and pynvml:
            try:
                pynvml.nvmlInit()
                self.gpu = pynvml.nvmlDeviceGetHandleByIndex(0)
            except Exception:
                pass
        self._net, self._t = self._nic(), time.time()
        self._n, self._top, self._disks = 0, [], []
        psutil.cpu_percent(percpu=True)  # prime the counters

    def _nic(self):
        rx = tx = 0
        for name, c in psutil.net_io_counters(pernic=True).items():
            if name == "lo" or name.startswith(NIC_SKIP):
                continue
            rx += c.bytes_recv
            tx += c.bytes_sent
        return rx, tx

    def _sensors(self):
        temps, fans = {}, {}
        try:
            for chip, ents in psutil.sensors_temperatures().items():
                vals = [e.current for e in ents if e.current]
                if vals:
                    temps[chip] = round(max(vals), 1)
        except Exception:
            pass
        try:
            for chip, ents in psutil.sensors_fans().items():
                for i, e in enumerate(ents):
                    fans[f"{chip}:{e.label or i}"] = e.current
        except Exception:
            pass
        return temps, fans

    def _read_disks(self):
        seen, out = set(), []
        for p in psutil.disk_partitions(all=False):
            if p.fstype not in FS_OK or p.device in seen:  # btrfs subvolumes share a device
                continue
            seen.add(p.device)
            try:
                u = psutil.disk_usage(p.mountpoint)
            except OSError:
                continue
            out.append({"mount": p.mountpoint, "percent": u.percent, "used": u.used, "total": u.total})
        return out

    def _read_gpu(self):
        if not self.gpu:
            return None
        h = self.gpu
        try:
            name = pynvml.nvmlDeviceGetName(h)
            u = pynvml.nvmlDeviceGetUtilizationRates(h)
            m = pynvml.nvmlDeviceGetMemoryInfo(h)
            out = {
                "name": name.decode() if isinstance(name, bytes) else name,
                "util": u.gpu,
                "mem_used": m.used,
                "mem_total": m.total,
                "temp": pynvml.nvmlDeviceGetTemperature(h, pynvml.NVML_TEMPERATURE_GPU),
                "power": None,
                "fan": None,
            }
            try:
                out["power"] = pynvml.nvmlDeviceGetPowerUsage(h) / 1000
            except Exception:
                pass
            try:
                out["fan"] = pynvml.nvmlDeviceGetFanSpeed(h)
            except Exception:  # laptops usually don't expose it
                pass
            return out
        except Exception:
            return None

    def _read_top(self):
        rows = [p.info for p in psutil.process_iter(["name", "cpu_percent", "memory_percent"])]
        rows.sort(key=lambda i: i["cpu_percent"] or 0, reverse=True)
        return [
            {"name": i["name"] or "?", "cpu": round(i["cpu_percent"] or 0, 1), "mem": round(i["memory_percent"] or 0, 1)}
            for i in rows[:5]
        ]

    def sample(self):
        now = time.time()
        dt = max(now - self._t, 1e-3)
        rx, tx = self._nic()
        net = {"down": (rx - self._net[0]) / dt, "up": (tx - self._net[1]) / dt}
        self._net, self._t = (rx, tx), now

        cores = psutil.cpu_percent(percpu=True)
        vm, sw = psutil.virtual_memory(), psutil.swap_memory()
        freq = psutil.cpu_freq()
        temps, fans = self._sensors()
        cpu_t = temps.get("coretemp") or temps.get("k10temp") or next(iter(temps.values()), None)

        if self._n % 10 == 0:
            self._disks = self._read_disks()
        if self._n % 3 == 0:
            self._top = self._read_top()
        self._n += 1

        try:
            b = psutil.sensors_battery()
        except Exception:
            b = None

        return {
            "t": now,
            "cpu": {
                "total": sum(cores) / max(len(cores), 1),
                "cores": cores,
                "freq": freq.current if freq else None,
                "temp": cpu_t,
                "load": psutil.getloadavg(),
            },
            "ram": {"percent": vm.percent, "used": vm.used, "total": vm.total, "swap": sw.percent},
            "gpu": self._read_gpu(),
            "net": net,
            "disks": self._disks,
            "temps": temps,
            "fans": fans,
            "battery": {"percent": b.percent, "plugged": b.power_plugged} if b else None,
            "uptime": now - psutil.boot_time(),
            "top": self._top,
        }


def kernel_log(boot=0, n=40):
    """Kernel warnings/errors for this boot (0) or the previous one (-1)."""
    try:
        r = subprocess.run(
            ["journalctl", "-k", "-p", "warning", "-b", str(boot), "-n", str(n), "--no-pager", "-o", "short"],
            capture_output=True, text=True, timeout=6,
        )
        return (r.stdout or r.stderr).strip().splitlines()
    except Exception as e:
        return [f"journalctl failed: {e}"]


def _read(path):
    try:
        with open(path) as f:
            return f.read().strip()
    except Exception:
        return ""


def specs(collector=None):
    """Static hardware/OS info (read once, cached by the server)."""
    import platform
    import re
    import shutil

    cpu = ""
    for line in _read("/proc/cpuinfo").splitlines():
        if line.startswith("model name"):
            cpu = re.sub(r"\s+", " ", re.sub(r"\((R|TM)\)", "", line.split(":", 1)[1])).strip()
            break
    os_name = ""
    for line in _read("/etc/os-release").splitlines():
        if line.startswith("PRETTY_NAME="):
            os_name = line.split("=", 1)[1].strip('"')
    dmi = "/sys/devices/virtual/dmi/id/"
    model = " ".join(x for x in (_read(dmi + "sys_vendor"), _read(dmi + "product_version") or _read(dmi + "product_name")) if x)

    gpus = []
    if shutil.which("lspci"):
        try:
            out = subprocess.run(["lspci"], capture_output=True, text=True, timeout=4).stdout
            gpus = [l.split(": ", 1)[-1] for l in out.splitlines() if re.search(r"VGA|3D controller|Display controller", l)]
        except Exception:
            pass

    nv = None
    if collector and collector.gpu:
        try:
            h = collector.gpu
            name = pynvml.nvmlDeviceGetName(h)
            drv = pynvml.nvmlSystemGetDriverVersion()
            nv = {
                "name": name.decode() if isinstance(name, bytes) else name,
                "driver": drv.decode() if isinstance(drv, bytes) else drv,
                "vram": pynvml.nvmlDeviceGetMemoryInfo(h).total,
            }
        except Exception:
            pass

    freq = psutil.cpu_freq()
    return {
        "host": platform.node(),
        "model": model,
        "os": os_name or platform.platform(),
        "kernel": platform.release(),
        "cpu": cpu or platform.processor(),
        "cores_physical": psutil.cpu_count(logical=False),
        "cores_logical": psutil.cpu_count(),
        "cpu_max_mhz": freq.max if freq else None,
        "ram_total": psutil.virtual_memory().total,
        "swap_total": psutil.swap_memory().total,
        "gpus": gpus,
        "nvidia": nv,
        "disks": [{"mount": d["mount"], "total": d["total"]} for d in (collector._read_disks() if collector else [])],
    }
