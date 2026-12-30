
import { useState } from 'react';

export default function LanguageSelect({ languages, value, onSelect, search: controlledSearch, onSearchChange }) {
  const [internalSearch, setInternalSearch] = useState('');
  const search = controlledSearch === undefined ? internalSearch : controlledSearch;
  const setSearch = onSearchChange || setInternalSearch;
  const [open, setOpen] = useState(false);

  const filteredLanguages = languages.filter(language =>
    language.toLocaleLowerCase('tr-TR').startsWith(
      search.trim().toLocaleLowerCase('tr-TR')
    )
  );

  const selectLanguage = language => {
    onSelect(language);
    setSearch('');
    setOpen(false);
  };

  return (
    <div style={{
      position: 'relative',
      display: 'inline-block',
      width: '265px',
    }}>
      <input
        type="text"
        placeholder="Dil ara..."
        value={open ? search : (value || '')}
        onFocus={(e) => {
          setSearch('');
          setOpen(true);
          e.currentTarget.style.borderColor = 'var(--g360-brand)';
          e.currentTarget.style.boxShadow = '0 0 0 2px var(--g360-focus-ring-color)';
        }}
        onChange={e => {
          setSearch(e.target.value);
          setOpen(true);
        }}
        style={{
          width: '100%',
          height: '26px',
          boxSizing: 'border-box',
          padding: '0 6px',
          border: '1px solid var(--g360-border-input)',
          borderRadius: 4,
          background: 'var(--g360-surface)',
          color: 'var(--g360-text)',
          font: 'inherit',
          outline: 'none',
        }}
        onBlur={(e) => {
          e.currentTarget.style.borderColor = 'var(--g360-border-input)';
          e.currentTarget.style.boxShadow = 'none';
        }}
      />

      {open && (
        <div style={{
          position: 'absolute',
          top: '100%',
          left: 0,
          zIndex: 9999,
          background: 'var(--g360-surface)',
          border: '1px solid var(--g360-language-border)',
          color: 'var(--g360-text)',
          width: '100%',
          maxHeight: '180px',
          overflowY: 'auto',
        }}>
          {filteredLanguages.map(language => (
            <button
              key={language}
              type="button"
              onMouseDown={e => {
                e.preventDefault();
                selectLanguage(language);
              }}
              style={{
                display: 'block',
                width: '100%',
                padding: '8px',
                textAlign: 'left',
                border: 'none',
                background: 'var(--g360-surface)',
                color: 'var(--g360-text)',
                cursor: 'pointer',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--g360-menu-hover)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--g360-surface)'; }}
              onFocus={(e) => { e.currentTarget.style.background = 'var(--g360-menu-hover)'; }}
              onBlur={(e) => { e.currentTarget.style.background = 'var(--g360-surface)'; }}
            >
              {language}
            </button>
          ))}

          {filteredLanguages.length === 0 && (
            <div style={{ padding: '8px', color: 'var(--g360-text-label-2)' }}>
              Dil bulunamadı.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
