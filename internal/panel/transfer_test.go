package panel

import (
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestReadTransfer(t *testing.T) {
	large := `{"description":"` + strings.Repeat("test", 1024) + `"}`
	for _, test := range []struct {
		name, path, accept                           string
		desktop, upstream, small, encoded, negotiate bool
	}{
		{"history", "/slurmdb/v0.0.45/jobs/?step=2&step=3", "gzip, deflate, br", false, false, false, true, true},
		{"queue", "/slurm/v0.0.44/jobs/", "br, GZip; q=0.5", false, false, false, true, true},
		{"schema passthrough", "/openapi/v3", "gzip", false, true, false, true, true},
		{"small", "/slurm/v0.0.44/ping/", "gzip", false, false, true, false, true},
		{"disabled", "/slurm/v0.0.44/nodes/", "br, gzip;q=0", false, false, false, false, false},
		{"not offered", "/slurm/v0.0.44/jobs/", "br", false, false, false, false, false},
		{"webview", "/slurmdb/v0.0.44/jobs/", "gzip", true, false, false, false, false},
	} {
		t.Run(test.name, func(t *testing.T) {
			body := large
			if test.small {
				body = "{}"
			}
			target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.RequestURI != test.path {
					t.Errorf("changed path or filters %q", r.RequestURI)
				}
				if enc := r.Header.Get("Accept-Encoding"); (test.negotiate && enc != "gzip") || (!test.negotiate && enc != "") {
					t.Errorf("unexpected upstream encoding %q", enc)
				}
				if test.upstream {
					writer := gzip.NewWriter(w)
					w.Header().Set("Content-Encoding", "gzip")
					_, _ = io.WriteString(writer, body)
					writer.Close()
				} else {
					_, _ = io.WriteString(w, body)
				}
			}))
			defer target.Close()

			panel := newTestPanel(t, Config{Desktop: test.desktop})
			id := createConnection(t, panel, "http://localhost", "", target.URL)
			request := httptest.NewRequest("GET", "http://localhost/api"+test.path, nil)
			request.Header.Set("X-Panel-Request", "1")
			request.Header.Set("X-Panel-Connection", id)
			request.Header.Set("Accept-Encoding", test.accept)
			response := httptest.NewRecorder()
			panel.ServeHTTP(response, request)
			if !test.desktop && response.Header().Get("Vary") != "Accept-Encoding" {
				t.Error("missing Vary header")
			}
			if got := response.Header().Get("Content-Encoding"); (got == "gzip") != test.encoded {
				t.Fatalf("unexpected response encoding %q", got)
			}
			var reader io.Reader = response.Body
			if test.encoded {
				gz, err := gzip.NewReader(reader)
				if err != nil {
					t.Fatal(err)
				}
				defer gz.Close()
				reader = gz
			}
			if got, err := io.ReadAll(reader); err != nil || string(got) != body || response.Code != http.StatusOK {
				t.Fatalf("response mismatch, status %d, length %d, error %v", response.Code, len(got), err)
			}
		})
	}
}

func TestConditionalControllerReads(t *testing.T) {
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNotModified)
	}))
	defer target.Close()
	panel := newTestPanel(t, Config{})
	id := createConnection(t, panel, "http://localhost", "", target.URL)
	for _, test := range []struct {
		method, query string
		status        int
	}{
		{"GET", "?update_time=1234", http.StatusNotModified},
		{"GET", "", http.StatusBadGateway},
		{"POST", "?update_time=1234", http.StatusBadGateway},
	} {
		response := makeRequest(panel, test.method, "http://localhost/api/slurm/v0.0.45/nodes/"+test.query, "", id, "test", "")
		if response.Code != test.status || (test.status == http.StatusNotModified && response.Body.Len() != 0) {
			t.Errorf("%s %s returned %d", test.method, test.query, response.Code)
		}
	}
}

type deadlineTransport struct {
	timeout time.Duration
}

func (d *deadlineTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	deadline, _ := req.Context().Deadline()
	d.timeout = time.Until(deadline)
	return &http.Response{StatusCode: 200, Body: http.NoBody}, nil
}

func TestHistoryTimeoutOnlyForAccountingReads(t *testing.T) {
	panel := newTestPanel(t, Config{})
	transport := &deadlineTransport{}
	panel.client.Transport = transport
	id := createConnection(t, panel, "http://localhost", "", "http://cluster.example")
	for _, test := range []struct {
		method, path string
		long         bool
	}{
		{"GET", "/slurmdb/v0.0.45/jobs/?start_time=1", true},
		{"POST", "/slurmdb/v0.0.45/jobs/", false},
		{"GET", "/slurm/v0.0.45/jobs/", false},
	} {
		makeRequest(panel, test.method, "http://localhost/api"+test.path, "", id, "test", "")
		if transport.timeout <= 0 || (transport.timeout > time.Minute) != test.long {
			t.Errorf("unexpected timeout %v for %s %s", transport.timeout, test.method, test.path)
		}
	}
}
