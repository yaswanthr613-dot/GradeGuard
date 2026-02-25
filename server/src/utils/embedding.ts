import { openrouter } from '../lib/openrouter';

/**
 * Generate text embedding using OpenRouter (OpenAI-compatible endpoint).
 * Falls back to empty array if not available so the server doesn't crash.
 */
export async function embed(text: string): Promise<number[]> {
    try {
        const response = await openrouter.embeddings.create({
            model: 'text-embedding-3-small',
            input: text.slice(0, 8000),
        });
        return response.data[0].embedding;
    } catch {
        return []; // Graceful fallback — similarity checks will be skipped
    }
}

/**
 * Cosine similarity between two embedding vectors
 */
export function cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;

    const dot = a.reduce((sum, val, i) => sum + val * b[i], 0);
    const magA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0));
    const magB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0));

    if (magA === 0 || magB === 0) return 0;
    return dot / (magA * magB);
}
