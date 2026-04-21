import type {
  VerifyCitationParams,
  VerificationResult,
  VerificationStatus,
  Citation,
  SourceMatch,
  SearchHit,
} from '../types/index.js';
import { parseCitation } from './extract-citations.js';
import { matchCitation } from './citation-matcher.js';
import { BrowserPool } from '../browser/pool.js';
import { searchScholar, searchWeb, verifyDoi, verifyUrl } from '../browser/index.js';

const SEARCH_DEPTH_RESULTS: Record<string, number> = {
  quick: 3,
  standard: 5,
  thorough: 10,
};

export async function handleVerifyCitation(
  params: VerifyCitationParams,
): Promise<VerificationResult> {
  const { citation: citationText, searchDepth = 'standard' } = params;

  try {
    // Parse the raw citation string into a structured Citation
    const citation = parseCitation(citationText);
    const maxResults = SEARCH_DEPTH_RESULTS[searchDepth] ?? SEARCH_DEPTH_RESULTS.standard;
    const sources: SourceMatch[] = [];
    const errors: string[] = [];

    const pool = BrowserPool.getInstance();

    // --- Strategy 1: DOI lookup (most authoritative) ---
    if (citation.doi) {
      try {
        const doiResult = await verifyDoi(pool, citation.doi);
        if (doiResult) {
          const score = matchCitation(citation, searchHitFromSource(doiResult));
          sources.push({ ...doiResult, matchScore: score });
        }
      } catch (err) {
        errors.push(`DOI lookup failed: ${errorMessage(err)}`);
      }
    }

    // --- Strategy 2: URL lookup if present ---
    if (citation.url) {
      try {
        const urlResult = await verifyUrl(pool, citation.url);
        if (urlResult) {
          const score = matchCitation(citation, searchHitFromSource(urlResult));
          sources.push({ ...urlResult, matchScore: score });
        }
      } catch (err) {
        errors.push(`URL lookup failed: ${errorMessage(err)}`);
      }
    }

    // --- Strategy 3: Scholar search ---
    try {
      const scholarHits = await searchScholar(pool, buildSearchQuery(citation), maxResults);
      for (const hit of scholarHits) {
        const score = matchCitation(citation, hit);
        if (score >= 0.3) {
          sources.push(searchHitToSourceMatch(hit, score, 'scholar'));
        }
      }
    } catch (err) {
      errors.push(`Scholar search failed: ${errorMessage(err)}`);
    }

    // --- Strategy 4: Web search (only if not enough results) ---
    if (sources.length < maxResults) {
      try {
        const webHits = await searchWeb(pool, buildSearchQuery(citation), maxResults);
        for (const hit of webHits) {
          const score = matchCitation(citation, hit);
          if (score >= 0.3) {
            sources.push(searchHitToSourceMatch(hit, score, 'web'));
          }
        }
      } catch (err) {
        errors.push(`Web search failed: ${errorMessage(err)}`);
      }
    }

    // Deduplicate by URL
    const uniqueSources = dedupSources(sources);

    // Determine verification status and confidence
    const { status, confidence } = computeVerification(citation, uniqueSources);

    return {
      citation,
      status,
      confidence,
      sources: uniqueSources,
      errors,
    };
  } catch (err) {
    return {
      citation: parseCitation(citationText),
      status: 'error' as VerificationStatus,
      confidence: 0,
      sources: [],
      errors: [errorMessage(err)],
    };
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildSearchQuery(citation: Citation): string {
  const parts: string[] = [];
  if (citation.authors.length > 0) {
    parts.push(citation.authors[0]); // First author last name
  }
  if (citation.title) {
    parts.push(`"${citation.title}"`);
  }
  if (citation.year) {
    parts.push(citation.year);
  }
  if (citation.journal) {
    parts.push(citation.journal);
  }
  return parts.join(' ');
}

function searchHitToSourceMatch(
  hit: SearchHit,
  matchScore: number,
  sourceType: 'scholar' | 'web',
): SourceMatch {
  return {
    url: hit.url,
    title: hit.title,
    snippet: hit.snippet,
    matchScore,
    sourceType,
    metadata: {
      ...(hit.year ? { year: hit.year } : {}),
      ...(hit.venue ? { venue: hit.venue } : {}),
      ...(hit.citations !== null ? { citations: String(hit.citations) } : {}),
    },
  };
}

function searchHitFromSource(sm: SourceMatch): SearchHit {
  return {
    title: sm.title,
    url: sm.url,
    snippet: sm.snippet,
    authors: [],
    year: sm.metadata?.year ?? null,
    venue: sm.metadata?.venue ?? null,
    citations: sm.metadata?.citations ? parseInt(sm.metadata.citations, 10) : null,
  };
}

function dedupSources(sources: SourceMatch[]): SourceMatch[] {
  const seen = new Set<string>();
  return sources.filter((s) => {
    if (seen.has(s.url)) return false;
    seen.add(s.url);
    return true;
  });
}

function computeVerification(
  citation: Citation,
  sources: SourceMatch[],
): { status: VerificationStatus; confidence: number } {
  if (sources.length === 0) {
    return { status: 'not-found', confidence: 0 };
  }

  const bestScore = Math.max(...sources.map((s) => s.matchScore));
  const topMatches = sources.filter((s) => s.matchScore >= 0.7);

  // Check for contradictions: high-score sources with mismatched key details
  const contradicted = sources.some((s) => {
    if (s.matchScore < 0.4) return false;
    const hit: SearchHit = searchHitFromSource(s);
    const score = matchCitation(citation, hit);
    // If the overall score is low despite partial match, details may contradict
    return score < 0.3 && s.matchScore >= 0.4;
  });

  if (contradicted) {
    return { status: 'contradicted', confidence: bestScore * 0.3 };
  }

  if (bestScore >= 0.8 && topMatches.length >= 1) {
    return { status: 'verified', confidence: bestScore };
  }

  if (bestScore >= 0.5) {
    return { status: 'partially-verified', confidence: bestScore };
  }

  return { status: 'not-found', confidence: bestScore };
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}