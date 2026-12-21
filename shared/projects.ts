// Project records linked to the existing categories.

export const PROJECT_STATUSES = ['not_started', 'in_progress', 'completed', 'delivered'] as const
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]

export const PROJECT_AGENT_PRESETS = ['Arena', 'Cursor', 'Antigravity'] as const

export const MAX_PROJECT_NAME_LENGTH = 200
export const MAX_PROJECT_DESCRIPTION_LENGTH = 10000
export const MAX_PROJECT_TEXT_LENGTH = 20000
export const MAX_PROJECT_SHORT_TEXT_LENGTH = 500
export const MAX_PROJECT_AGENT_LENGTH = 60
export const MAX_PROJECT_AGENTS = 20
export const MAX_PROJECT_LINKS = 50
export const MAX_PROJECT_LINK_TITLE_LENGTH = 120
export const MAX_PROJECT_LINK_URL_LENGTH = 2000
export const MAX_PROJECT_CATEGORIES = 50
/** Stored cover as a data URL. Kept below the 5 MB request limit. */
export const MAX_PROJECT_COVER_LENGTH = 2_000_000

export interface ProjectLink {
  id: string
  title: string
  url: string
}

export interface Project {
  id: string
  name: string
  description: string
  /** Tools or agents the project was built with, e.g. Arena, Cursor, Antigravity. */
  agents: string[]
  /** Distinguishes implementations of the same idea, e.g. "نسخه Cursor". */
  versionLabel: string
  techStack: string
  localPath: string
  /** Important information such as the variables expected in the env file. */
  envNotes: string
  notes: string
  clientName: string
  /** Calendar day "YYYY-MM-DD", or empty. */
  startedOn: string
  deliveredOn: string
  status: ProjectStatus
  categoryIds: string[]
  links: ProjectLink[]
  /** Image data URL, or empty when there is no cover. */
  cover: string
  createdAt: string
  updatedAt: string
}

export interface ProjectLinkDraft {
  title: string
  url: string
}

export interface ProjectDraft {
  name: string
  description: string
  agents: string[]
  versionLabel: string
  techStack: string
  localPath: string
  envNotes: string
  notes: string
  clientName: string
  startedOn: string
  deliveredOn: string
  status: ProjectStatus
  categoryIds: string[]
  links: ProjectLinkDraft[]
  cover: string
}

export const MAX_PROJECT_CHOICE_REASON_LENGTH = 500

/** The implementation chosen for one category. */
export interface ProjectChoice {
  categoryId: string
  projectId: string
  reason: string
  updatedAt: string
}

export interface ProjectExportState {
  projects: Project[]
  choices: ProjectChoice[]
}
