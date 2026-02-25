import { supabase } from '../lib/supabase';
import { computeFingerprint } from '../modules/fingerprint/fingerprint.service';
import { computeSemanticSimilarity, computeStructuralSimilarity } from '../modules/similarity/similarity.service';

export interface RiskInput {
    content: string;
    behavior_data: {
        avgTypingSpeed?: number;
        copyPasteEvents?: number;
        focusLostCount?: number;
        burstTypingIntervals?: number;
    };
    time_spent_seconds: number;
    paste_count: number;
    tab_switch_count: number;
    edit_count: number;
    risk_threshold: number;
}

/**
 * Master risk score calculator
 * risk_score = (behavior * 0.3) + (fingerprint_dev * 0.3) + (pattern_similarity * 0.3) + (rapid_flag * 0.1)
 */
export async function calculateRiskScore(
    studentId: string,
    assignmentId: string,
    data: Record<string, unknown>
): Promise<number> {
    const content = data.content as string || '';
    const behaviorData = (data.behavior_data || {}) as Record<string, number>;
    const timeSpent = data.time_spent_seconds as number || 0;
    const pasteCount = data.paste_count as number || 0;

    // 1. Behavior Score (0-1, higher = more suspicious)
    const behaviorScore = normalizeBehaviorScore({
        avgTypingSpeed: behaviorData.avgTypingSpeed || 0,
        copyPasteEvents: behaviorData.copyPasteEvents || 0,
        focusLostCount: behaviorData.focusLostCount || 0,
        burstTypingIntervals: behaviorData.burstTypingIntervals || 0,
        pasteCount,
    });

    // 2. Fingerprint Deviation (0-1)
    let fingerprintDeviation = 0;
    try {
        const existingFingerprint = await getStudentFingerprint(studentId);
        if (existingFingerprint) {
            const currentFingerprint = computeFingerprint(content);
            fingerprintDeviation = computeFingerprintDeviation(existingFingerprint, currentFingerprint);
        }
    } catch (e) {
        console.error('[RISK] Fingerprint deviation error', e);
    }

    // 3. Pattern Similarity vs classmates (0-1)
    let patternSimilarity = 0;
    try {
        patternSimilarity = await computeClassSimilarity(assignmentId, studentId, content);
    } catch (e) {
        console.error('[RISK] Pattern similarity error', e);
    }

    // 4. Rapid completion flag (0 or 1)
    const rapidFlag = detectRapidCompletion(content, timeSpent) ? 1 : 0;

    // ─── Weighted sum ──────────────────────────────────────────
    const riskScore =
        behaviorScore * 0.3 +
        fingerprintDeviation * 0.3 +
        patternSimilarity * 0.3 +
        rapidFlag * 0.1;

    const clamped = Math.min(1, Math.max(0, riskScore));

    // Save similarity report
    await supabase.from('similarity_reports').upsert({
        submission_id: await getLatestSubmissionId(studentId, assignmentId),
        structural_similarity_max: patternSimilarity,
        semantic_similarity_max: patternSimilarity,
        fingerprint_deviation: fingerprintDeviation,
    });

    return clamped;
}

function normalizeBehaviorScore(metrics: {
    avgTypingSpeed: number;
    copyPasteEvents: number;
    focusLostCount: number;
    burstTypingIntervals: number;
    pasteCount: number;
}): number {
    let score = 0;

    // High paste count is very suspicious
    if (metrics.pasteCount > 5) score += 0.35;
    else if (metrics.pasteCount > 2) score += 0.15;

    // Extreme typing speed (>400 WPM equivalent) suggests pasting not captured
    if (metrics.avgTypingSpeed > 600) score += 0.25;

    // Tab switches
    if (metrics.focusLostCount > 10) score += 0.2;
    else if (metrics.focusLostCount > 5) score += 0.1;

    // Burst intervals
    if (metrics.burstTypingIntervals > 3) score += 0.2;

    return Math.min(1, score);
}

function computeFingerprintDeviation(
    historical: Record<string, number>,
    current: Record<string, number>
): number {
    const keys = Object.keys(historical).filter(k => typeof historical[k] === 'number' && typeof current[k] === 'number');
    if (keys.length === 0) return 0;

    const deviations = keys.map(k => {
        const base = historical[k] || 0.001;
        const diff = Math.abs((current[k] || 0) - base) / base;
        return Math.min(1, diff);
    });

    return deviations.reduce((a, b) => a + b, 0) / deviations.length;
}

async function computeClassSimilarity(
    assignmentId: string,
    studentId: string,
    content: string
): Promise<number> {
    const { data: otherSubs } = await supabase
        .from('submissions')
        .select('content, student_id')
        .eq('assignment_id', assignmentId)
        .neq('student_id', studentId)
        .limit(30);

    if (!otherSubs || otherSubs.length === 0) return 0;

    const similarities = await Promise.all(
        otherSubs.map(async (sub) => {
            try {
                return await computeSemanticSimilarity(content, sub.content || '');
            } catch {
                return 0;
            }
        })
    );

    return Math.max(...similarities, 0);
}

function detectRapidCompletion(content: string, timeSpentSeconds: number): boolean {
    if (!content || timeSpentSeconds === 0) return false;
    const wordCount = content.split(/\s+/).length;
    const minutesTaken = timeSpentSeconds / 60;
    // More than 200 words/minute is suspicious
    const wordsPerMinute = wordCount / minutesTaken;
    return wordsPerMinute > 200 && wordCount > 50;
}

async function getLatestSubmissionId(studentId: string, assignmentId: string): Promise<string> {
    const { data } = await supabase
        .from('submissions')
        .select('id')
        .eq('student_id', studentId)
        .eq('assignment_id', assignmentId)
        .order('submission_time', { ascending: false })
        .limit(1)
        .single();

    return data?.id || '';
}

async function getStudentFingerprint(studentId: string): Promise<Record<string, number> | null> {
    const { data } = await supabase
        .from('writing_fingerprints')
        .select('avg_sentence_length, avg_word_length, vocabulary_richness, comment_density, nesting_depth_avg')
        .eq('student_id', studentId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

    if (!data) return null;
    return data as Record<string, number>;
}
