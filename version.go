// Package slurmpanel provides build information shared by the web and desktop apps.
package slurmpanel

import (
	_ "embed"
	"strings"
)

//go:embed VERSION
var version string

// Version returns the panel version used by the release and packaging scripts.
func Version() string {
	return strings.TrimSpace(version)
}
