// STORY-114: correcting a value. Pure rules, the api and one store, shared by both apps.
export { REASON_CODES, REASON_COUNT_FROM, REASON_MAX, REASON_MIN, afterCorrection, checkCorrection, reasonIssue, reasonLength, reasonTextOf, correctedValue, sameResult, signChoices, splitSign, startFields, testOptions, withTest, wordForm } from './check.ts';
export type { Content, CorrectionBody, CorrectionCheck, CorrectionFields, CorrectionIssue, ReasonCode, ReasonIssue, TestOption, ValueSign } from './check.ts';
export { createCorrectionsApi } from './api.ts';
export type { CorrectionAnswer, CorrectionRead, CorrectionRequest, CorrectionsApi, CorrectionValue } from './api.ts';
export { contentOf, createCorrection } from './controller.ts';
export type { CorrectionDeps, CorrectionProblem, CorrectionState, CorrectionStep, CorrectionStore } from './controller.ts';
