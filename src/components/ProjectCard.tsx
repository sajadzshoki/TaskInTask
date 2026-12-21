import type { CSSProperties } from 'react'
import type { Project } from '../../shared/projects'
import type { Category } from '../types'
import { projectHref } from '../routing'
import { ProjectCover } from './ProjectCover'
import { ProjectStatusBadge } from './ProjectStatusBadge'
import { toPersianDigits } from '../taskUtils'

interface ProjectCardProps {
  project: Project
  categories: Category[]
  chosen?: boolean
}

export function ProjectCard({ project, categories, chosen = false }: ProjectCardProps) {
  const linked = project.categoryIds
    .map((id) => categories.find((category) => category.id === id))
    .filter((category): category is Category => category !== undefined)

  return (
    <li className="project-card">
      <a className="project-card-link" href={projectHref(project.id)}>
        <div className="project-card-cover">
          <ProjectCover src={project.cover} name={project.name} color={linked[0]?.color} />
          <span className="project-card-status">
            <ProjectStatusBadge status={project.status} />
          </span>
        </div>
        <div className="project-card-body">
          <div className="project-card-title-row">
            <h3 className="project-card-title">{project.name}</h3>
            {project.versionLabel && <span className="project-version">{project.versionLabel}</span>}
            {chosen && <span className="project-chosen">نسخه انتخاب‌شده</span>}
          </div>
          {project.description && <p className="project-card-description">{project.description}</p>}
          {project.agents.length > 0 && (
            <div className="project-agent-list">
              {project.agents.map((agent) => (
                <span key={agent} className="project-agent" dir="ltr">
                  {agent}
                </span>
              ))}
            </div>
          )}
          <div className="project-card-footer">
            <div className="project-category-list">
              {linked.length === 0 ? (
                <span className="project-muted">بدون دسته</span>
              ) : (
                linked.map((category) => (
                  <span
                    key={category.id}
                    className="category-tag"
                    style={{ '--chip-color': category.color } as CSSProperties}
                  >
                    <span className="chip-dot" aria-hidden="true" />
                    {category.name}
                  </span>
                ))
              )}
            </div>
            {project.links.length > 0 && (
              <span className="project-card-links">{toPersianDigits(project.links.length)} لینک</span>
            )}
          </div>
        </div>
      </a>
    </li>
  )
}
