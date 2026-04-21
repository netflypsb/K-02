import type { BatchVerifyParams, VerificationResult } from '../types/index.js';
import { handleVerifyCitation } from './verify-citation.js';

/**
 * Process multiple citations with configurable concurrency.
 */
export async function handleBatchVerify(
  params: BatchVerifyParams,
): Promise<VerificationResult[]> {
  const { citations, searchDepth = 'standard', concurrency = 3 } = params;

  const results: VerificationResult[] = [];

  // Process in batches limited by concurrency
  for (let i = 0; i < citations.length; i += concurrency) {
    const batch = citations.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map((citation) =>
        handleVerifyCitation({ citation, searchDepth }),
      ),
    );
    results.push(...batchResults);
  }

  return results;
}