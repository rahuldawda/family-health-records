// Core compiles with the Node types only, which declare `fetch` but not the DOM's name for its first argument. STORY-089's acceptance test uses that name.
type RequestInfo = Parameters<typeof fetch>[0];
