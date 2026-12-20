import { m } from '#/paraglide/messages'

/** Codes d'erreur levés par les server functions (le message de l'`Error` est le code). */
export const AppError = {
  unauthenticated: 'UNAUTHENTICATED',
  noHousehold: 'NO_HOUSEHOLD',
  alreadyInHousehold: 'ALREADY_IN_HOUSEHOLD',
  notFound: 'NOT_FOUND',
  inviteSelf: 'INVITE_SELF',
  inviteAlreadyMember: 'INVITE_ALREADY_MEMBER',
  inviteExpired: 'INVITE_EXPIRED',
  inviteAccepted: 'INVITE_ACCEPTED',
  inviteEmailMismatch: 'INVITE_EMAIL_MISMATCH',
  pairCodeInvalid: 'PAIR_CODE_INVALID',
  pairCodeExpired: 'PAIR_CODE_EXPIRED',
  pairCodeUsed: 'PAIR_CODE_USED',
  deviceRequired: 'DEVICE_REQUIRED',
  challengeHasHistory: 'CHALLENGE_HAS_HISTORY',
  challengeDatePast: 'CHALLENGE_DATE_PAST',
  completionAlreadyHandled: 'COMPLETION_ALREADY_HANDLED',
  validationDifficultyRequired: 'VALIDATION_DIFFICULTY_REQUIRED',
  pushNotConfigured: 'PUSH_NOT_CONFIGURED',
  declareDayClosed: 'DECLARE_DAY_CLOSED',
  declareAlready: 'DECLARE_ALREADY',
  declareNotDue: 'DECLARE_NOT_DUE',
  declareUnavailable: 'DECLARE_UNAVAILABLE',
  screenNotEnough: 'SCREEN_NOT_ENOUGH',
  screenAlreadyRunning: 'SCREEN_ALREADY_RUNNING',
  flashTaken: 'FLASH_TAKEN',
  flashExpired: 'FLASH_EXPIRED',
  boostOtherActive: 'BOOST_OTHER_ACTIVE',
} as const

export type AppErrorCode = (typeof AppError)[keyof typeof AppError]

/** Message lisible pour une erreur renvoyée par une server function. */
export function errorMessage(error: unknown): string {
  const code = error instanceof Error ? error.message : ''
  switch (code) {
    case AppError.unauthenticated:
      return m.auth_error_session()
    case AppError.noHousehold:
      return m.household_error_missing()
    case AppError.alreadyInHousehold:
      return m.household_error_already()
    case AppError.notFound:
      return m.parent_error_not_found()
    case AppError.inviteSelf:
      return m.invite_error_self()
    case AppError.inviteAlreadyMember:
      return m.invite_error_already_member()
    case AppError.inviteExpired:
      return m.invite_error_expired()
    case AppError.inviteAccepted:
      return m.invite_error_accepted()
    case AppError.inviteEmailMismatch:
      return m.invite_error_email_mismatch()
    case AppError.pairCodeInvalid:
      return m.pair_error_code_invalid()
    case AppError.pairCodeExpired:
      return m.pair_error_code_expired()
    case AppError.pairCodeUsed:
      return m.pair_error_code_used()
    case AppError.deviceRequired:
      return m.device_error_required()

    case AppError.challengeHasHistory:
      return m.challenge_error_has_history()
    case AppError.challengeDatePast:
      return m.challenge_error_date_past()
    case AppError.completionAlreadyHandled:
      return m.validation_error_already_handled()
    case AppError.validationDifficultyRequired:
      return m.validation_error_difficulty_required()
    case AppError.pushNotConfigured:
      return m.push_unconfigured()

    // Espace enfant : messages écrits pour l'enfant.
    case AppError.declareDayClosed:
      return m.declare_error_day_closed()
    case AppError.declareAlready:
      return m.declare_error_already()
    case AppError.declareNotDue:
      return m.declare_error_not_due()
    case AppError.declareUnavailable:
      return m.declare_error_unavailable()
    case AppError.screenNotEnough:
      return m.screen_error_not_enough()
    case AppError.screenAlreadyRunning:
      return m.screen_error_running()
    case AppError.flashTaken:
      return m.flash_error_taken()
    case AppError.flashExpired:
      return m.flash_error_expired()
    case AppError.boostOtherActive:
      return m.boost_error_other_active()
    default:
      return m.parent_error_generic()
  }
}
