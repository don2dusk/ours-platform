import { useState, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { X, Loader2, Upload, FileText, Trash2, Sparkles } from 'lucide-react'
import toast from 'react-hot-toast'
import { useQueryClient } from '@tanstack/react-query'
import { storiesApi } from '../../api/stories'
import styles from './SubmitStoryModal.module.css'

const SECTORS = [
  'health', 'housing', 'infrastructure', 'culture', 'education',
  'nutrition', 'history', 'research', 'architecture', 'ecology', 'other',
] as const

const ACCEPTED_TYPES = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain']
const ACCEPTED_EXT = '.pdf,.docx,.txt'
const MAX_SIZE_MB = 5

// Schema used only for type inference — validation is manual
const schema = z.object({
  title: z.string().optional(),
  sector: z.enum(SECTORS).optional(),
  country: z.string().optional(),
  community: z.string().optional(),
  culturalPrinciple: z.string().optional(),
  provenance: z.string().optional(),
  consentGiven: z.boolean().optional(),
})

type Fields = z.infer<typeof schema>

interface DetectedFields {
  title?: string | null
  sector?: string | null
  country?: string | null
}

interface Props {
  onClose: () => void
}

export function SubmitStoryModal({ onClose }: Props) {
  const qc = useQueryClient()
  const [step, setStep] = useState<1 | 2>(1)
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const [storyId, setStoryId] = useState<string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [detected, setDetected] = useState<DetectedFields | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { register, handleSubmit, watch, getValues, setValue, setError, formState: { errors, isSubmitting } } = useForm<Fields>({
    defaultValues: { consentGiven: false },
  })

  const culturalPrinciple = watch('culturalPrinciple')
  const hasContent = !!file || (culturalPrinciple && culturalPrinciple.trim().length >= 10)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0]
    if (!selected) return
    setFileError('')
    if (!ACCEPTED_TYPES.includes(selected.type) && !selected.name.match(/\.(pdf|docx|txt)$/i)) {
      setFileError('Only PDF, DOCX, or TXT files are accepted')
      return
    }
    if (selected.size > MAX_SIZE_MB * 1024 * 1024) {
      setFileError(`File must be under ${MAX_SIZE_MB}MB`)
      return
    }
    setFile(selected)
  }

  const removeFile = () => {
    setFile(null)
    setFileError('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  // Called by the "Analyze & Continue" / "Next" button (not form submit)
  const handleNext = async () => {
    if (!hasContent) {
      toast.error('Upload a document or describe the cultural principle')
      return
    }

    if (file) {
      setAnalyzing(true)
      try {
        const values = getValues()
        const res = await storiesApi.create({
          title: values.title || undefined,
          sector: values.sector || undefined,
          country: values.country || undefined,
          community: values.community || undefined,
          culturalPrinciple: values.culturalPrinciple || undefined,
          provenance: values.provenance || undefined,
        })
        const id = res.data.id
        setStoryId(id)

        const uploadRes = await storiesApi.uploadDocument(id, file)
        const auto = uploadRes.data

        // Pre-fill form with whatever Claude detected
        if (auto.title) setValue('title', auto.title)
        if (auto.sector && (SECTORS as readonly string[]).includes(auto.sector)) {
          setValue('sector', auto.sector as typeof SECTORS[number])
        }
        if (auto.country) setValue('country', auto.country)

        setDetected({ title: auto.title, sector: auto.sector, country: auto.country })
        setStep(2)
      } catch (err: unknown) {
        const msg = (err as { response?: { data?: { error?: string } } })
          ?.response?.data?.error ?? 'Failed to analyze document. Please try again.'
        toast.error(msg)
      } finally {
        setAnalyzing(false)
      }
    } else {
      // Manual path — validate required fields before proceeding
      const values = getValues()
      const missing: string[] = []
      if (!values.title || values.title.trim().length < 3) missing.push('Title (min 3 chars)')
      if (!values.sector) missing.push('Sector')
      if (!values.country || !values.country.trim()) missing.push('Country')
      if (missing.length) {
        toast.error(`Please fill in: ${missing.join(', ')}`)
        return
      }
      setStep(2)
    }
  }

  // Called on final Submit (step 2)
  const onSubmit = async (data: Fields) => {
    if (!data.consentGiven) {
      setError('consentGiven', { message: 'You must give consent' })
      return
    }
    if (!data.title?.trim() || !data.country?.trim()) {
      toast.error('Please fill in the title and country before submitting')
      return
    }
    try {
      const sectorVal = data.sector || undefined
      let id = storyId
      if (!id) {
        // Manual path — create story now with full form data
        const res = await storiesApi.create({
          title: data.title || undefined,
          sector: sectorVal,
          country: data.country || undefined,
          community: data.community || undefined,
          culturalPrinciple: data.culturalPrinciple || undefined,
          provenance: data.provenance || undefined,
          consentGiven: true,
        })
        id = res.data.id
      } else {
        // File path — update story with reviewed/edited values and consent
        await storiesApi.update(id, {
          title: data.title || undefined,
          sector: sectorVal,
          country: data.country || undefined,
          consentGiven: true,
        })
      }
      await storiesApi.submit(id!)
      qc.invalidateQueries({ queryKey: ['stories'] })
      toast.success('Story submitted for review!')
      onClose()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })
        ?.response?.data?.error ?? 'Failed to submit story. Please try again.'
      toast.error(msg)
    }
  }

  const anyDetected = detected && (detected.title || detected.sector || detected.country)

  return (
    <div className={styles.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <div className={styles.header}>
          <h2 className={styles.heading}>Submit a Story</h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className={styles.steps}>
          <div className={`${styles.step} ${step >= 1 ? styles.stepActive : ''}`}>1. Upload</div>
          <div className={styles.stepDivider} />
          <div className={`${styles.step} ${step >= 2 ? styles.stepActive : ''}`}>2. Review &amp; Submit</div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className={styles.form}>
          {step === 1 && (
            <>
              {/* Document upload — primary call to action */}
              <div className={styles.field}>
                <label className={styles.label}>
                  Research Document
                  <span className={styles.labelHint}> — PDF, DOCX, or TXT (up to {MAX_SIZE_MB}MB)</span>
                </label>

                {file ? (
                  <div className={styles.filePreview}>
                    <FileText size={16} className={styles.fileIcon} />
                    <span className={styles.fileName}>{file.name}</span>
                    <span className={styles.fileSize}>({(file.size / 1024).toFixed(0)} KB)</span>
                    <button type="button" className={styles.removeFile} onClick={removeFile} aria-label="Remove file">
                      <Trash2 size={13} />
                    </button>
                  </div>
                ) : (
                  <label className={styles.dropZone}>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={ACCEPTED_EXT}
                      onChange={handleFileChange}
                      className={styles.fileInput}
                    />
                    <Upload size={18} className={styles.uploadIcon} />
                    <span className={styles.dropZoneText}>Drop a file or click to browse</span>
                    <span className={styles.dropZoneHint}>PDF, DOCX, TXT — Claude will auto-detect title, sector &amp; country</span>
                  </label>
                )}
                {fileError && <span className={styles.errorMsg}>{fileError}</span>}
              </div>

              {/* Metadata — optional when file attached, required without */}
              <div className={styles.row}>
                <div className={styles.field}>
                  <label className={styles.label}>
                    Title
                    {file
                      ? <span className={styles.labelHint}> (optional — Claude will detect)</span>
                      : <span className={styles.required}> *</span>}
                  </label>
                  <input
                    {...register('title')}
                    className={styles.input}
                    placeholder={file ? 'Claude will detect this…' : 'Story title'}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label}>
                    Sector
                    {file
                      ? <span className={styles.labelHint}> (optional)</span>
                      : <span className={styles.required}> *</span>}
                  </label>
                  <select {...register('sector')} className={styles.select}>
                    <option value="">{file ? 'Claude will detect…' : 'Select sector…'}</option>
                    {SECTORS.map(s => (
                      <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={styles.row}>
                <div className={styles.field}>
                  <label className={styles.label}>
                    Country
                    {file
                      ? <span className={styles.labelHint}> (optional)</span>
                      : <span className={styles.required}> *</span>}
                  </label>
                  <input
                    {...register('country')}
                    className={styles.input}
                    placeholder={file ? 'Claude will detect this…' : 'e.g. Ghana'}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label}>Community</label>
                  <input {...register('community')} className={styles.input} placeholder="Community name (optional)" />
                </div>
              </div>

              <div className={styles.orDivider}>
                <span>{file ? 'Or also add a manual description' : 'Or describe the story manually'}</span>
              </div>

              <div className={styles.field}>
                <label className={styles.label}>
                  Cultural Principle
                  {!file && <span className={styles.required}> *</span>}
                </label>
                <textarea
                  {...register('culturalPrinciple')}
                  className={styles.textarea}
                  placeholder="Describe the cultural principle or practice this story documents…"
                  rows={5}
                />
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Provenance</label>
                <textarea {...register('provenance')} className={styles.textarea} placeholder="Where does this practice come from? (optional)" rows={3} />
              </div>

              <div className={styles.footer}>
                <button type="button" className={styles.btnGhost} onClick={onClose}>Cancel</button>
                <button
                  type="button"
                  className={styles.btnGold}
                  disabled={analyzing}
                  onClick={handleNext}
                >
                  {analyzing ? (
                    <>
                      <Loader2 size={14} className={styles.spinnerInline} />
                      Analyzing document…
                    </>
                  ) : file ? (
                    <>
                      <Sparkles size={14} />
                      Analyze &amp; Continue
                    </>
                  ) : 'Next'}
                </button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              {anyDetected && (
                <div className={styles.detectedCard}>
                  <div className={styles.detectedHeading}>
                    <Sparkles size={14} />
                    Auto-detected from your document
                  </div>
                  <p className={styles.detectedHint}>Review and edit these fields before submitting</p>
                </div>
              )}

              <div className={styles.row}>
                <div className={styles.field}>
                  <label className={styles.label}>
                    Title <span className={styles.required}>*</span>
                    {detected?.title && <span className={styles.detectedBadge}>auto-filled</span>}
                  </label>
                  <input {...register('title')} className={styles.input} placeholder="Story title" />
                </div>

                <div className={styles.field}>
                  <label className={styles.label}>
                    Sector
                    {detected?.sector && <span className={styles.detectedBadge}>auto-filled</span>}
                  </label>
                  <select {...register('sector')} className={styles.select}>
                    <option value="">Select sector…</option>
                    {SECTORS.map(s => (
                      <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.label}>
                  Country <span className={styles.required}>*</span>
                  {detected?.country && <span className={styles.detectedBadge}>auto-filled</span>}
                </label>
                <input {...register('country')} className={styles.input} placeholder="e.g. Ghana" />
              </div>

              {file && (
                <div className={styles.uploadSummary}>
                  <FileText size={14} />
                  <span>Document attached: <strong>{file.name}</strong></span>
                </div>
              )}

              <div className={styles.consentBox}>
                <p className={styles.consentText}>
                  By submitting this story, you confirm that you have the rights to share this cultural knowledge,
                  and you consent to it being reviewed and archived by The Legacy Initiative for research and
                  educational purposes.
                </p>
                <label className={styles.checkLabel}>
                  <input {...register('consentGiven')} type="checkbox" className={styles.checkbox} />
                  I give my consent to archive this story
                </label>
                {errors.consentGiven && <span className={styles.errorMsg}>{errors.consentGiven.message}</span>}
              </div>

              <div className={styles.footer}>
                <button type="button" className={styles.btnGhost} onClick={() => setStep(1)}>Back</button>
                <button type="submit" className={styles.btnGold} disabled={isSubmitting}>
                  {isSubmitting && <Loader2 size={14} className={styles.spinnerInline} />}
                  Submit Story
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  )
}
