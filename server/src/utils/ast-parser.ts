/**
 * AST-based code structural comparison
 * Uses acorn to parse JavaScript/TypeScript and generate structural hashes
 */

import { parse as acornParse, Node } from 'acorn';
import crypto from 'crypto';

export interface ASTResult {
    hash: string;
    structureVector: string;
    nodeCount: number;
    depth: number;
}

/**
 * Parse source code and return structural hash (variable-name-agnostic)
 */
export function parseAndHash(sourceCode: string, lang = 'javascript'): ASTResult {
    try {
        const ast = acornParse(sourceCode, {
            ecmaVersion: 2022,
            sourceType: 'module',
            tolerant: true,
        } as Parameters<typeof acornParse>[1]);

        const normalized = normalizeAST(ast);
        const vector = astToVector(normalized);
        const hash = crypto.createHash('sha256').update(vector).digest('hex').slice(0, 16);

        return {
            hash,
            structureVector: vector,
            nodeCount: countNodes(ast),
            depth: measureDepth(ast),
        };
    } catch {
        // Fallback for non-parseable code: use simple token fingerprint
        const simplified = simplifyCode(sourceCode);
        const hash = crypto.createHash('sha256').update(simplified).digest('hex').slice(0, 16);
        return { hash, structureVector: simplified, nodeCount: 0, depth: 0 };
    }
}

/**
 * Compare two pieces of code, returns similarity 0-1
 */
export function compareCodeStructure(codeA: string, codeB: string): number {
    const astA = parseAndHash(codeA);
    const astB = parseAndHash(codeB);

    // Exact hash match
    if (astA.hash === astB.hash) return 1.0;

    // Vector-based similarity
    return jaccardSimilarity(
        new Set(astA.structureVector.split(',')),
        new Set(astB.structureVector.split(','))
    );
}

// ── Helpers ───────────────────────────────────────────────

interface SimpleNode {
    type: string;
    children: SimpleNode[];
}

function normalizeAST(node: Node): SimpleNode {
    const result: SimpleNode = {
        type: node.type,
        children: [],
    };

    for (const key of Object.keys(node)) {
        if (key === 'type' || key === 'start' || key === 'end' || key === 'loc') continue;
        const val = (node as unknown as Record<string, unknown>)[key];
        if (Array.isArray(val)) {
            for (const child of val) {
                if (child && typeof child === 'object' && 'type' in child) {
                    result.children.push(normalizeAST(child as Node));
                }
            }
        } else if (val && typeof val === 'object' && 'type' in (val as object)) {
            result.children.push(normalizeAST(val as Node));
        }
    }

    return result;
}

function astToVector(node: SimpleNode, depth = 0): string {
    const parts: string[] = [`${node.type}:${depth}`];
    for (const child of node.children) {
        parts.push(astToVector(child, depth + 1));
    }
    return parts.join(',');
}

function countNodes(node: Node): number {
    let count = 1;
    for (const key of Object.keys(node)) {
        const val = (node as unknown as Record<string, unknown>)[key];
        if (Array.isArray(val)) {
            count += val.filter(c => c && typeof c === 'object' && 'type' in c)
                .reduce((a, c) => a + countNodes(c as Node), 0);
        } else if (val && typeof val === 'object' && 'type' in (val as object)) {
            count += countNodes(val as Node);
        }
    }
    return count;
}

function measureDepth(node: Node, current = 0): number {
    let max = current;
    for (const key of Object.keys(node)) {
        const val = (node as unknown as Record<string, unknown>)[key];
        if (Array.isArray(val)) {
            for (const c of val) {
                if (c && typeof c === 'object' && 'type' in c) {
                    max = Math.max(max, measureDepth(c as Node, current + 1));
                }
            }
        } else if (val && typeof val === 'object' && 'type' in (val as object)) {
            max = Math.max(max, measureDepth(val as Node, current + 1));
        }
    }
    return max;
}

function simplifyCode(code: string): string {
    return code
        .replace(/\/\/[^\n]*/g, '')      // Remove single-line comments
        .replace(/\/\*[\s\S]*?\*\//g, '') // Remove block comments
        .replace(/["'`][^"'`]*["'`]/g, '"STR"') // Replace strings
        .replace(/\b\d+\.?\d*\b/g, 'NUM') // Replace numbers
        .replace(/\b[a-zA-Z_$][a-zA-Z_$0-9]*\b/g, 'ID') // Replace identifiers
        .replace(/\s+/g, ' ')
        .trim();
}

function jaccardSimilarity(setA: Set<string>, setB: Set<string>): number {
    const intersection = new Set([...setA].filter(x => setB.has(x)));
    const union = new Set([...setA, ...setB]);
    if (union.size === 0) return 0;
    return intersection.size / union.size;
}
