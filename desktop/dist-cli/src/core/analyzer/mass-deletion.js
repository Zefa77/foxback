"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.massDeletionDetector = void 0;
const scrubber_1 = require("../privacy/scrubber");
const IGNORED_PATH_PATTERNS = [
    /(?:^|\/)package-lock\.json$/i,
    /(?:^|\/)yarn\.lock$/i,
    /(?:^|\/)pnpm-lock\.yaml$/i,
    /(?:^|\/)bun\.lockb?$/i,
    /(?:^|\/)cargo\.lock$/i,
    /(?:^|\/)poetry\.lock$/i,
    /(?:^|\/)(?:dist|build|\.next|out|coverage)\//i
];
function isIgnoredFile(filePath) {
    const norm = filePath.replace(/\\/g, '/');
    return IGNORED_PATH_PATTERNS.some((re) => re.test(norm));
}
exports.massDeletionDetector = {
    id: 'mass-deletion',
    name: 'Mass Deletion / Big Blast Radius',
    configurable: true,
    analyze: (session, settings) => {
        const lineLimit = settings.massDeletionLines > 0 ? settings.massDeletionLines : 100;
        const flags = [];
        for (const step of session.steps) {
            if (step.fileChanges.length === 0)
                continue;
            const meaningful = step.fileChanges.filter((fc) => !isIgnoredFile(fc.path));
            if (meaningful.length === 0)
                continue;
            const netDeleted = meaningful.reduce((acc, fc) => acc + Math.max(0, (fc.linesRemoved || 0) - (fc.linesAdded || 0)), 0);
            const uniqueFiles = new Set(meaningful.map((fc) => fc.path));
            if (netDeleted >= lineLimit) {
                const topFile = meaningful
                    .slice()
                    .sort((a, b) => (b.linesRemoved - b.linesAdded) - (a.linesRemoved - a.linesAdded))[0];
                flags.push({
                    id: `mass-del-${step.index}`,
                    detectorId: 'mass-deletion',
                    title: 'MASS DELETION',
                    severity: 'red',
                    stepIndex: step.index,
                    detail: `Net deleted ${netDeleted} lines in a single step (limit ${lineLimit})`,
                    wastedUsd: step.costUsd,
                    evidenceSteps: [step.index],
                    proofSnippet: (0, scrubber_1.scrubSecrets)(`${topFile.path}: -${topFile.linesRemoved} / +${topFile.linesAdded} lines`)
                });
            }
            else if (uniqueFiles.size >= 6) {
                flags.push({
                    id: `blast-radius-${step.index}`,
                    detectorId: 'mass-deletion',
                    title: 'BIG BLAST RADIUS',
                    severity: 'yellow',
                    stepIndex: step.index,
                    detail: `Modified ${uniqueFiles.size} files in a single turn`,
                    evidenceSteps: [step.index],
                    proofSnippet: (0, scrubber_1.scrubSecrets)(Array.from(uniqueFiles).slice(0, 4).join(', '))
                });
            }
        }
        return flags;
    }
};
