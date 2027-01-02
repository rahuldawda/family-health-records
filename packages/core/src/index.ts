export * from './update.ts'; // STORY-089
export { keyboardOverlap, type KeyboardOverlapEvent } from './keyboard-overlap.ts'; // STORY-014
export { markerDictionary, getMarker, markerCodes } from './markers/index.ts';
export type { MarkerEntry, MarkerDictionary } from './markers/index.ts';
export { BACKGROUND_LOCK_MS, DOCTOR_IDLE_MS, createAppLock } from './app-lock.ts';
export type { AppLock, AppLockOptions, AppLockSnapshot } from './app-lock.ts';
export { decideLockToggle, decideLockToggleWithReason } from './lock-settings.ts';
export type { LockExplain, LockToggleInput, LockToggleResult } from './lock-settings.ts';
export { createSessionManager } from './session.ts';
export type { RefreshResult, Session, SessionManager, SessionManagerOptions, SessionState, SessionStore } from './session.ts';
export { signInWithGoogle } from './signin.ts';
export type { AuthPort, AuthResult, GooglePort, GoogleResult, SignInStatus } from './signin.ts';
export { createConsentFlow } from './consent-flow.ts';
export { createAgreeAgainCheck, agreeAgainDecision, parseConsentState, CONSENT_CHECK_TIMEOUT_MS, CONSENT_RECHECK_GAP_MS } from './agree-again.ts';
export type { AgreeAgain, AgreeAgainCheck, AgreeAgainResult, ConsentState, ConsentTextState } from './agree-again.ts';
export type { ConsentFlow, ConsentResult, ConsentStep, ConsentTextVersions } from './consent-flow.ts';
export { parseInviteLink, parsePastedInvite } from './invite-link.ts';
export { base64url, getGoogleIdToken, newNonce } from './google-nonce.ts';
export type { GoogleIdTokenOptions, NonceDeps, RandomBytes, Sha256Hex } from './google-nonce.ts';
export { createBackend } from './backend-api.ts';
export type { Backend, BackendOptions, ConsentRecord, PreviewResult } from './backend-api.ts';
export { CONSENT_VERSIONS } from './consent-versions.ts';
export { wrappableVersion } from './wrappable-version.ts';
export { createFamilyApi } from './family-api.ts';
export { noteUndone, noteWithdrawn, withdrawnAfterRead } from './withdrawn-known.ts';
export { limitRefresh } from './api-fetch.ts';
export { createPlace, type Place } from './still-here.ts';
export { CARD_FIELDS, clearEmergencyDrafts, emergencyDrafts, mergeCard, sameOnCard, whySaveStopped, type CardField, type EmergencyEditState, type SaveStop } from './emergency-drafts.ts';
export { saveAboutReadBack, saveCardReadBack, saveDraftCard, writeOutcome, type DraftSaveResult, type NewerCard, type WriteOutcome } from './write-outcome.ts';
export type { OfflineCardRow, AboutYou, AgreementMethod, NewProfile, CreatedInvite, FamilyApi, InviteRoleWord, OpenInviteRow, FamilyFailure, FamilyResult, SaveAboutYouResult } from './family-api.ts';
export { joinWithInvite } from './join-invite.ts';
export type { BackendResult, JoinPorts, JoinStatus } from './join-invite.ts';
export { clearInvite, heldInviteStep, inviteView, noInvite, openInvite, retryInvite, withPreview } from './invite-state.ts';
export type { HeldInvite, HeldInviteAt, HeldInviteStep, InviteState, InviteView, PreviewData, PreviewValue } from './invite-state.ts';
export { consentKindForNewProfile, eighteenthBirthday, isEighteenOrOver, todayInIndia } from './age.ts';
export { checkDateOfBirth, parseTypedDate } from './date-of-birth.ts';
export type { DateOfBirthInput, DateOfBirthResult } from './date-of-birth.ts';
export { ageInYears, buildActivity, buildFamily } from './family-view.ts';
export type { ActivityActorView, ActivityEntryView, ActivityRowRaw, FamilyView, FamilyPersonView, MembershipRow, ProfileRow, RoleMemberView, RoleWord } from './family-view.ts';
export { accountEmailFromToken, accountIdFromToken } from './account-id.ts';
export { darkRuns, qrMatrix } from './qr-matrix.ts';
export { checkEmail } from './email-check.ts';
export type { EmailProblem } from './email-check.ts';
export { approvalInitial, approvalReducer } from './approval-state.ts';
export type { ApprovalAction, ApprovalState } from './approval-state.ts';
export { personPage, isDenied, undoFailureReason } from './person-page.ts';
export type { PersonPage } from './person-page.ts';
export type { WithdrawalDates, WithdrawalPreview, WithdrawnProfile } from './family-api.ts';

export { createGroupGuard } from './group-guard.ts';
export type { GroupGuard, GroupGuardOptions, GroupSyncResult } from './group-guard.ts';
export { buildLeave, countLeave } from './leave-view.ts';
export type { DocumentLite, LeaveCounts, LeaveRequestRow, LeaveRequestView, LeaveStatus, LeaveView } from './leave-view.ts';
export { syncGroupMembership } from './group-sync.ts';
export type { GroupState, GroupSyncOutcome, GroupSyncPorts, KnownGroup } from './group-sync.ts';

export { chooseProvider, loadStorageConfig } from './storage-config.ts';
export type { StorageConfig, StorageLimits, StorageProvider } from './storage-config.ts';

export { createUiMode } from './ui-mode.ts';
export type { UiMode, UiModeController, UiModePort, UiModeState } from './ui-mode.ts';
export { canMoveToTrash, canRestore, daysLeftInTrash, trashAction, TRASH_DAYS } from './trash.ts';
export type { TrashAction, TrashRole } from './trash.ts';

export { ALLOWED_LOG_FIELDS, createLogger, formatLogLine, log, logRenderFailure } from './logger.ts';
export * from './extraction/index.ts';
export * from './insights/index.ts';
export { LAST_CHECK_HOLD_MS, afterKeep, afterSignIn, agreeAgain, keepDeletedAccount, pressAllowed, requestAccountDeletion } from './account-deletion.ts';
export type { DeleteChannel, DeletionPorts, DeletionStatus, RequestOutcome } from './account-deletion.ts';

export { createZipArchive, ExportError, ownerExportOffered, runExport, ZipError } from './export/index.ts';
export type { ArchiveWriter, ExportMe, ExportPorts, ExportResult, ExportScope } from './export/index.ts';
export { bodyChunks, createExportSource, createSignExport, SIGN_EXPORT_BATCH } from './export/sources.ts';
export type { SignLink } from './export/sources.ts';
export type { ExportView } from './export/view.ts';
export { exportIsDue, isSavedCopy, throttleProgress } from './export/view.ts';
export type { ExportErrorCode } from './export/index.ts';
export { exportLog } from './export/log.ts';
export { RENDER_ERROR, appErrorCode, renderErrorLog } from './error-code.ts';
export { applyPick, choosablePeople, createPersonChoice, everyonePeople, goneDismissMs, NO_CHOICE, personChoicePort, resolveChoice, showPersonButton } from './person-choice.ts';
export type { SaveResult, ChoicePerson, ChoiceTab, Pick, PersonChoiceController, PersonChoicePort, PersonChoiceState, ResolvedChoice, Stored } from './person-choice.ts';
export { offlineLog } from './offline-log.ts';

export { DISCLAIMER_QUEUE_KEY, agreedOnDate, createDisclaimerAck, flushQueued, needsDisclaimerStep, parseQueued, queueAck } from './disclaimer-ack.ts';
export type { AckRows, AckSendResult, DisclaimerAck, DisclaimerAckPorts, QueuedAck, StepCheck } from './disclaimer-ack.ts';
export * from './held-people.ts';
export * from './privacy-contact.ts';
export * from './review/index.ts';
// insights (the report screens, S5-B9) has other types with these two names: the plain names stay the review's (both `export *` would hide them).
export type { ReportRow, SignResult } from './review/index.ts';
export { CROP_MARGIN, boxFromStored, cropBox, cropView } from './extraction/crop.ts';
export { firstReadableStep, openingStep, padHighlight, pictureRoom, rowHidden, rowScrollLeft, ROW_MIN_PX } from './review/geometry.ts';
export type { CropView, PageSize } from './extraction/crop.ts';
export { APPEARANCE_KEY, DEFAULT_APPEARANCE, PALETTE_CHOICES, parseAppearance, resolveMode, storedAppearance } from './appearance.ts'; // STORY-102
export type { Appearance, ColourMode, PaletteChoice } from './appearance.ts';
export * from './corrections/index.ts';
