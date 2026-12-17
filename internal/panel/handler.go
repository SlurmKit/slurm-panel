// Package panel serves the dashboard and forwards authenticated Slurm requests.
package panel

import (
	"bytes"
	"compress/gzip"
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"path"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/SlurmKit/slurm-panel"
	"github.com/SlurmKit/slurm-panel/packages/ui"
)

const (
	maxConnectionBody = 8192
	maxRequestBody    = 16 * 1024 * 1024
)

var (
	originPattern = regexp.MustCompile(`^https?://[A-Za-z0-9.-]+(:[0-9]+)?$`)
	apiRoute      = regexp.MustCompile(`^/(slurm|slurmdb|util)/v[0-9.]+/[A-Za-z0-9_.,:@+ /=\[\]-]*$`)
	historyRoute  = regexp.MustCompile(`^/slurmdb/v[0-9.]+/jobs/?$`)
	errBodySize   = errors.New("invalid request length")
)

// Config controls the shared panel handler. Desktop is for Wails' private asset handler.
// The regular HTTP listener must use the default value of Desktop.
type Config struct {
	Endpoint         string
	AllowedEndpoints []string
	PublicOrigin     string
	FrameOrigins     []string
	ListenPort       int
	Desktop          bool
}

type handler struct {
	config      Config
	publicHost  string
	ancestors   string
	allowed     map[string]struct{}
	connections connections
	client      *http.Client
}

// New constructs a panel with its own connection cache and upstream client.
func New(config Config) (http.Handler, error) {
	for _, origin := range config.FrameOrigins {
		if !originPattern.MatchString(origin) {
			return nil, fmt.Errorf("invalid frame origin %q", origin)
		}
	}
	var publicHost string
	if config.PublicOrigin != "" {
		if !originPattern.MatchString(config.PublicOrigin) {
			return nil, fmt.Errorf("invalid public origin %q", config.PublicOrigin)
		}
		parsed, err := url.Parse(config.PublicOrigin)
		if err != nil {
			return nil, fmt.Errorf("invalid public origin: %w", err)
		}
		publicHost = parsed.Host
		if len(config.AllowedEndpoints) == 0 {
			if config.Endpoint == "" {
				return nil, errors.New("--public-origin requires --allow-endpoint or --endpoint")
			}
			config.AllowedEndpoints = []string{config.Endpoint}
		}
	}
	if config.Endpoint != "" {
		if _, err := parseEndpoint(config.Endpoint); err != nil {
			return nil, fmt.Errorf("invalid --endpoint: %w", err)
		}
	}
	allowed := make(map[string]struct{}, len(config.AllowedEndpoints))
	for _, value := range config.AllowedEndpoints {
		target, err := parseEndpoint(value)
		if err != nil {
			return nil, fmt.Errorf("invalid --allow-endpoint: %w", err)
		}
		allowed[endpointKey(target)] = struct{}{}
	}
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.Proxy = nil
	transport.DisableCompression = true
	return &handler{
		config: config, publicHost: publicHost,
		ancestors: strings.Join(append([]string{"'self'"}, config.FrameOrigins...), " "),
		allowed:   allowed, connections: newConnections(),
		client: &http.Client{
			Transport: transport,
			CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
				return http.ErrUseLastResponse
			},
		},
	}, nil
}

func parseEndpoint(input string) (url.URL, error) {
	if len(input) > 2048 || strings.ContainsAny(input, "\\?#") ||
		strings.ContainsFunc(input, func(r rune) bool { return unicode.IsSpace(r) || unicode.IsControl(r) }) {
		return url.URL{}, errors.New("expected an HTTP(S) endpoint without a query or fragment")
	}
	target, err := url.Parse(strings.TrimRight(input, "/"))
	if err != nil || (target.Scheme != "http" && target.Scheme != "https") ||
		target.Hostname() == "" || target.User != nil || hasDotSegments(target.Path) {
		return url.URL{}, errors.New("expected an HTTP(S) endpoint without credentials or dot segments")
	}
	if port := target.Port(); port != "" {
		if value, err := strconv.ParseUint(port, 10, 16); err != nil || value == 0 {
			return url.URL{}, errors.New("invalid port")
		}
	}
	return *target, nil
}

func endpointKey(target url.URL) string {
	port, _ := strconv.Atoi(target.Port())
	if port == 0 {
		port = 443
		if target.Scheme == "http" {
			port = 80
		}
	}
	host := net.JoinHostPort(strings.ToLower(target.Hostname()), strconv.Itoa(port))
	return target.Scheme + "://" + host + target.EscapedPath()
}

func hasDotSegments(value string) bool {
	for part := range strings.SplitSeq(value, "/") {
		if part == "." || part == ".." {
			return true
		}
	}
	return false
}

func (h *handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	header := w.Header()
	header.Set("Cache-Control", "no-store")
	header.Set("Referrer-Policy", "no-referrer")
	header.Set("X-Content-Type-Options", "nosniff")
	header.Set("Content-Security-Policy", "default-src 'self'; connect-src 'self' http: https:; frame-ancestors "+h.ancestors+"; base-uri 'none'")

	if h.publicHost != "" && !h.validPublicHost(r.Host) {
		replyError(w, http.StatusForbidden, "Host does not match --public-origin. Use the configured panel URL or check the proxy Host header.")
		return
	}
	if r.Method == http.MethodGet {
		if r.URL.Path == "/settings" && r.URL.RawQuery == "" && !r.URL.ForceQuery {
			replyJSON(w, http.StatusOK, struct {
				Endpoint   string `json:"endpoint"`
				Forwarding bool   `json:"forwarding"`
				Desktop    bool   `json:"desktop,omitempty"`
				Version    string `json:"version"`
			}{Endpoint: h.config.Endpoint, Forwarding: true, Desktop: h.config.Desktop, Version: slurmpanel.Version()})
			return
		}
		if serveAsset(w, r.URL.Path) {
			return
		}
	}
	isAPI := strings.HasPrefix(r.URL.Path, "/api/")
	if r.URL.Path == "/connections" || isAPI {
		if !h.validRequest(r) {
			replyError(w, http.StatusForbidden, "Panel request required")
			return
		}
		if isAPI {
			h.forward(w, r)
			return
		}
		if r.Method == http.MethodPost && r.URL.RawQuery == "" && !r.URL.ForceQuery {
			h.connect(w, r)
			return
		}
	}
	replyError(w, http.StatusNotFound, "Unknown route")
}

func (h *handler) validPublicHost(host string) bool {
	port := strconv.Itoa(h.config.ListenPort)
	return host == h.publicHost || host == net.JoinHostPort("127.0.0.1", port) || host == net.JoinHostPort("localhost", port)
}

func (h *handler) validRequest(r *http.Request) bool {
	if r.Header.Get("X-Panel-Request") != "1" {
		return false
	}
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true
	}
	if h.config.PublicOrigin != "" {
		return origin == h.config.PublicOrigin
	}
	if h.config.Desktop && r.Host == "localhost" {
		// WKWebView and WebKitGTK can serialize a local custom-scheme origin as null.
		return origin == "wails://localhost" || origin == "null"
	}
	return origin == "http://"+r.Host || origin == "https://"+r.Host
}

func serveAsset(w http.ResponseWriter, route string) bool {
	filename := strings.TrimPrefix(route, "/")
	switch route {
	case "/":
		filename = "index.html"
	case "/form.js":
		filename = "components/form.js"
	}
	var mediaType string
	switch path.Ext(filename) {
	case ".html":
		mediaType = "text/html; charset=utf-8"
	case ".js":
		mediaType = "text/javascript; charset=utf-8"
	case ".css":
		mediaType = "text/css; charset=utf-8"
	case ".svg":
		mediaType = "image/svg+xml"
	case ".png":
		mediaType = "image/png"
	default:
		return false
	}
	body, err := ui.Assets.ReadFile(filename)
	if err != nil {
		return false
	}
	w.Header().Set("Content-Type", mediaType)
	_, _ = w.Write(body)
	return true
}

func (h *handler) connect(w http.ResponseWriter, r *http.Request) {
	var doc struct {
		Endpoint string `json:"endpoint"`
	}
	body, err := readBody(r, maxConnectionBody)
	if err != nil || json.Unmarshal(body, &doc) != nil {
		replyError(w, http.StatusBadRequest, "Invalid endpoint")
		return
	}
	target, err := parseEndpoint(doc.Endpoint)
	if err != nil {
		replyError(w, http.StatusBadRequest, "Invalid endpoint")
		return
	}
	if _, ok := h.allowed[endpointKey(target)]; len(h.allowed) != 0 && !ok {
		replyError(w, http.StatusForbidden, "Cluster endpoint is not allowed")
		return
	}
	var key [32]byte
	rand.Read(key[:])
	id := base64.RawURLEncoding.EncodeToString(key[:])
	h.connections.add(id, target)
	replyJSON(w, http.StatusCreated, map[string]string{"id": id})
}

func (h *handler) forward(w http.ResponseWriter, r *http.Request) {
	target, ok := h.connections.get(r.Header.Get("X-Panel-Connection"))
	if !ok {
		w.Header().Set("X-Panel-Connection-Expired", "1")
		replyError(w, http.StatusGone, "Connection expired. Reconnect to the cluster.")
		return
	}
	route := strings.TrimPrefix(r.URL.Path, "/api")
	escaped, ok := strings.CutPrefix(r.URL.EscapedPath(), "/api")
	if !ok || (!strings.HasPrefix(escaped, "/")) ||
		(route != "/openapi/v3" && !apiRoute.MatchString(route)) || hasDotSegments(route) {
		replyError(w, http.StatusNotFound, "Unknown API route")
		return
	}
	switch r.Method {
	case http.MethodGet, http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
	default:
		replyError(w, http.StatusMethodNotAllowed, "Unsupported request method")
		return
	}
	token := r.Header.Get("X-Slurm-User-Token")
	if token == "" && r.Method != http.MethodGet {
		replyError(w, http.StatusUnauthorized, "Missing token")
		return
	}
	body, err := readBody(r, maxRequestBody)
	if err != nil {
		replyError(w, http.StatusBadRequest, "Invalid request length")
		return
	}
	target.RawPath = target.EscapedPath() + escaped
	target.Path += route
	target.RawQuery = r.URL.RawQuery
	target.ForceQuery = r.URL.ForceQuery
	timeout := 25 * time.Second
	if r.Method == http.MethodGet && historyRoute.MatchString(route) {
		// An explicit accounting search can span months on a remote cluster.
		timeout = 110 * time.Second
	}
	ctx, cancel := context.WithTimeout(r.Context(), timeout)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, r.Method, target.String(), bytes.NewReader(body))
	if err != nil {
		replyError(w, http.StatusBadGateway, "Cluster connection failed")
		return
	}
	request.Header.Set("Accept", "application/json")
	// Negotiate only the encoding we can relay. Wails serves a local webview.
	compress := false
	if !h.config.Desktop && r.Method == http.MethodGet {
		w.Header().Add("Vary", "Accept-Encoding")
		compress = acceptsGzip(r.Header.Get("Accept-Encoding"))
		if compress {
			request.Header.Set("Accept-Encoding", "gzip")
		}
	}
	if token != "" {
		request.Header.Set("X-Slurm-User-Token", token)
	}
	if len(body) > 0 {
		request.Header.Set("Content-Type", "application/json")
	}
	response, err := h.client.Do(request)
	if err != nil {
		replyError(w, http.StatusBadGateway, "Cluster connection failed")
		return
	}
	defer response.Body.Close()
	// Slurm uses 304 for an unchanged snapshot queried with update_time.
	if response.StatusCode == http.StatusNotModified && r.Method == http.MethodGet && r.URL.Query().Has("update_time") {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	if response.StatusCode >= 300 && response.StatusCode < 400 {
		replyError(w, http.StatusBadGateway, "Unexpected cluster redirect")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	if compress && strings.EqualFold(response.Header.Get("Content-Encoding"), "gzip") {
		w.Header().Set("Content-Encoding", "gzip")
	} else if compress && response.StatusCode == http.StatusOK && (response.ContentLength < 0 || response.ContentLength >= 1024) {
		// Stream without buffering a second copy of the entire list.
		w.Header().Set("Content-Encoding", "gzip")
		writer, _ := gzip.NewWriterLevel(w, gzip.BestSpeed)
		defer writer.Close()
		_, _ = io.Copy(writer, response.Body)
		return
	}
	w.WriteHeader(response.StatusCode)
	_, _ = io.Copy(w, response.Body)
}

func acceptsGzip(header string) bool {
	for item := range strings.SplitSeq(header, ",") {
		name, weight, hasWeight := strings.Cut(item, ";")
		if !strings.EqualFold(strings.TrimSpace(name), "gzip") {
			continue
		}
		if !hasWeight {
			return true
		}
		key, value, ok := strings.Cut(weight, "=")
		q, err := strconv.ParseFloat(strings.TrimSpace(value), 64)
		return ok && strings.EqualFold(strings.TrimSpace(key), "q") && err == nil && q > 0 && q <= 1
	}
	return false
}

func readBody(r *http.Request, limit int64) ([]byte, error) {
	if r.ContentLength > limit {
		return nil, errBodySize
	}
	if r.Body == nil || r.Body == http.NoBody {
		return nil, nil
	}
	body, err := io.ReadAll(io.LimitReader(r.Body, limit+1))
	if int64(len(body)) > limit {
		return nil, errBodySize
	}
	return body, err
}

func replyJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func replyError(w http.ResponseWriter, status int, message string) {
	replyJSON(w, status, map[string]string{"error": message})
}
