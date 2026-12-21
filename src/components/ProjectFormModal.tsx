import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import {
  MAX_PROJECT_AGENT_LENGTH,
  MAX_PROJECT_AGENTS,
  MAX_PROJECT_COVER_LENGTH,
  PROJECT_AGENT_PRESETS,
  type Project,
  type ProjectDraft,
  type ProjectLinkDraft,
  type ProjectStatus,
} from '../../shared/projects'
import type { Category } from '../types'
import { PROJECT_STATUS_OPTIONS } from '../projectLabels'
import { CoverError, prepareCover } from '../projectCover'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { PersianDatePicker } from './PersianDatePicker'
import { ProjectCover } from './ProjectCover'
import { ProjectStatusBadge } from './ProjectStatusBadge'
import { PlusIcon, SpinnerIcon, TrashIcon, XIcon } from './icons'

interface ProjectFormModalProps {
  project: Project | null
  categories: Category[]
  defaultCategoryId: string | null
  onClose: () => void
  onSubmit: (draft: ProjectDraft) => Promise<boolean>
}

interface LinkRow extends ProjectLinkDraft {
  key: number
}

let linkKey = 0
const nextLinkKey = () => {
  linkKey += 1
  return linkKey
}

function sameAgent(a: string, b: string): boolean {
  return a.toLocaleLowerCase() === b.toLocaleLowerCase()
}

export function ProjectFormModal({
  project,
  categories,
  defaultCategoryId,
  onClose,
  onSubmit,
}: ProjectFormModalProps) {
  const [name, setName] = useState(project?.name ?? '')
  const [versionLabel, setVersionLabel] = useState(project?.versionLabel ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? 'not_started')
  const [agents, setAgents] = useState<string[]>(project?.agents ?? [])
  const [customAgent, setCustomAgent] = useState('')
  const [categoryIds, setCategoryIds] = useState<string[]>(
    project ? project.categoryIds : defaultCategoryId ? [defaultCategoryId] : [],
  )
  const [links, setLinks] = useState<LinkRow[]>(
    () => project?.links.map((link) => ({ key: nextLinkKey(), title: link.title, url: link.url })) ?? [],
  )
  const [cover, setCover] = useState(project?.cover ?? '')
  const [coverBusy, setCoverBusy] = useState(false)
  const [coverError, setCoverError] = useState<string | null>(null)
  const [envNotes, setEnvNotes] = useState(project?.envNotes ?? '')
  const [techStack, setTechStack] = useState(project?.techStack ?? '')
  const [localPath, setLocalPath] = useState(project?.localPath ?? '')
  const [clientName, setClientName] = useState(project?.clientName ?? '')
  const [startedOn, setStartedOn] = useState(project?.startedOn ?? '')
  const [deliveredOn, setDeliveredOn] = useState(project?.deliveredOn ?? '')
  const [notes, setNotes] = useState(project?.notes ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  useBodyScrollLock()

  useEffect(() => {
    nameRef.current?.focus()
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const agentOptions = [
    ...PROJECT_AGENT_PRESETS,
    ...agents.filter((agent) => !PROJECT_AGENT_PRESETS.some((preset) => sameAgent(preset, agent))),
  ]

  const toggleAgent = (agent: string) => {
    setAgents((prev) =>
      prev.some((item) => sameAgent(item, agent))
        ? prev.filter((item) => !sameAgent(item, agent))
        : [...prev, agent],
    )
  }

  const addCustomAgent = () => {
    const value = customAgent.trim()
    if (!value) return
    if (agents.length >= MAX_PROJECT_AGENTS && !agents.some((item) => sameAgent(item, value))) {
      setFormError(`حداکثر ${MAX_PROJECT_AGENTS} ابزار ساخت می‌توانی ثبت کنی.`)
      return
    }
    if (!agents.some((item) => sameAgent(item, value))) setAgents((prev) => [...prev, value])
    setCustomAgent('')
  }

  const toggleCategory = (categoryId: string) => {
    setCategoryIds((prev) =>
      prev.includes(categoryId) ? prev.filter((id) => id !== categoryId) : [...prev, categoryId],
    )
  }

  const handleCoverFile = async (file: File | undefined) => {
    if (!file) return
    setCoverBusy(true)
    setCoverError(null)
    try {
      const data = await prepareCover(file)
      if (data.length > MAX_PROJECT_COVER_LENGTH) {
        setCoverError('تصویر بعد از فشرده‌سازی هنوز بزرگ است. تصویر دیگری انتخاب کن.')
      } else {
        setCover(data)
      }
    } catch (error) {
      setCoverError(error instanceof CoverError ? error.message : 'پردازش تصویر انجام نشد.')
    } finally {
      setCoverBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const canSubmit = name.trim() !== '' && !submitting && !coverBusy

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!canSubmit) return
    const pendingAgent = customAgent.trim()
    const finalAgents =
      pendingAgent && !agents.some((item) => sameAgent(item, pendingAgent)) ? [...agents, pendingAgent] : agents
    const filledLinks = links
      .filter((link) => link.url.trim() !== '' || link.title.trim() !== '')
      .map((link) => ({ title: link.title.trim(), url: link.url.trim() }))
    if (filledLinks.some((link) => link.url === '')) {
      setFormError('برای هر لینک، آدرس را وارد کن.')
      return
    }
    setFormError(null)
    setSubmitting(true)
    const ok = await onSubmit({
      name: name.trim(),
      description,
      agents: finalAgents,
      versionLabel,
      techStack,
      localPath,
      envNotes,
      notes,
      clientName,
      startedOn,
      deliveredOn,
      status,
      categoryIds,
      links: filledLinks,
      cover,
    })
    if (!ok) {
      setSubmitting(false)
      setFormError('ذخیره پروژه انجام نشد. آدرس لینک‌ها و اتصال را بررسی کن و دوباره تلاش کن.')
    }
  }

  const coverColor = categories.find((category) => categoryIds.includes(category.id))?.color

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal modal-wide project-form-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-form-heading"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="project-form-heading">{project ? 'ویرایش پروژه' : 'پروژه جدید'}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="بستن">
            <XIcon />
          </button>
        </div>

        <form className="modal-form" onSubmit={(event) => void handleSubmit(event)}>
          <div className="modal-body">
            <div className="field">
              <span className="field-label">
                تصویر کاور <span className="field-optional">(اختیاری)</span>
              </span>
              <div className="project-cover-upload">
                <ProjectCover src={cover} name={name || 'پروژه'} color={coverColor} />
                <div className="project-cover-actions">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    hidden
                    onChange={(event) => void handleCoverFile(event.target.files?.[0])}
                  />
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    onClick={() => fileRef.current?.click()}
                    disabled={coverBusy}
                  >
                    {coverBusy ? <SpinnerIcon size={14} /> : null}
                    {coverBusy ? 'در حال آماده‌سازی…' : cover ? 'تغییر تصویر' : 'آپلود تصویر'}
                  </button>
                  {cover && (
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      onClick={() => setCover('')}
                      disabled={coverBusy}
                    >
                      <TrashIcon size={14} />
                      حذف تصویر
                    </button>
                  )}
                  {coverError && <p className="project-form-error">{coverError}</p>}
                </div>
              </div>
            </div>

            <div className="project-form-grid">
              <label className="field">
                <span className="field-label">نام پروژه</span>
                <input
                  ref={nameRef}
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="نام پروژه"
                  maxLength={200}
                />
              </label>
              <label className="field">
                <span className="field-label">
                  نسخه یا نام پیاده‌سازی <span className="field-optional">(اختیاری)</span>
                </span>
                <input
                  type="text"
                  value={versionLabel}
                  onChange={(event) => setVersionLabel(event.target.value)}
                  placeholder="مثلاً نسخه Cursor"
                  maxLength={500}
                />
              </label>
            </div>

            <label className="field">
              <span className="field-label">
                توضیحات <span className="field-optional">(اختیاری)</span>
              </span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                placeholder="این پروژه چیست و چه کاری انجام می‌دهد؟"
                maxLength={10000}
              />
            </label>

            <div className="field">
              <span className="field-label">وضعیت</span>
              <div className="status-options" role="radiogroup" aria-label="وضعیت پروژه">
                {PROJECT_STATUS_OPTIONS.map(({ value }) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={status === value}
                    className={`project-status-option project-status-${value}${status === value ? ' is-active' : ''}`}
                    onClick={() => setStatus(value)}
                  >
                    <ProjectStatusBadge status={value} />
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field-label">
                ساخته‌شده با <span className="field-optional">(می‌توانی چند مورد انتخاب کنی)</span>
              </span>
              <div className="project-choice-list">
                {agentOptions.map((agent) => {
                  const selected = agents.some((item) => sameAgent(item, agent))
                  return (
                    <button
                      key={agent}
                      type="button"
                      className={`project-choice${selected ? ' is-selected' : ''}`}
                      aria-pressed={selected}
                      onClick={() => toggleAgent(agent)}
                      dir="ltr"
                    >
                      {agent}
                    </button>
                  )
                })}
              </div>
              <div className="project-inline-add">
                <input
                  type="text"
                  value={customAgent}
                  onChange={(event) => setCustomAgent(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      addCustomAgent()
                    }
                  }}
                  placeholder="ابزار دیگر، مثلاً Lovable"
                  maxLength={MAX_PROJECT_AGENT_LENGTH}
                  aria-label="افزودن ابزار ساخت دیگر"
                />
                <button
                  type="button"
                  className="button button-secondary button-small"
                  onClick={addCustomAgent}
                  disabled={customAgent.trim() === ''}
                >
                  <PlusIcon size={14} />
                  افزودن
                </button>
              </div>
            </div>

            <div className="field">
              <span className="field-label">
                دسته‌بندی‌های متصل <span className="field-optional">(اختیاری)</span>
              </span>
              {categories.length === 0 ? (
                <p className="field-hint">هنوز دسته‌ای نداری. از «مدیریت دسته‌ها» می‌توانی دسته بسازی.</p>
              ) : (
                <div className="project-choice-list">
                  {categories.map((category) => {
                    const selected = categoryIds.includes(category.id)
                    return (
                      <button
                        key={category.id}
                        type="button"
                        className={`project-choice project-category-choice${selected ? ' is-selected' : ''}`}
                        style={{ '--chip-color': category.color } as CSSProperties}
                        aria-pressed={selected}
                        onClick={() => toggleCategory(category.id)}
                      >
                        <span className="chip-dot" aria-hidden="true" />
                        {category.name}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="field">
              <span className="field-label">
                لینک‌ها <span className="field-optional">(هر لینک می‌تواند عنوان داشته باشد)</span>
              </span>
              <div className="project-link-editor">
                {links.map((link, index) => (
                  <div className="project-link-row" key={link.key}>
                    <input
                      type="text"
                      value={link.title}
                      onChange={(event) =>
                        setLinks((prev) =>
                          prev.map((item) =>
                            item.key === link.key ? { ...item, title: event.target.value } : item,
                          ),
                        )
                      }
                      placeholder="عنوان، مثلاً لینک پنل ادمین"
                      maxLength={120}
                      aria-label={`عنوان لینک ${index + 1}`}
                    />
                    <input
                      type="url"
                      value={link.url}
                      onChange={(event) =>
                        setLinks((prev) =>
                          prev.map((item) =>
                            item.key === link.key ? { ...item, url: event.target.value } : item,
                          ),
                        )
                      }
                      placeholder="https://..."
                      maxLength={2000}
                      dir="ltr"
                      aria-label={`آدرس لینک ${index + 1}`}
                    />
                    <button
                      type="button"
                      className="icon-button icon-button-small"
                      onClick={() => setLinks((prev) => prev.filter((item) => item.key !== link.key))}
                      aria-label={`حذف لینک ${index + 1}`}
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="button button-secondary button-small project-add-link"
                  onClick={() => setLinks((prev) => [...prev, { key: nextLinkKey(), title: '', url: '' }])}
                  disabled={links.length >= 50}
                >
                  <PlusIcon size={14} />
                  افزودن لینک
                </button>
              </div>
            </div>

            <label className="field">
              <span className="field-label">
                اطلاعات مهم و متغیرهای env <span className="field-optional">(اختیاری)</span>
              </span>
              <textarea
                className="project-code-input"
                value={envNotes}
                onChange={(event) => setEnvNotes(event.target.value)}
                rows={5}
                placeholder={'متغیرهایی که باید در env باشند، مثلاً:\nDATABASE_URL=\nAPI_KEY='}
                maxLength={20000}
                dir="ltr"
              />
            </label>

            <div className="project-form-grid">
              <label className="field">
                <span className="field-label">
                  تکنولوژی‌ها <span className="field-optional">(اختیاری)</span>
                </span>
                <input
                  type="text"
                  value={techStack}
                  onChange={(event) => setTechStack(event.target.value)}
                  placeholder="مثلاً React، Supabase"
                  maxLength={500}
                />
              </label>
              <label className="field">
                <span className="field-label">
                  مسیر پوشه محلی <span className="field-optional">(اختیاری)</span>
                </span>
                <input
                  type="text"
                  value={localPath}
                  onChange={(event) => setLocalPath(event.target.value)}
                  placeholder="C:\Projects\..."
                  maxLength={500}
                  dir="ltr"
                />
              </label>
              <label className="field">
                <span className="field-label">
                  کارفرما یا مقصد تحویل <span className="field-optional">(اختیاری)</span>
                </span>
                <input
                  type="text"
                  value={clientName}
                  onChange={(event) => setClientName(event.target.value)}
                  maxLength={500}
                />
              </label>
              <div className="field">
                <span className="field-label">
                  تاریخ شروع <span className="field-optional">(اختیاری)</span>
                </span>
                <div className="project-date-row">
                  <PersianDatePicker label="تاریخ شروع" value={startedOn} onChange={setStartedOn} />
                  {startedOn && (
                    <button
                      type="button"
                      className="icon-button icon-button-small"
                      onClick={() => setStartedOn('')}
                      aria-label="پاک کردن تاریخ شروع"
                    >
                      <XIcon size={14} />
                    </button>
                  )}
                </div>
              </div>
              <div className="field">
                <span className="field-label">
                  تاریخ تحویل <span className="field-optional">(اختیاری)</span>
                </span>
                <div className="project-date-row">
                  <PersianDatePicker label="تاریخ تحویل" value={deliveredOn} onChange={setDeliveredOn} />
                  {deliveredOn && (
                    <button
                      type="button"
                      className="icon-button icon-button-small"
                      onClick={() => setDeliveredOn('')}
                      aria-label="پاک کردن تاریخ تحویل"
                    >
                      <XIcon size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <label className="field">
              <span className="field-label">
                یادداشت <span className="field-optional">(اختیاری)</span>
              </span>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={3}
                maxLength={20000}
              />
            </label>

            {formError && (
              <p className="project-form-error" role="alert">
                {formError}
              </p>
            )}
          </div>

          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose} disabled={submitting}>
              انصراف
            </button>
            <button type="submit" className="button button-primary" disabled={!canSubmit} aria-busy={submitting}>
              {submitting ? 'در حال ذخیره…' : project ? 'ذخیره تغییرات' : 'ایجاد پروژه'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
