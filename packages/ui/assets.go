// Package ui embeds the dashboard for the HTTP server and desktop application.
package ui

import "embed"

//go:embed index.html icon.png icon.svg favicon.png style.css app.js components/*.js i18n/*.js i18n/locales/*.js slurm/*.js
var Assets embed.FS
