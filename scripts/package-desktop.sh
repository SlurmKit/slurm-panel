#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export GOTOOLCHAIN=go1.26.12

platform=${1:-$(go env GOOS)}
arch=${2:-$(go env GOARCH)}
version=$(cat VERSION)
if [[ ! $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Invalid release version: $version" >&2
  exit 2
fi
case "$platform/$arch" in
  linux/amd64|linux/arm64|darwin/amd64|darwin/arm64|windows/amd64) ;;
  *) echo "Unsupported package target: $platform/$arch" >&2; exit 2 ;;
esac
if [[ $platform == darwin && $(uname -s) != Darwin ]] &&
   { ! command -v rcodesign >/dev/null || ! command -v python3 >/dev/null; }; then
  echo 'Cross-packaging a macOS app requires rcodesign and Python 3.' >&2
  exit 2
fi

mkdir -p dist
work=$(mktemp -d "$PWD/dist/.package.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
out=$PWD/dist
mkdir -p "$out" "$work/legal/licenses"
cp LICENSE NOTICE "$work/legal/"
license_dir=$work/legal/licenses
cp "$(go env GOROOT)/LICENSE" "$license_dir/Go-LICENSE"

desktop=./apps/desktop
if [[ $platform == windows ]]; then
  # Go links .syso resources from the package directory. Stage a private copy for this build.
  desktop=$work/desktop
  cp -R apps/desktop "$desktop"
  go run github.com/akavel/rsrc@v0.10.2 -arch "$arch" -ico "$desktop/packaging/icon.ico" -o "$desktop/icon_windows.syso"
fi

export GOOS=$platform GOARCH=$arch CGO_ENABLED=0
tags=production,purego
ldflags='-s -w'
binary=$work/slurm-panel-desktop
if [[ $platform == windows ]]; then
  binary+=.exe
  ldflags+=' -H=windowsgui'
fi
go build -tags "$tags" -trimpath -ldflags "$ldflags" -o "$binary" "$desktop"
# Include the notices for dependencies actually linked into this platform's binary.
go list -deps -tags "$tags" -f '{{with .Module}}{{if not .Main}}{{.Path}} {{.Dir}}{{end}}{{end}}' "$desktop" |
  sort -u | while read -r module directory; do
    [[ -n $module ]] || continue
    name=${module//\//_}
    for notice in "$directory"/LICENSE* "$directory"/NOTICE* "$directory"/COPYING*; do
      if [[ -f $notice ]]; then
        cp "$notice" "$license_dir/$name-${notice##*/}"
      fi
    done
  done

case "$platform" in
  linux)
    files=$work/debian
    mkdir -p "$files/DEBIAN" "$files/usr/bin" "$files/usr/share/applications" "$files/usr/share/doc/slurm-panel-desktop"
    install -m 755 "$binary" "$files/usr/bin/slurm-panel-desktop"
    install -Dm644 packages/ui/icon.svg "$files/usr/share/icons/hicolor/scalable/apps/slurm-panel.svg"
    install -Dm644 packages/ui/icon.png "$files/usr/share/icons/hicolor/512x512/apps/slurm-panel.png"
    install -Dm644 packages/ui/favicon.png "$files/usr/share/icons/hicolor/48x48/apps/slurm-panel.png"
    install -m 644 apps/desktop/packaging/slurm-panel.desktop "$files/usr/share/applications/"
    cp -R "$work/legal/." "$files/usr/share/doc/slurm-panel-desktop/"
    cat > "$files/DEBIAN/control" <<CONTROL
Package: slurm-panel-desktop
Version: $version
Architecture: $arch
Maintainer: SlurmKit <71559822+xx025@users.noreply.github.com>
Depends: libgtk-4-1, libwebkitgtk-6.0-4
Section: admin
Priority: optional
Description: Desktop dashboard for Slurm Workload Manager
 Connect to a Slurm REST API and manage jobs, nodes, and accounting resources.
CONTROL
    artifact=$out/slurm-panel-desktop-v${version}-linux-${arch}.deb
    dpkg-deb --root-owner-group --build "$files" "$artifact"
    ;;
  darwin)
    app="$work/Slurm Panel.app"
    mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
    install -m 755 "$binary" "$app/Contents/MacOS/slurm-panel-desktop"
    install -m 644 apps/desktop/packaging/icon.icns "$app/Contents/Resources/icon.icns"
    sed "s/@VERSION@/$version/g" apps/desktop/packaging/Info.plist > "$app/Contents/Info.plist"
    cp -R "$work/legal/." "$app/Contents/Resources/"
    artifact=$out/slurm-panel-desktop-v${version}-macos-${arch}.zip
    if [[ $(uname -s) == Darwin ]]; then
      plutil -lint "$app/Contents/Info.plist"
      codesign --force --sign - "$app"
      codesign --verify --strict "$app"
      ditto -c -k --sequesterRsrc --keepParent "$app" "$artifact"
    else
      rcodesign -C /dev/null sign "$app"
      test -s "$app/Contents/_CodeSignature/CodeResources"
      python3 -m zipfile -c "$artifact" "$app"
    fi
    ;;
  windows)
    wails_dir=$(go list -m -f '{{.Dir}}' github.com/wailsapp/wails/v3)
    artifact=$out/slurm-panel-desktop-v${version}-windows-${arch}.exe
    makensis "-DVERSION=$version" "-DOUTPUT=$artifact" "-DBINARY=$binary" \
      "-DLEGAL=$work/legal" "-DWEBVIEW2=$wails_dir/internal/commands/webview2/MicrosoftEdgeWebview2Setup.exe" \
      apps/desktop/packaging/windows.nsi
    ;;
esac
(
  cd "$out"
  shasum -a 256 "${artifact##*/}" > "${artifact##*/}.sha256"
)
printf '%s\n' "$artifact"
