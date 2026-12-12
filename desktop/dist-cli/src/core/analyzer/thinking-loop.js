"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.thinkingLoopDetector = void 0;
const scrubber_1 = require("../privacy/scrubber");
const STOP_WORDS = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'to', 'of', 'in', 'on', 'for', 'with',
    'is', 'it', 'be', 'as', 'at', 'by', 'this', 'that', 'from', 'are', 'was',
    'were', 'will', 'can', 'if', 'so', 'we', 'i', 'my', 'me', 'let', 'lets',
    'need', 'should', 'could', 'would', 'maybe', 'just', 'now', 'also', 'then',
    'have', 'has', 'had', 'do', 'does', 'did', 'not', 'no', 'yes', 'ok', 'okay',
    'wait', 'actually', 'hold', 'hmm', 'alright', 'check', 'see', 'look'
]);
const CHECKLIST_LINE_RE = /^\s*(?:[-*•]|\d+[.)])\s+/;
const LEAD_PIVOT_RE = /^(?:wait|actually|hold on|hmm+|no|ok|okay|so|let'?s see|let me|alright|on second thought|maybe)[\s,:-]+/i;
function tokenize(text) {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9_./\s-]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2);
}
function meaningfulTokenSet(text) {
    const words = tokenize(text).filter((w) => !STOP_WORDS.has(w) && w.length >= 3);
    return new Set(words);
}
function jaccardSimilarity(a, b) {
    if (a.size === 0 || b.size === 0)
        return 0;
    let intersection = 0;
    for (const w of a) {
        if (b.has(w))
            intersection += 1;
    }
    const union = a.size + b.size - intersection;
    return union === 0 ? 0 : intersection / union;
}
/**
 * Detects repetition inside a single thinking block:
 *  1. Same normalized sentence/clause repeated `threshold`+ times,
 *  2. Paraphrased clauses with high semantic token overlap repeated `threshold`+ times, OR
 *  3. Same substantive 6-word n-gram repeated `threshold`+ times (skipping checklists & filler).
 */
function findIntraThoughtLoop(thought, threshold) {
    const cleaned = thought.trim();
    if (cleaned.length < 60)
        return null;
    // Exclude bulleted/numbered checklist lines so structured plans don't cry wolf
    const proseLines = cleaned
        .split(/\r?\n/)
        .filter((line) => !CHECKLIST_LINE_RE.test(line))
        .join('\n')
        .trim();
    if (proseLines.length < 60)
        return null;
    const clauses = proseLines
        .split(/[\n.!?;]+/)
        .map((c) => c.trim())
        .filter((c) => c.length >= 20);
    // 1. Exact repeated clauses + 2. Paraphrased clause clusters
    const clauseCounts = new Map();
    const clusters = [];
    for (const rawClause of clauses) {
        const strippedLead = rawClause.replace(LEAD_PIVOT_RE, '');
        const words = tokenize(strippedLead);
        if (words.length < 5)
            continue;
        // Exact normalized match
        const norm = words.join(' ');
        const prev = clauseCounts.get(norm);
        const nextCount = (prev?.count ?? 0) + 1;
        clauseCounts.set(norm, { count: nextCount, sample: prev?.sample ?? rawClause });
        if (nextCount >= threshold) {
            return { count: nextCount, phrase: (prev?.sample ?? rawClause).slice(0, 180) };
        }
        // Paraphrased match using meaningful-token Jaccard similarity
        const meaningful = meaningfulTokenSet(strippedLead);
        if (meaningful.size >= 4) {
            let matched = false;
            for (const cluster of clusters) {
                if (jaccardSimilarity(cluster.anchor, meaningful) >= 0.58) {
                    cluster.count += 1;
                    matched = true;
                    if (cluster.count >= threshold) {
                        return { count: cluster.count, phrase: cluster.sample.slice(0, 180) };
                    }
                    break;
                }
            }
            if (!matched) {
                clusters.push({ anchor: meaningful, count: 1, sample: rawClause });
            }
        }
    }
    // 3. Repeated substantive 6-word sliding n-grams (catches run-on thinking without punctuation)
    const allWords = tokenize(proseLines);
    if (allWords.length >= 18) {
        const ngramCounts = new Map();
        const N = 6;
        for (let i = 0; i <= allWords.length - N; i++) {
            const slice = allWords.slice(i, i + N);
            const substantiveCount = slice.filter((w) => !STOP_WORDS.has(w) && w.length >= 3).length;
            if (substantiveCount < 3)
                continue;
            const gram = slice.join(' ');
            const nextCount = (ngramCounts.get(gram) ?? 0) + 1;
            ngramCounts.set(gram, nextCount);
            if (nextCount >= threshold) {
                return { count: nextCount, phrase: gram.slice(0, 180) };
            }
        }
    }
    return null;
}
exports.thinkingLoopDetector = {
    id: 'thinking-loop',
    name: 'Thinking Loops',
    configurable: true,
    analyze: (session, settings) => {
        const threshold = Math.max(2, settings.retryLoopCount || 3);
        const flags = [];
        let streakAnchorTokens = null;
        let streakSteps = [];
        let streakCost = 0;
        let streakSample = '';
        let streakFlaggedRed = false;
        // Rolling window for cross-turn ping-pong thinking (A -> B -> A -> B)
        const recentThoughts = [];
        let pingPongFlagged = false;
        const resetThinkingState = () => {
            streakAnchorTokens = null;
            streakSteps = [];
            streakCost = 0;
            streakSample = '';
            streakFlaggedRed = false;
            recentThoughts.length = 0;
            pingPongFlagged = false;
        };
        for (const step of session.steps) {
            // A passing command or fresh user prompt breaks a cross-step thinking streak
            if (step.kind === 'user' || (step.kind === 'command' && step.exitCode === 0)) {
                resetThinkingState();
            }
            const rawThought = step.thought?.trim();
            if (!rawThought)
                continue;
            // 1. Intra-step thinking-box spiral (looping inside a single thinking block)
            const intra = findIntraThoughtLoop(rawThought, threshold);
            if (intra) {
                flags.push({
                    id: `thinking-intra-${step.index}`,
                    detectorId: 'thinking-loop',
                    title: 'THINKING LOOP',
                    severity: 'red',
                    stepIndex: step.index,
                    detail: `Looped ${intra.count} times inside its thinking box repeating the same reasoning`,
                    wastedUsd: Number((step.costUsd || 0).toFixed(4)),
                    evidenceSteps: [step.index],
                    proofSnippet: (0, scrubber_1.scrubSecrets)(`"${intra.phrase}"`)
                });
                continue;
            }
            // 2. Cross-step thinking-box loop (repeating the same thought across turns)
            const tokens = meaningfulTokenSet(rawThought);
            if (tokens.size < 5)
                continue;
            const sampleLine = rawThought.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() || rawThought;
            if (streakAnchorTokens && jaccardSimilarity(streakAnchorTokens, tokens) >= 0.6) {
                streakSteps.push(step.index);
                streakCost += step.costUsd || 0;
                if (streakSteps.length === threshold && !streakFlaggedRed) {
                    streakFlaggedRed = true;
                    flags.push({
                        id: `thinking-cross-${step.index}`,
                        detectorId: 'thinking-loop',
                        title: 'THINKING LOOP',
                        severity: 'red',
                        stepIndex: step.index,
                        detail: `Repeated the same thinking pattern ${streakSteps.length} turns in a row without making progress`,
                        wastedUsd: Number(streakCost.toFixed(4)),
                        evidenceSteps: [...streakSteps],
                        proofSnippet: (0, scrubber_1.scrubSecrets)(streakSample.slice(0, 200))
                    });
                }
                else if (streakSteps.length === threshold - 1 && threshold >= 3) {
                    flags.push({
                        id: `thinking-warn-${step.index}`,
                        detectorId: 'thinking-loop',
                        title: 'REPEAT THINKING',
                        severity: 'yellow',
                        stepIndex: step.index,
                        detail: `Thinking box repeated similar reasoning ${streakSteps.length} times in a row`,
                        evidenceSteps: [...streakSteps],
                        proofSnippet: (0, scrubber_1.scrubSecrets)(streakSample.slice(0, 200))
                    });
                }
            }
            else {
                streakAnchorTokens = tokens;
                streakSteps = [step.index];
                streakCost = step.costUsd || 0;
                streakSample = sampleLine;
                streakFlaggedRed = false;
            }
            // 3. Cross-step ping-pong thinking (e.g. circling between two hypotheses A -> B -> A -> B)
            const windowMax = Math.max(8, threshold * 3);
            recentThoughts.push({
                stepIndex: step.index,
                tokens,
                cost: step.costUsd || 0,
                sample: sampleLine
            });
            if (recentThoughts.length > windowMax) {
                recentThoughts.shift();
            }
            if (!streakFlaggedRed && !pingPongFlagged && streakSteps.length < threshold) {
                const similar = recentThoughts.filter((t) => jaccardSimilarity(t.tokens, tokens) >= 0.6);
                const hasDifferentBetween = similar.length >= threshold &&
                    recentThoughts.some((t) => t.stepIndex > similar[0].stepIndex &&
                        t.stepIndex < step.index &&
                        jaccardSimilarity(t.tokens, tokens) < 0.4);
                if (hasDifferentBetween) {
                    pingPongFlagged = true;
                    const totalCost = similar.reduce((sum, t) => sum + t.cost, 0);
                    flags.push({
                        id: `thinking-pingpong-${step.index}`,
                        detectorId: 'thinking-loop',
                        title: 'THINKING LOOP',
                        severity: 'red',
                        stepIndex: step.index,
                        detail: `Kept circling back to the same reasoning ${similar.length} times across recent turns`,
                        wastedUsd: Number(totalCost.toFixed(4)),
                        evidenceSteps: similar.map((t) => t.stepIndex),
                        proofSnippet: (0, scrubber_1.scrubSecrets)(similar[0].sample.slice(0, 200))
                    });
                }
            }
        }
        return flags;
    }
};
