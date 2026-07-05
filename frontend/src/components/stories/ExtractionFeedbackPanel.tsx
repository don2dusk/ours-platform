import { CheckCircle, XCircle, AlertCircle, Loader2 } from 'lucide-react'
import type { StoryExtraction, AgentSession, ExtractionGateReasoning } from '../../types'
import styles from './ExtractionFeedbackPanel.module.css'

interface Props {
  extraction?: StoryExtraction | null
  session?: AgentSession | null
  isPolling?: boolean
}

const GATE_LABELS = {
  namedPrinciple: 'Named Principle',
  replicableProblem: 'Replicable Problem',
  demonstrableOutcome: 'Demonstrable Outcome',
} as const

type GateKey = keyof typeof GATE_LABELS

function VerdictIcon({ verdict }: { verdict: string }) {
  if (verdict === 'pass') return <CheckCircle size={14} className={styles.pass} />
  if (verdict === 'fail') return <XCircle size={14} className={styles.fail} />
  return <AlertCircle size={14} className={styles.partial} />
}

function GateRow({ label, gate, reasoning }: {
  label: string
  gate: string | null | undefined
  reasoning?: { verdict: string; reasoning: string; confidence: number }
}) {
  if (!gate) return null
  return (
    <div className={styles.gateRow}>
      <div className={styles.gateHeader}>
        <VerdictIcon verdict={gate} />
        <span className={styles.gateLabel}>{label}</span>
        <span className={`${styles.gateBadge} ${styles[`verdict_${gate}`]}`}>{gate}</span>
        {reasoning && (
          <span className={styles.confidence}>{Math.round(reasoning.confidence * 100)}%</span>
        )}
      </div>
      {reasoning?.reasoning && (
        <p className={styles.gateReasoning}>{reasoning.reasoning}</p>
      )}
    </div>
  )
}

function ExtractionField({ label, value }: { label: string; value: string | number | boolean | null | undefined }) {
  if (value == null || value === '') return null
  const display = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value)
  return (
    <div className={styles.field}>
      <span className={styles.fieldKey}>{label}</span>
      <span className={styles.fieldVal}>{display}</span>
    </div>
  )
}

export function ExtractionFeedbackPanel({ extraction, session, isPolling }: Props) {
  // Running / pending state
  if (isPolling || (session && !['completed', 'failed'].includes(session.status))) {
    return (
      <div className={styles.panel}>
        <div className={styles.panelHeader}>
          <Loader2 size={14} className={styles.spinner} />
          <h3 className={styles.panelTitle}>Extracting…</h3>
        </div>
        <p className={styles.hint}>
          The AI agent is analysing this story. This usually takes under a minute.
        </p>
        {session?.status && (
          <div className={styles.sessionStatus}>Status: <strong>{session.status}</strong></div>
        )}
      </div>
    )
  }

  // Failed state
  if (session?.status === 'failed') {
    return (
      <div className={styles.panel}>
        <div className={styles.panelHeader}>
          <XCircle size={14} className={styles.fail} />
          <h3 className={styles.panelTitle}>Extraction Failed</h3>
        </div>
        {session.errorMessage && <p className={styles.hint}>{session.errorMessage}</p>}
      </div>
    )
  }

  if (!extraction) return null

  const gateReasoning = extraction.gateReasoning as ExtractionGateReasoning | null | undefined
  const allPassed = extraction.gatesAllPassed

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        {allPassed
          ? <CheckCircle size={14} className={styles.pass} />
          : <AlertCircle size={14} className={styles.partial} />}
        <h3 className={styles.panelTitle}>Extraction Feedback</h3>
        {allPassed != null && (
          <span className={`${styles.overallBadge} ${allPassed ? styles.overallPass : styles.overallFail}`}>
            {allPassed ? 'All gates passed' : 'Review needed'}
          </span>
        )}
      </div>

      {gateReasoning?.overallConfidence != null && (
        <div className={styles.confidence}>
          Overall confidence: <strong>{Math.round(gateReasoning.overallConfidence * 100)}%</strong>
        </div>
      )}

      {/* Gate verdicts */}
      <div className={styles.gates}>
        {(Object.entries(GATE_LABELS) as [GateKey, string][]).map(([key, label]) => {
          const verdictKey = `gate${key.charAt(0).toUpperCase() + key.slice(1)}` as keyof StoryExtraction
          return (
            <GateRow
              key={key}
              label={label}
              gate={extraction[verdictKey] as string | null}
              reasoning={gateReasoning?.[key]}
            />
          )
        })}
      </div>

      {/* Extracted fields */}
      <div className={styles.fieldsSection}>
        <h4 className={styles.fieldsSectionTitle}>Extracted Information</h4>

        <div className={styles.fieldGroup}>
          <div className={styles.fieldGroupTitle}>Context</div>
          <ExtractionField label="Name" value={extraction.m1Name} />
          <ExtractionField label="Discipline" value={extraction.m1Discipline} />
          <ExtractionField label="Years of practice" value={extraction.m1Years} />
          <ExtractionField label="Location" value={extraction.m2Location} />
          <ExtractionField label="Sector" value={extraction.m3Sector} />
        </div>

        <div className={styles.fieldGroup}>
          <div className={styles.fieldGroupTitle}>Problem Space</div>
          <ExtractionField label="Space" value={extraction.s1SpaceDescription} />
          <ExtractionField label="Problem" value={extraction.s2ProblemStatement} />
          <ExtractionField label="Acutely felt by" value={extraction.s2AcutelyFeltBy} />
        </div>

        <div className={styles.fieldGroup}>
          <div className={styles.fieldGroupTitle}>Story</div>
          <ExtractionField label="Cultural principle" value={extraction.st1CulturalPrinciple} />
          <ExtractionField label="Provenance" value={extraction.st2Provenance} />
        </div>

        <div className={styles.fieldGroup}>
          <div className={styles.fieldGroupTitle}>Solution</div>
          <ExtractionField label="What was built" value={extraction.sol1WhatWasBuilt} />
          <ExtractionField label="Outcome" value={extraction.sol2Outcome} />
        </div>

        <div className={styles.fieldGroup}>
          <div className={styles.fieldGroupTitle}>Replicability</div>
          <ExtractionField label="Replicable" value={extraction.sy1Replicable} />
          <ExtractionField label="Conditions" value={extraction.sy1ReplicationConditions} />
          <ExtractionField label="Transferable knowledge" value={extraction.sy2TransferableKnowledge} />
        </div>
      </div>
    </div>
  )
}
