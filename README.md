# Citation Verifier MCP Server

An MCP (Model Context Protocol) server that allows AI agents to check and verify references and citations used in writing. Uses Playwright headless browser automation to search Google Scholar, Google, and resolve DOIs — no API keys required.

## Features

- **verify_citation** — Verify a single citation by searching scholarly and web sources
- **batch_verify** — Verify multiple citations in parallel with configurable concurrency
- **search_reference** — Search for a reference using Google Scholar and web search
- **extract_citations** — Extract and parse citations from text (supports APA, MLA, Chicago, Harvard, IEEE, Vancouver)

All searches use Playwright with headless Chromium — no API keys or external services needed.

## Installation

```bash
git clone <repo-url> && cd citation-verifier-mcp
npm install
npx playwright install chromium
npm run build
```

## Usage

### Running the Server

```bash
npm start
```

The server communicates via stdio (stdin/stdout) using the MCP protocol.

### Configuring with Claude Desktop

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "citation-verifier": {
      "command": "node",
      "args": ["/path/to/citation-verifier-mcp/dist/index.js"]
    }
  }
}
```

### Configuring with Claude Code

Add to `.claude/settings.json`:

```json
{
  "mcpServers": {
    "citation-verifier": {
      "command": "node",
      "args": ["/path/to/citation-verifier-mcp/dist/index.js"]
    }
  }
}
```

## MCP Tools

### verify_citation

Verify a citation by searching for it across scholarly and web sources.

**Parameters:**
- `citation` (string, required) — The citation text to verify
- `searchDepth` (enum: "quick" | "standard" | "thorough") — How thoroughly to search

**Returns:** A `VerificationResult` with:
- `status` — "verified" | "partially-verified" | "not-found" | "contradicted" | "error"
- `confidence` — Score from 0 to 1
- `sources` — Array of matching sources with URLs, snippets, and match scores
- `errors` — Any errors encountered during verification

### batch_verify

Verify multiple citations in parallel.

**Parameters:**
- `citations` (string[], required) — Array of citation texts
- `searchDepth` (enum) — Search depth for all citations
- `concurrency` (number, optional) — Max parallel verifications (default: 3)

### search_reference

Search for a reference using scholarly and web search engines.

**Parameters:**
- `query` (string, required) — Search query
- `authors` (string[], optional) — Author names to include
- `title` (string, optional) — Title to search for
- `year` (string, optional) — Publication year
- `maxResults` (number, optional) — Maximum results to return

### extract_citations

Extract and parse citations from text.

**Parameters:**
- `text` (string, required) — Text containing citations
- `formats` (string[], optional) — Citation formats to look for (apa, mla, chicago, harvard, ieee, vancouver)

## Architecture

```
src/
├── index.ts              # MCP server entry point & tool registration
├── types/index.ts        # TypeScript interfaces
├── browser/
│   ├── pool.ts           # Singleton browser pool with anti-detection
│   ├── scholar-search.ts  # Google Scholar search
│   ├── web-search.ts     # Google web search fallback
│   ├── doi-verify.ts     # DOI/URL direct verification
│   └── index.ts          # Barrel export
└── tools/
    ├── verify-citation.ts    # Citation verification orchestration
    ├── batch-verify.ts      # Batch verification with concurrency
    ├── search-reference.ts  # Reference search
    ├── extract-citations.ts # Citation parsing & extraction
    ├── citation-matcher.ts  # Fuzzy citation matching (Levenshtein)
    └── index.ts             # Barrel export
```

## Browser Automation Details

- **Browser Pool**: Singleton pattern with lazy initialization, page reuse, and graceful cleanup
- **Anti-detection**: Rotated user agents, realistic viewport, `navigator.webdriver` override, rate limiting (1-3s between requests)
- **Search Strategy**: Google Scholar first, then Google web search as fallback, with DOI/URL direct verification when available
- **Citation Matching**: Weighted scoring (title 0.5, author 0.3, year 0.2) with fuzzy matching via Levenshtein distance

## Development

```bash
npm run dev          # Watch mode TypeScript compilation
npm test             # Run all tests
npm run test:watch   # Run tests in watch mode
```

## License

MIT