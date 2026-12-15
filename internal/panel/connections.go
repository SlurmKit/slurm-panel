package panel

import (
	"container/list"
	"net/url"
	"sync"
)

const maxConnections = 4096

type connection struct {
	id     string
	target url.URL
}

type connections struct {
	mu      sync.Mutex
	entries map[string]*list.Element
	recent  list.List
}

func newConnections() connections {
	return connections{entries: make(map[string]*list.Element)}
}

func (c *connections) add(id string, target url.URL) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.entries[id] = c.recent.PushFront(connection{id, target})
	if c.recent.Len() > maxConnections {
		oldest := c.recent.Back()
		delete(c.entries, oldest.Value.(connection).id)
		c.recent.Remove(oldest)
	}
}

func (c *connections) get(id string) (url.URL, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	entry, ok := c.entries[id]
	if !ok {
		return url.URL{}, false
	}
	c.recent.MoveToFront(entry)
	return entry.Value.(connection).target, true
}
