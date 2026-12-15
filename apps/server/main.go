package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/SlurmKit/slurm-panel/internal/panel"
)

func main() {
	var config panel.Config
	var bind string
	var port int
	flag.StringVar(&bind, "bind", "127.0.0.1", "Listening address")
	flag.IntVar(&port, "port", 8765, "Listening port")
	flag.StringVar(&config.Endpoint, "endpoint", "", "Default cluster address for browser connections")
	flag.StringVar(&config.PublicOrigin, "public-origin", "", "External origin when serving behind a reverse proxy")
	flag.Func("allow-endpoint", "Restrict forwarding to this exact endpoint (repeatable)", func(value string) error {
		config.AllowedEndpoints = append(config.AllowedEndpoints, value)
		return nil
	})
	flag.Func("frame-origin", "Allowed iframe parent origin (repeatable)", func(value string) error {
		config.FrameOrigins = append(config.FrameOrigins, value)
		return nil
	})
	flag.Parse()
	if flag.NArg() != 0 {
		flag.Usage()
		os.Exit(2)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, bind, port, config); err != nil {
		log.Fatal(err)
	}
}

func run(ctx context.Context, bind string, port int, config panel.Config) error {
	listener, err := net.Listen("tcp", net.JoinHostPort(bind, strconv.Itoa(port)))
	if err != nil {
		return err
	}
	defer listener.Close()
	config.ListenPort = listener.Addr().(*net.TCPAddr).Port
	handler, err := panel.New(config)
	if err != nil {
		return err
	}

	server := &http.Server{
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	finished := make(chan struct{})
	defer close(finished)
	stopped := make(chan error, 1)
	go func() {
		select {
		case <-ctx.Done():
			shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			stopped <- server.Shutdown(shutdown)
		case <-finished:
		}
	}()
	fmt.Printf("Slurm Panel  http://%s\n", net.JoinHostPort(bind, strconv.Itoa(config.ListenPort)))
	if err := server.Serve(listener); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return <-stopped
}
