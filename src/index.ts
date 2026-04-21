#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  handleVerifyCitation,
  handleBatchVerify,
  handleSearchReference,
  handleExtractCitations,
} from './tools/index.js';
import { BrowserPool } from './browser/pool.js';

const server = new McpServer({
  name: 'citation-verifier-mcp',
  version: '1.0.0',
});

// ---------------------------------------------------------------------------
// Tool: verify_citation
// ---------------------------------------------------------------------------

server.tool(
  'verify_citation',
  'Verify a citation by searching for it across scholarly and web sources',
  {
    citation: z.string().describe('The citation text to verify'),
    searchDepth: z
      .enum(['quick', 'standard', 'thorough'])
      .optional()
      .describe('How thoroughly to search'),
  },
  async (params) => {
    try {
      const result = await handleVerifyCitation({
        citation: params.citation,
        searchDepth: params.searchDepth,
      });
      return {
        content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ error: message }, null, 2) }],
      };
    }
  },
);

// ---------------------------------------------------------------------------
// Tool: batch_verify
// ---------------------------------------------------------------------------

server.tool(
  'batch_verify',
  'Verify multiple citations in parallel with configurable concurrency',
  {
    citations: z.array(z.string()).describe('Array of citation texts to verify'),
    searchDepth: z
      .enum(['quick', 'standard', 'thorough'])
      .optional()
      .describe('How thoroughly to search'),
    concurrency: z
      .number()
      .optional()
      .describe('Max parallel verifications'),
  },
  async (params) => {
    try {
      const result = await handleBatchVerify({
        citations: params.citations,
        searchDepth: params.searchDepth,
        concurrency: params.concurrency,
      });
      return {
        content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ error: message }, null, 2) }],
      };
    }
  },
);

// ---------------------------------------------------------------------------
// Tool: search_reference
// ---------------------------------------------------------------------------

server.tool(
  'search_reference',
  'Search for a reference using scholarly and web search engines',
  {
    query: z.string().describe('Search query'),
    authors: z.array(z.string()).optional(),
    title: z.string().optional(),
    year: z.string().optional(),
    maxResults: z.number().optional(),
  },
  async (params) => {
    try {
      const result = await handleSearchReference({
        query: params.query,
        authors: params.authors,
        title: params.title,
        year: params.year,
        maxResults: params.maxResults,
      });
      return {
        content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ error: message }, null, 2) }],
      };
    }
  },
);

// ---------------------------------------------------------------------------
// Tool: extract_citations
// ---------------------------------------------------------------------------

server.tool(
  'extract_citations',
  'Extract and parse citations from text',
  {
    text: z.string().describe('Text containing citations'),
    formats: z
      .array(z.enum(['apa', 'mla', 'chicago', 'harvard', 'ieee', 'vancouver']))
      .optional()
      .describe('Citation formats to look for'),
  },
  async (params) => {
    try {
      const result = await handleExtractCitations({
        text: params.text,
        formats: params.formats,
      });
      return {
        content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ error: message }, null, 2) }],
      };
    }
  },
);

// ---------------------------------------------------------------------------
// Server startup & shutdown
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write('Citation Verifier MCP server running\n');
}

// Graceful shutdown
async function shutdown(): Promise<void> {
  process.stderr.write('Shutting down Citation Verifier MCP server...\n');
  try {
    const pool = BrowserPool.getInstance();
    await pool.close();
  } catch {
    // Pool may not have been initialized
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

main().catch((err) => {
  process.stderr.write(`Fatal error: ${err}\n`);
  process.exit(1);
});