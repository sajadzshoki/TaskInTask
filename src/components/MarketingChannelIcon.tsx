import { FaInstagram, FaTelegramPlane, FaWhatsapp, FaSms } from 'react-icons/fa'
import type { IconType } from 'react-icons'
import type { MarketingChannel } from '../../shared/marketing'
import { MARKETING_CHANNEL_LABELS } from '../labels'

interface BrandIconProps {
  size?: number
  className?: string
  title?: string
}

/** Approximate brand mark for Bale messenger. */
function BaleIcon({ size = 16, className, title }: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      <path
        fill="currentColor"
        d="M12 2C6.48 2 2 6.2 2 11.4c0 3.1 1.6 5.85 4.1 7.6V22l3.75-2.05c.7.15 1.4.25 2.15.25 5.52 0 10-4.2 10-9.4S17.52 2 12 2zm4.85 7.55-1.4 6.6c-.1.5-.4.62-.82.38l-2.25-1.66-1.08 1.04c-.12.12-.22.22-.45.22l.16-2.28 4.15-3.75c.18-.16-.04-.25-.28-.1l-5.13 3.23-2.2-.7c-.48-.15-.49-.48.1-.71l8.6-3.32c.4-.15.75.1.65.55z"
      />
    </svg>
  )
}

/** Approximate brand mark for Eitaa messenger. */
function EitaIcon({ size = 16, className, title }: BrandIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      <path
        fill="currentColor"
        d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.2 7.35-1.35 6.35c-.1.45-.37.56-.75.35l-2.08-1.53-1 .96c-.11.11-.2.2-.41.2l.15-2.1 3.82-3.45c.17-.15-.04-.23-.26-.09l-4.72 2.97-2.03-.63c-.44-.14-.45-.44.09-.65l7.92-3.05c.37-.14.69.09.62.5z"
      />
    </svg>
  )
}

const FA_ICONS: Partial<Record<MarketingChannel, IconType>> = {
  instagram: FaInstagram,
  telegram: FaTelegramPlane,
  whatsapp: FaWhatsapp,
  sms: FaSms,
}

const CHANNEL_CLASS: Record<MarketingChannel, string> = {
  instagram: 'channel-icon-instagram',
  telegram: 'channel-icon-telegram',
  whatsapp: 'channel-icon-whatsapp',
  bale: 'channel-icon-bale',
  eita: 'channel-icon-eita',
  sms: 'channel-icon-sms',
}

interface MarketingChannelIconProps {
  channel: MarketingChannel
  size?: number
  /** Show label next to the icon. */
  withLabel?: boolean
  className?: string
}

export function MarketingChannelIcon({
  channel,
  size = 15,
  withLabel = false,
  className = '',
}: MarketingChannelIconProps) {
  const label = MARKETING_CHANNEL_LABELS[channel]
  const FaIcon = FA_ICONS[channel]
  const colorClass = CHANNEL_CLASS[channel]

  const icon =
    channel === 'bale' ? (
      <BaleIcon size={size} title={label} />
    ) : channel === 'eita' ? (
      <EitaIcon size={size} title={label} />
    ) : FaIcon ? (
      <FaIcon size={size} title={label} aria-label={label} />
    ) : null

  return (
    <span className={`channel-icon ${colorClass}${className ? ` ${className}` : ''}`} title={label}>
      {icon}
      {withLabel && <span className="channel-icon-label">{label}</span>}
    </span>
  )
}

interface MarketingChannelIconsProps {
  channels: MarketingChannel[]
  size?: number
  withLabel?: boolean
}

export function MarketingChannelIcons({
  channels,
  size = 15,
  withLabel = false,
}: MarketingChannelIconsProps) {
  if (channels.length === 0) return <span className="table-empty">—</span>
  return (
    <span className="channel-icon-row">
      {channels.map((channel) => (
        <MarketingChannelIcon key={channel} channel={channel} size={size} withLabel={withLabel} />
      ))}
    </span>
  )
}
