import { SearchIcon, XIcon } from './icons'

interface SearchBarProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  label?: string
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'جستجوی تسک‌ها...',
  label = 'جستجوی تسک‌ها',
}: SearchBarProps) {
  return (
    <div className="search-bar">
      <SearchIcon size={16} />
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
      />
      {value !== '' && (
        <button
          type="button"
          className="icon-button icon-button-small"
          onClick={() => onChange('')}
          aria-label="پاک کردن جستجو"
        >
          <XIcon size={14} />
        </button>
      )}
    </div>
  )
}
