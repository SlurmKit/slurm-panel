package main

import (
	"flag"
	"log"

	"github.com/SlurmKit/slurm-panel/internal/panel"
	"github.com/SlurmKit/slurm-panel/packages/ui"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

func main() {
	endpoint := flag.String("endpoint", "", "Default Slurm REST API endpoint")
	flag.Parse()

	// The handler runs inside Wails' asset server. No local TCP port is needed.
	handler, err := panel.New(panel.Config{Endpoint: *endpoint, Desktop: true})
	if err != nil {
		log.Fatal(err)
	}
	icon, err := ui.Assets.ReadFile("icon.png")
	if err != nil {
		log.Fatal(err)
	}
	app := application.New(application.Options{
		Name:        "Slurm Panel",
		Icon:        icon,
		Description: "Desktop dashboard for Slurm Workload Manager",
		Assets: application.AssetOptions{
			Handler:        handler,
			DisableLogging: true,
		},
		Linux: application.LinuxOptions{ApplicationID: "io.slurmkit.panel", ProgramName: "slurm-panel"},
		Mac:   application.MacOptions{ApplicationShouldTerminateAfterLastWindowClosed: true},
	})
	window := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:                      "Slurm Panel",
		URL:                        "/",
		Width:                      1280,
		Height:                     840,
		MinWidth:                   360,
		MinHeight:                  540,
		DefaultContextMenuDisabled: true,
	})
	// WebKit's media query can disagree with the desktop appearance portal.
	syncTheme := func() {
		palette := "light"
		if app.Env.IsDarkMode() {
			palette = "dark"
		}
		window.ExecJS(`window.dispatchEvent(new CustomEvent("slurm-panel:system-theme", {detail: "` + palette + `"}))`)
	}
	window.OnWindowEvent(events.Common.WindowRuntimeReady, func(*application.WindowEvent) { syncTheme() })
	app.Event.OnApplicationEvent(events.Common.ThemeChanged, func(*application.ApplicationEvent) { syncTheme() })
	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
