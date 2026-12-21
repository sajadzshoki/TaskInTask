import type { AppState } from '../shared/model.js'
import type { DocumentContent } from '../shared/documents.js'
import type { MarketingExportState } from '../shared/marketing.js'
import type { ProjectExportState } from '../shared/projects.js'
import { exportDocuments } from './documentRepository.js'
import { ApiError } from './errors.js'
import { exportMarketingData } from './marketingRepository.js'
import { exportProjects } from './projectRepository.js'
import { exportData } from './repository.js'

/** Keep the JSON response under the usual serverless response size. */
const MAX_BACKUP_BYTES = Math.floor(4.5 * 1024 * 1024)

export interface AccountBackup {
  exportedAt: string
  tasks: AppState
  projects: ProjectExportState
  marketing: MarketingExportState
  files: DocumentContent[]
}

export async function exportAccountBackup(userId: string): Promise<AccountBackup> {
  const backup: AccountBackup = {
    exportedAt: new Date().toISOString(),
    tasks: await exportData(userId, null),
    projects: await exportProjects(userId),
    marketing: await exportMarketingData(userId),
    files: await exportDocuments(userId),
  }
  const bytes = new TextEncoder().encode(JSON.stringify(backup)).length
  if (bytes > MAX_BACKUP_BYTES) throw new ApiError(413, 'backup_too_large')
  return backup
}
