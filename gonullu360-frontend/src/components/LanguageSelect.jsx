
import { useState } from 'react';

export default function LanguageSelect({ languages, value, onSelect }) {
  const [search, setSearch] = useState('');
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
        onFocus={() => {
          setSearch('');
          setOpen(true);
        }}
        onChange={e => {
          setSearch(e.target.value);
          setOpen(true);
        }}
        style={{
          width: '100%',
          height: '26px',
          boxSizing: 'border-box',
          font: 'inherit',
        }}
      />

      {open && (
        <div style={{
          position: 'absolute',
          top: '100%',
          left: 0,
          zIndex: 9999,
          background: 'white',
          border: '1px solid #ccc',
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
                background: 'white',
                color: '#222',
                cursor: 'pointer',
              }}
            >
              {language}
            </button>
          ))}

          {filteredLanguages.length === 0 && (
            <div style={{ padding: '8px', color: '#666' }}>
              Dil bulunamadı.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
