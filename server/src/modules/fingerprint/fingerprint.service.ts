/**
 * Authorship fingerprint computation
 * Extracts stylometric features from text/code submissions
 */

export interface Fingerprint {
    [key: string]: number;
    avg_sentence_length: number;
    avg_word_length: number;
    vocabulary_richness: number;
    function_word_ratio: number;
    punctuation_density: number;
    comment_density: number;
    nesting_depth_avg: number;
    avg_identifier_length: number;
}

const FUNCTION_WORDS = new Set([
    'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
    'should', 'may', 'might', 'shall', 'to', 'of', 'in', 'for', 'on',
    'with', 'at', 'by', 'from', 'that', 'this', 'it', 'i', 'we', 'you',
]);

export function computeFingerprint(text: string): Fingerprint {
    if (!text || text.trim().length === 0) return emptyFingerprint();

    const isCode = looksLikeCode(text);

    if (isCode) {
        return computeCodeFingerprint(text);
    } else {
        return computeTextFingerprint(text);
    }
}

function computeTextFingerprint(text: string): Fingerprint {
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
    const words = text.split(/\s+/).filter(w => w.length > 0);

    const avgSentenceLength = sentences.length > 0
        ? sentences.reduce((sum, s) => sum + s.split(/\s+/).length, 0) / sentences.length
        : 0;

    const avgWordLength = words.length > 0
        ? words.reduce((sum, w) => sum + w.replace(/[^a-zA-Z]/g, '').length, 0) / words.length
        : 0;

    const uniqueWords = new Set(words.map(w => w.toLowerCase().replace(/[^a-z]/g, '')));
    const vocabularyRichness = words.length > 0 ? uniqueWords.size / words.length : 0;

    const functionWordCount = words.filter(w => FUNCTION_WORDS.has(w.toLowerCase())).length;
    const functionWordRatio = words.length > 0 ? functionWordCount / words.length : 0;

    const punctCount = (text.match(/[.,;:!?]/g) || []).length;
    const punctuationDensity = words.length > 0 ? punctCount / words.length : 0;

    return {
        avg_sentence_length: avgSentenceLength,
        avg_word_length: avgWordLength,
        vocabulary_richness: vocabularyRichness,
        function_word_ratio: functionWordRatio,
        punctuation_density: punctuationDensity,
        comment_density: 0,
        nesting_depth_avg: 0,
        avg_identifier_length: 0,
    };
}

function computeCodeFingerprint(code: string): Fingerprint {
    const lines = code.split('\n');
    const commentLines = lines.filter(l => l.trim().startsWith('//') || l.trim().startsWith('#') || l.trim().startsWith('*'));
    const commentDensity = lines.length > 0 ? commentLines.length / lines.length : 0;

    // Measure nesting depth by counting indentation
    const indentLevels = lines.map(l => {
        const match = l.match(/^(\s+)/);
        return match ? Math.floor(match[1].length / 2) : 0;
    });
    const avgNesting = indentLevels.reduce((a, b) => a + b, 0) / Math.max(indentLevels.length, 1);

    // Extract identifiers (variable/function names)
    const identifiers: string[] = code.match(/\b[a-zA-Z_][a-zA-Z0-9_]{2,}\b/g) || [];
    const avgIdentifierLength = identifiers.length > 0
        ? identifiers.reduce((sum, id) => sum + id.length, 0) / identifiers.length
        : 0;

    return {
        avg_sentence_length: 0,
        avg_word_length: 0,
        vocabulary_richness: 0,
        function_word_ratio: 0,
        punctuation_density: 0,
        comment_density: commentDensity,
        nesting_depth_avg: avgNesting,
        avg_identifier_length: avgIdentifierLength,
    };
}

function looksLikeCode(text: string): boolean {
    const codeMarkers = ['{', '}', '=>', 'function ', 'const ', 'let ', 'var ', 'def ', 'class ', 'import ', 'return '];
    const markerCount = codeMarkers.filter(m => text.includes(m)).length;
    return markerCount >= 3;
}

function emptyFingerprint(): Fingerprint {
    return {
        avg_sentence_length: 0,
        avg_word_length: 0,
        vocabulary_richness: 0,
        function_word_ratio: 0,
        punctuation_density: 0,
        comment_density: 0,
        nesting_depth_avg: 0,
        avg_identifier_length: 0,
    };
}
