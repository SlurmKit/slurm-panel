package panel

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestForwarding(t *testing.T) {
	target := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/gateway/openapi/v3":
			if r.Header.Get("X-Slurm-User-Token") == "" {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
		case "/gateway/slurm/v0.0.44/job/5+6":
			if r.Method != http.MethodPost || r.RequestURI != "/gateway/slurm/v0.0.44/job/5%2B6?filter=abc%2F123" {
				t.Errorf("forwarded %s %s", r.Method, r.RequestURI)
			}
			body, err := io.ReadAll(r.Body)
			if err != nil || string(body) != `{"job":{"name":"demo"}}` {
				t.Errorf("forwarded body %q, error %v", body, err)
			}
			if r.Header.Get("Content-Type") != "application/json" || r.Header.Get("X-Slurm-User-Token") != "test-jwt" || r.Header.Get("Cookie") != "" || r.Header.Get("X-Panel-Connection") != "" {
				t.Error("unexpected upstream headers")
			}
		case "/gateway/slurm/v0.0.44/redirect":
			http.Redirect(w, r, "/gateway/slurm/v0.0.44/elsewhere", http.StatusTemporaryRedirect)
			return
		default:
			t.Errorf("unexpected route %s", r.RequestURI)
			w.WriteHeader(http.StatusNotFound)
			return
		}
		_, _ = io.WriteString(w, `{"ok":true}`)
	}))
	defer target.Close()

	endpoint := target.URL + "/gateway"
	panel := newTestPanel(t, Config{Endpoint: endpoint, PublicOrigin: "https://panel.example", ListenPort: 8765, FrameOrigins: []string{"https://portal.example"}})
	panel.client.Transport = target.Client().Transport
	settings := makeRequest(panel, http.MethodGet, "http://127.0.0.1:8765/settings", "", "", "", "")
	if settings.Code != http.StatusOK || !strings.Contains(settings.Body.String(), endpoint) ||
		!strings.Contains(settings.Header().Get("Content-Security-Policy"), "frame-ancestors 'self' https://portal.example") {
		t.Fatalf("invalid settings response: %d %s", settings.Code, settings.Body)
	}
	id := createConnection(t, panel, "https://panel.example", "https://panel.example", endpoint+"/")

	for _, test := range []struct {
		name, method, route, origin, id, token, body string
		want                                         int
	}{
		{"anonymous probe", "GET", "/api/openapi/v3", "", id, "", "", 401},
		{"authenticated probe", "GET", "/api/openapi/v3", "", id, "test-jwt", "", 200},
		{"encoded path and write", "POST", "/api/slurm/v0.0.44/job/5%2B6?filter=abc%2F123", "https://panel.example", id, "test-jwt", `{"job":{"name":"demo"}}`, 200},
		{"missing token", "DELETE", "/api/slurm/v0.0.44/job/5", "", id, "", "", 401},
		{"foreign origin", "GET", "/api/openapi/v3", "https://other.example", id, "test-jwt", "", 403},
		{"expired connection", "GET", "/api/openapi/v3", "", "unknown-id", "", "", 410},
		{"encoded traversal", "GET", "/api/slurm/v0.0.44/%2e%2e/other", "", id, "", "", 404},
		{"encoded route prefix", "GET", "/api%2Fopenapi/v3", "", id, "", "", 404},
		{"redirect refused", "GET", "/api/slurm/v0.0.44/redirect", "", id, "test-jwt", "", 502},
		{"unlisted endpoint", "POST", "/connections", "https://panel.example", "", "", `{"endpoint":"https://other.example"}`, 403},
		{"large connection body", "POST", "/connections", "https://panel.example", "", "", strings.Repeat(" ", maxConnectionBody+1), 400},
	} {
		t.Run(test.name, func(t *testing.T) {
			response := makeRequest(panel, test.method, "https://panel.example"+test.route, test.origin, test.id, test.token, test.body)
			if response.Code != test.want {
				t.Fatalf("got %d, want %d: %s", response.Code, test.want, response.Body)
			}
		})
	}
}

func TestDesktopOrigins(t *testing.T) {
	for _, host := range []string{"wails://localhost", "http://wails.localhost"} {
		t.Run(host, func(t *testing.T) {
			panel := newTestPanel(t, Config{Desktop: true})
			page := makeRequest(panel, http.MethodGet, host+"/", "", "", "", "")
			if page.Code != http.StatusOK || !strings.Contains(page.Body.String(), `<html lang="en">`) {
				t.Fatalf("embedded dashboard was not served: %d", page.Code)
			}
			createConnection(t, panel, host, host, "https://cluster.example/gateway")
		})
	}
	createConnection(t, newTestPanel(t, Config{Desktop: true}), "wails://localhost", "null", "https://cluster.example")
	response := makeRequest(newTestPanel(t, Config{}), "POST", "http://localhost/connections", "null", "", "", `{"endpoint":"https://cluster.example"}`)
	if response.Code != http.StatusForbidden {
		t.Fatalf("browser accepted a desktop-only origin: %d", response.Code)
	}
}

func TestConnectionCacheEvictsLeastRecent(t *testing.T) {
	cache := newConnections()
	target, err := parseEndpoint("https://cluster.example")
	if err != nil {
		t.Fatal(err)
	}
	for i := range maxConnections {
		cache.add(string(rune(i)), target)
	}
	cache.get(string(rune(0)))
	cache.add("new", target)
	if _, ok := cache.get(string(rune(1))); ok {
		t.Fatal("least recently accessed connection was not evicted")
	}
	if _, ok := cache.get(string(rune(0))); !ok {
		t.Fatal("recently accessed connection was evicted")
	}
}

func TestEndpointAllowlistAtDefaultPort(t *testing.T) {
	panel := newTestPanel(t, Config{
		Endpoint: "https://cluster.example:443/gateway",
		PublicOrigin: "https://panel.example",
	})
	createConnection(t, panel, "https://panel.example", "https://panel.example", "https://cluster.example/gateway")
}

func newTestPanel(t *testing.T, config Config) *handler {
	t.Helper()
	result, err := New(config)
	if err != nil {
		t.Fatal(err)
	}
	return result.(*handler)
}

func createConnection(t *testing.T, panel http.Handler, host, origin, endpoint string) string {
	t.Helper()
	body, err := json.Marshal(map[string]string{"endpoint": endpoint})
	if err != nil {
		t.Fatal(err)
	}
	response := makeRequest(panel, http.MethodPost, host+"/connections", origin, "", "", string(body))
	var result struct{ ID string }
	if err := json.Unmarshal(response.Body.Bytes(), &result); err != nil || response.Code != http.StatusCreated || result.ID == "" {
		t.Fatalf("could not create connection: %d %s", response.Code, response.Body)
	}
	return result.ID
}

func makeRequest(panel http.Handler, method, url, origin, id, token, body string) *httptest.ResponseRecorder {
	request := httptest.NewRequest(method, url, strings.NewReader(body))
	request.Header.Set("X-Panel-Request", "1")
	request.Header.Set("Cookie", "private=browser-state")
	request.Header.Set("Origin", origin)
	request.Header.Set("X-Panel-Connection", id)
	request.Header.Set("X-Slurm-User-Token", token)
	response := httptest.NewRecorder()
	panel.ServeHTTP(response, request)
	return response
}
