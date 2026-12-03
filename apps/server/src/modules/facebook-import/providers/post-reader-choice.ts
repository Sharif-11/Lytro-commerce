import type { CircuitBreaker } from '../../../common/circuit-breaker';
import type { Env } from '../../../config/env';
import { aiModeOf } from '../../address-reads/providers/address-reader-choice';
import type { AiFetch } from '../../address-reads/providers/gemini-address-reader';
import type { PostReader } from '../ports/facebook-import-ports';
import { GeminiPostReader, StandInPostReader } from './gemini-post-reader';

/**
 * D7-22, FC-50: the AI that reads posts follows the server's mode, as address reading does -- the stand-in in tests and
 * development unless forced, Gemini in production (whose settings refuse to start without its key).
 */
export function postReaderFor(
  env: Pick<Env, 'NODE_ENV' | 'AI_FORCE_REAL' | 'GEMINI_BASE_URL' | 'GEMINI_API_KEY'>,
  fetchAi: AiFetch,
  breaker?: CircuitBreaker,
): PostReader {
  if (aiModeOf(env) === 'stand-in') return new StandInPostReader();
  if (!env.GEMINI_API_KEY) throw new Error('Gemini key missing: set GEMINI_API_KEY');
  return new GeminiPostReader(
    { baseUrl: env.GEMINI_BASE_URL, apiKey: env.GEMINI_API_KEY },
    fetchAi,
    breaker,
  );
}
