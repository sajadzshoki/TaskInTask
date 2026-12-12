import {
  MARKETING_PURPOSE_LABELS,
  MARKETING_RECEPTION_LABELS,
} from '../labels'
import { toPersianDigits } from '../taskUtils'
import type { MarketingApp, MarketingStats } from '../../shared/marketing'

interface MarketingStatsBarProps {
  stats: MarketingStats
  apps: MarketingApp[]
}

export function MarketingStatsBar({ stats, apps }: MarketingStatsBarProps) {
  const appCounts = apps
    .map((app) => ({ name: app.name, count: stats.byApp[app.id] ?? 0 }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count)

  return (
    <section className="marketing-stats" aria-label="گزارش مارکتینگ">
      <div className="marketing-stat">
        <span className="marketing-stat-label">کل مخاطبین</span>
        <span className="marketing-stat-value">{toPersianDigits(stats.total)}</span>
      </div>
      <div className="marketing-stat">
        <span className="marketing-stat-label">تبلیغ اپ</span>
        <span className="marketing-stat-value">
          {toPersianDigits(stats.byPurpose.app_promo)}
        </span>
      </div>
      <div className="marketing-stat">
        <span className="marketing-stat-label">{MARKETING_PURPOSE_LABELS.lead_hunt}</span>
        <span className="marketing-stat-value">
          {toPersianDigits(stats.byPurpose.lead_hunt)}
        </span>
      </div>
      <div className="marketing-stat marketing-stat-wide">
        <span className="marketing-stat-label">استقبال</span>
        <span className="marketing-stat-chips">
          <span>
            {MARKETING_RECEPTION_LABELS.high}: {toPersianDigits(stats.byReception.high)}
          </span>
          <span>
            {MARKETING_RECEPTION_LABELS.medium}: {toPersianDigits(stats.byReception.medium)}
          </span>
          <span>
            {MARKETING_RECEPTION_LABELS.low}: {toPersianDigits(stats.byReception.low)}
          </span>
          <span>نامشخص: {toPersianDigits(stats.byReception.unset)}</span>
        </span>
      </div>
      {appCounts.length > 0 && (
        <div className="marketing-stat marketing-stat-wide">
          <span className="marketing-stat-label">به ازای هر اپ</span>
          <span className="marketing-stat-chips">
            {appCounts.map((item) => (
              <span key={item.name}>
                {item.name}: {toPersianDigits(item.count)}
              </span>
            ))}
          </span>
        </div>
      )}
    </section>
  )
}
