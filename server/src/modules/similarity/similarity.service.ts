import { embed, cosineSimilarity } from '../../utils/embedding';
import { compareCodeStructure } from '../../utils/ast-parser';

/**
 * Semantic similarity using OpenAI embeddings (for essays)
 */
export async function computeSemanticSimilarity(textA: string, textB: string): Promise<number> {
    if (!textA || !textB) return 0;

    const [embA, embB] = await Promise.all([embed(textA), embed(textB)]);
    return cosineSimilarity(embA, embB);
}

/**
 * Structural similarity (for code)
 */
export function computeStructuralSimilarity(codeA: string, codeB: string): number {
    return compareCodeStructure(codeA, codeB);
}
