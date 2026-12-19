# Local PKGBUILD: run `makepkg -si` from the project folder.
pkgname=jarvis-monitor
pkgver=0.1.0
pkgrel=1
pkgdesc='Holo-orb Linux system monitor (web + native window)'
arch=(any)
url='https://kam.software'
license=(MIT) # change to your license
depends=(python python-fastapi python-uvicorn python-websockets python-psutil)
optdepends=('python-pywebview: native window (check the exact name with paru -Ss pywebview)'
            'webkit2gtk-4.1: GTK backend for pywebview'
            'python-nvidia-ml-py: NVIDIA GPU stats (AUR, check the exact name)'
            'chromium: fallback app window if pywebview is missing')

package() {
  cd "$startdir"
  install -d "$pkgdir/usr/lib/jarvis-monitor"
  cp -r jarvis_monitor "$pkgdir/usr/lib/jarvis-monitor/"
  find "$pkgdir" -name __pycache__ -prune -exec rm -rf {} +
  printf '#!/bin/sh\nPYTHONPATH=/usr/lib/jarvis-monitor exec python -m jarvis_monitor.app "$@"\n' |
    install -Dm755 /dev/stdin "$pkgdir/usr/bin/jarvis-monitor"
  printf '#!/bin/sh\nPYTHONPATH=/usr/lib/jarvis-monitor exec python -m jarvis_monitor.server "$@"\n' |
    install -Dm755 /dev/stdin "$pkgdir/usr/bin/jarvis-monitor-web"
  install -Dm644 jarvis-monitor.desktop "$pkgdir/usr/share/applications/jarvis-monitor.desktop"
}
