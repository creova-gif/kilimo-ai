/**
 * Kilimo AI — canonical EUDR gap vocabulary.
 *
 * gap_reasons on public.eudr_lots is free-text; these codes are the
 * client-side contract for gaps the app itself can detect at intake.
 * Server-side audit pipelines may write additional reasons — the UI
 * renders unknown reasons verbatim rather than dropping them.
 */

export const EUDR_GAPS = {
  PLOT_POLYGON_INCOMPLETE:
    'Plot boundary polygon not captured — centroid only, TRACES-NT polygon pending field survey',
  MEMBER_CONSENT_PENDING:
    'Grower data-processing consent not recorded for EUDR traceability',
  CHILD_LABOR_UNVERIFIED:
    'Child-labor-free status not attested by cooperative compliance officer',
  DEFORESTATION_AUDIT_PENDING:
    'Deforestation assessment pending — submit satellite audit for admin review',
} as const;

export type EudrGapCode = keyof typeof EUDR_GAPS;

export function isKnownEudrGap(reason: string): reason is EudrGapCode {
  return reason in EUDR_GAPS;
}
