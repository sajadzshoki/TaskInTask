import { useState, type CSSProperties, type ReactNode } from 'react'
import type { Project } from '../../shared/projects'
import type { Category } from '../types'
import { formatPersianDay } from './PersianDatePicker'
import { ProjectCover } from './ProjectCover'
import { ProjectStatusBadge } from './ProjectStatusBadge'
import { toPersianDigits } from '../taskUtils'
import { tasksHref, projectsHref } from '../routing'
import { CopyButton } from './CopyButton'
import {
  ChevronRightIcon,
  EditIcon,
  EyeIcon,
  EyeOffIcon,
  TrashIcon,
} from './icons'

interface ProjectDetailProps {
  project: Project
  categories: Category[]
  related: Project[]
  onEdit: () => void
  onDelete: () => Promise<boolean>
}

function formatStamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="project-detail-section">
      <div className="project-detail-section-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function InfoItem({ label, value, ltr = false }: { label: string; value: string; ltr?: boolean }) {
  if (!value) return null
  return (
    <div className="project-info-item">
      <span className="project-info-label">{label}</span>
      <span className="project-info-value" dir={ltr ? 'ltr' : undefined}>
        {value}
      </span>
    </div>
  )
}

export function ProjectDetail({ project, categories, related, onEdit, onDelete }: ProjectDetailProps) {
  const [showEnv, setShowEnv] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const categoryById = new Map(categories.map((category) => [category.id, category]))
  const linkedCategories = project.categoryIds
    .map((id) => categoryById.get(id))
    .filter((category): category is Category => category !== undefined)
  const coverColor = linkedCategories[0]?.color

  const siblings = related.filter(
    (item) =>
      item.id !== project.id &&
      item.categoryIds.some((categoryId) => project.categoryIds.includes(categoryId)),
  )

  const handleDelete = async () => {
    setDeleting(true)
    const ok = await onDelete()
    if (!ok) setDeleting(false)
  }

  return (
    <article className="project-detail">
      <div className="project-detail-topbar">
        <a className="button button-secondary button-small" href={projectsHref()}>
          <ChevronRightIcon size={14} />
          همه پروژه‌ها
        </a>
        <div className="project-detail-actions">
          <button type="button" className="button button-primary button-small" onClick={onEdit}>
            <EditIcon size={14} />
            ویرایش
          </button>
          {confirmDelete ? (
            <>
              <button
                type="button"
                className="button button-danger button-small"
                onClick={() => void handleDelete()}
                disabled={deleting}
              >
                {deleting ? 'در حال حذف…' : 'تأیید حذف پروژه'}
              </button>
              <button
                type="button"
                className="button button-secondary button-small"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
              >
                انصراف
              </button>
            </>
          ) : (
            <button
              type="button"
              className="button button-secondary button-small project-delete-button"
              onClick={() => setConfirmDelete(true)}
            >
              <TrashIcon size={14} />
              حذف
            </button>
          )}
        </div>
      </div>

      {confirmDelete && (
        <p className="project-delete-note">
          فقط همین پروژه و اطلاعاتش حذف می‌شود. تسک‌ها، زیرتسک‌ها و پرامپت‌های دسته‌ها باقی می‌مانند.
        </p>
      )}

      <div className="project-detail-hero">
        <ProjectCover src={project.cover} name={project.name} color={coverColor} className="project-detail-cover" />
        <div className="project-detail-heading">
          <div className="project-detail-badges">
            <ProjectStatusBadge status={project.status} />
            {project.versionLabel && <span className="project-version">{project.versionLabel}</span>}
          </div>
          <h1>{project.name}</h1>
          {project.agents.length > 0 && (
            <div className="project-agent-list" aria-label="ساخته‌شده با">
              {project.agents.map((agent) => (
                <span key={agent} className="project-agent" dir="ltr">
                  {agent}
                </span>
              ))}
            </div>
          )}
          {linkedCategories.length > 0 && (
            <div className="project-category-list">
              {linkedCategories.map((category) => (
                <span
                  key={category.id}
                  className="category-tag"
                  style={{ '--chip-color': category.color } as CSSProperties}
                >
                  <span className="chip-dot" aria-hidden="true" />
                  {category.name}
                </span>
              ))}
            </div>
          )}
          {linkedCategories.length > 0 && (
            <div className="project-task-links">
              {linkedCategories.map((category) => (
                <a key={category.id} className="button button-secondary button-small" href={tasksHref(category.id)}>
                  مشاهده تسک‌های {category.name}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="project-detail-grid">
        <div className="project-detail-main">
          {project.description && (
            <Section title="توضیحات">
              <p className="project-text">{project.description}</p>
            </Section>
          )}

          <Section title={`لینک‌ها${project.links.length > 0 ? ` (${toPersianDigits(project.links.length)})` : ''}`}>
            {project.links.length === 0 ? (
              <p className="project-muted">لینکی ثبت نشده است.</p>
            ) : (
              <ul className="project-links">
                {project.links.map((link) => (
                  <li key={link.id}>
                    <a href={link.url} target="_blank" rel="noopener noreferrer">
                      <span className="project-link-title">{link.title || 'لینک'}</span>
                      <span className="project-link-url" dir="ltr">
                        {link.url}
                      </span>
                    </a>
                    <CopyButton text={link.url} label={`کپی ${link.title || 'لینک'}`} />
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section
            title="اطلاعات مهم و متغیرهای env"
            action={
              project.envNotes ? (
                <div className="project-section-actions">
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    onClick={() => setShowEnv((value) => !value)}
                    aria-pressed={showEnv}
                  >
                    {showEnv ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
                    {showEnv ? 'پنهان کردن' : 'نمایش'}
                  </button>
                  <CopyButton text={project.envNotes} label="کپی اطلاعات env" />
                </div>
              ) : undefined
            }
          >
            {!project.envNotes ? (
              <p className="project-muted">اطلاعاتی ثبت نشده است.</p>
            ) : showEnv ? (
              <pre className="project-env" dir="ltr">
                {project.envNotes}
              </pre>
            ) : (
              <pre className="project-env is-hidden" dir="ltr" aria-label="اطلاعات env پنهان است">
                {project.envNotes
                  .split('\n')
                  .map((line) => (line.trim() === '' ? '' : '•'.repeat(Math.min(32, Math.max(8, line.length)))))
                  .join('\n')}
              </pre>
            )}
          </Section>

          {project.notes && (
            <Section title="یادداشت">
              <p className="project-text">{project.notes}</p>
            </Section>
          )}

          {siblings.length > 0 && (
            <Section title="نسخه‌های دیگر این دسته">
              <ul className="project-siblings">
                {siblings.map((item) => (
                  <li key={item.id}>
                    <a href={`#/projects/${encodeURIComponent(item.id)}`}>
                      <span className="project-sibling-name">{item.name}</span>
                      {item.versionLabel && <span className="project-version">{item.versionLabel}</span>}
                      {item.agents.map((agent) => (
                        <span key={agent} className="project-agent" dir="ltr">
                          {agent}
                        </span>
                      ))}
                      <ProjectStatusBadge status={item.status} />
                    </a>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>

        <aside className="project-detail-side">
          <Section title="مشخصات">
            <div className="project-info-list">
              <InfoItem label="ساخته‌شده با" value={project.agents.join('، ')} ltr />
              <InfoItem label="نسخه" value={project.versionLabel} />
              <InfoItem label="تکنولوژی‌ها" value={project.techStack} />
              <InfoItem label="مسیر پوشه محلی" value={project.localPath} ltr />
              <InfoItem label="کارفرما یا مقصد تحویل" value={project.clientName} />
              <InfoItem label="تاریخ شروع" value={project.startedOn ? formatPersianDay(project.startedOn) : ''} />
              <InfoItem
                label="تاریخ تحویل"
                value={project.deliveredOn ? formatPersianDay(project.deliveredOn) : ''}
              />
              <InfoItem label="ایجاد" value={formatStamp(project.createdAt)} />
              <InfoItem label="آخرین ویرایش" value={formatStamp(project.updatedAt)} />
            </div>
          </Section>
        </aside>
      </div>
    </article>
  )
}
