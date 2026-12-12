"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBaseName = getBaseName;
exports.describeStep = describeStep;
exports.groupStepsForFeed = groupStepsForFeed;
function getBaseName(filePath) {
    if (!filePath)
        return '';
    const cleaned = filePath.replace(/[\\/]+$/, '');
    const parts = cleaned.split(/[/\\]/).filter(Boolean);
    return parts[parts.length - 1] || cleaned;
}
function oneLine(text, maxLen = 96) {
    if (!text)
        return '';
    const flat = text.replace(/\s+/g, ' ').trim();
    if (flat.length <= maxLen)
        return flat;
    return `${flat.slice(0, maxLen - 1).trimEnd()}…`;
}
function describeStep(step) {
    if (step.kind === 'user') {
        return {
            title: 'You asked',
            subtitle: oneLine(step.response || step.messages[0]?.content, 110)
        };
    }
    if (step.kind === 'edit') {
        const primary = step.fileChanges[0];
        const fileName = getBaseName(primary?.path) || 'a file';
        const added = primary?.linesAdded ?? 0;
        const removed = primary?.linesRemoved ?? 0;
        const hasDiffStats = added > 0 || removed > 0;
        return {
            title: `Edited ${fileName}`,
            subtitle: primary?.path && primary.path !== fileName ? primary.path : undefined,
            badge: hasDiffStats ? `+${added} / -${removed}` : undefined,
            badgeTone: 'neutral'
        };
    }
    if (step.kind === 'command') {
        const cmd = oneLine(step.command, 68) || 'command';
        const failed = step.exitCode !== undefined && step.exitCode !== 0;
        const passed = step.exitCode === 0;
        return {
            title: `Ran ${cmd}`,
            subtitle: failed ? oneLine(step.stderr, 90) : undefined,
            badge: failed ? `Failed (exit ${step.exitCode})` : passed ? 'Passed' : undefined,
            badgeTone: failed ? 'danger' : passed ? 'success' : 'neutral'
        };
    }
    if (step.kind === 'read') {
        const toolLower = step.toolName.toLowerCase();
        const target = step.readTarget || '';
        const isSearch = toolLower.includes('grep') || toolLower.includes('search') || toolLower.includes('find');
        const base = getBaseName(target);
        if (isSearch) {
            return {
                title: target ? `Searched "${oneLine(target, 54)}"` : 'Searched codebase',
                subtitle: undefined
            };
        }
        return {
            title: base ? `Read ${base}` : 'Read file',
            subtitle: target && target !== base ? target : undefined
        };
    }
    // thinking / response / other
    const hasResponse = Boolean(step.response && step.response.trim());
    const preview = oneLine(step.response || step.thought, 110);
    return {
        title: hasResponse ? 'Agent replied' : 'Agent thinking',
        subtitle: preview || undefined
    };
}
function groupStepsForFeed(steps) {
    const entries = [];
    let i = 0;
    while (i < steps.length) {
        const step = steps[i];
        if (step.kind === 'read' && step.flags.length === 0) {
            const batch = [step];
            let j = i + 1;
            while (j < steps.length && steps[j].kind === 'read' && steps[j].flags.length === 0) {
                batch.push(steps[j]);
                j++;
            }
            if (batch.length >= 2) {
                const files = Array.from(new Set(batch
                    .map((s) => getBaseName(s.readTarget) || s.toolName)
                    .filter(Boolean)));
                const label = files.length === 1
                    ? `Read ${files[0]} (${batch.length}×)`
                    : `Read ${batch.length} files`;
                entries.push({
                    type: 'read-group',
                    id: `rg-${batch[0].index}-${batch[batch.length - 1].index}`,
                    steps: batch,
                    label,
                    files
                });
                i = j;
                continue;
            }
        }
        entries.push({ type: 'step', id: `step-${step.index}`, step });
        i++;
    }
    return entries;
}
