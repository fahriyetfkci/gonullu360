import React, { useEffect, useState } from 'react';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import { getStoredUser, getVolunteerProfile, updateVolunteerProfile } from '../services/api';
import { languages } from '../constants/languages';
import './ProfilePage.css';
import './ManagerNote.css';
import LanguageSelect from '../components/LanguageSelect';

const sectionNames = ['Başvurular', 'Eğitim Bilgileri', 'Etkinlik Katılımı', 'İletişim Bilgileri', 'Dil Yetkinlikleri', 'Belgeler', 'Ön Yazı', 'CV', 'Görevler'];

export default function ProfilePage() {
  const hashId = window.location.hash.match(/^#profile\/(\d+)$/)?.[1];
  const volunteerId = hashId || localStorage.getItem('selectedVolunteerId');
  const [profile, setProfile] = useState(null);
  const [activeSection, setActiveSection] = useState(null);
  const [error, setError] = useState('');
  const [editingLanguages, setEditingLanguages] = useState(false);
  const [languageDraft, setLanguageDraft] = useState([]);
  const [languageSearches, setLanguageSearches] = useState({});
  const [languageSaving, setLanguageSaving] = useState(false);
  const [languageError, setLanguageError] = useState('');
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState('');
  const [editingStk, setEditingStk] = useState(false);
  const [stkMemberDraft, setStkMemberDraft] = useState(false);
  const [stkTitleDraft, setStkTitleDraft] = useState('');
  const [stkSaving, setStkSaving] = useState(false);
  const [stkError, setStkError] = useState('');
  const isAdmin = String(getStoredUser()?.role || '').toUpperCase() === 'ADMIN';

  useEffect(() => {
    if (!volunteerId) {
      setError('Görüntülenecek gönüllü seçilmedi.');
      return;
    }
    getVolunteerProfile(volunteerId)
      .then(data => {
        setProfile(data);
        setNoteDraft(data.managerNote || '');
        setStkTitleDraft(data.stkTitle || '');
      })
      .catch(() => setError('Gönüllü profili yüklenemedi.'));
  }, [volunteerId]);

  const persistManagerNote = async value => {
    setNoteSaving(true);
    setNoteError('');
    try {
      const updatedProfile = await updateVolunteerProfile(volunteerId, { managerNote: value });
      setProfile(updatedProfile);
      setNoteDraft(updatedProfile.managerNote || '');
      setEditingNote(false);
    } catch (requestError) {
      setNoteError(requestError.response?.status === 401
        ? 'Yönetici notunu kaydetmek için yönetici oturumu gerekiyor.'
        : requestError.response?.data?.error || 'Yönetici notu kaydedilemedi.');
    } finally {
      setNoteSaving(false);
    }
  };
     const persistLanguages = async () => {
    setLanguageSaving(true);
    setLanguageError('');

    try {
      const updatedProfile = await updateVolunteerProfile(volunteerId, {
        languages: languageDraft,
      });

      setProfile(updatedProfile);
      setLanguageDraft(updatedProfile.languages || []);
      setEditingLanguages(false);
    } catch (requestError) {
      setLanguageError(
        requestError.response?.status === 401
          ? 'Dil bilgilerini kaydetmek için yönetici oturumu gerekiyor.'
          : requestError.response?.data?.error || 'Dil bilgileri kaydedilemedi.'
      );
    } finally {
      setLanguageSaving(false);
    }
  };
  const openStkEditor = () => {
    if (!isAdmin) return;
    setStkMemberDraft(profile.isStkMember === true);
    setStkTitleDraft(profile.isStkMember === true ? (profile.stkTitle || '') : '');
    setStkError('');
    setEditingStk(true);
  };

  const closeStkEditor = () => {
    setStkMemberDraft(profile.isStkMember === true);
    setStkTitleDraft(profile.stkTitle || '');
    setStkError('');
    setEditingStk(false);
  };

  const persistStkInfo = async () => {
    if (!isAdmin || stkSaving) return;

    const nextMember = stkMemberDraft === true;
    const nextTitle = nextMember ? (stkTitleDraft.trim() || null) : null;
    const savedTitle = String(profile.stkTitle || '').trim();

    if (savedTitle && !nextTitle) {
      const removingMembership = profile.isStkMember === true && !nextMember;
      const message = removingMembership
        ? `STK üyeliği kaldırılacak ve "${savedTitle}" görev unvanı silinecek.\nOnaylıyor musunuz?`
        : `"${savedTitle}" görev unvanı silinecek.\nOnaylıyor musunuz?`;
      if (!window.confirm(message)) return;
    }

    setStkSaving(true);
    setStkError('');
    try {
      const updatedProfile = await updateVolunteerProfile(volunteerId, {
        isStkMember: nextMember,
        stkTitle: nextTitle,
      });
      setProfile(updatedProfile);
      setEditingStk(false);
    } catch (requestError) {
      setStkError(requestError.response?.status === 401
        ? 'STK bilgilerini kaydetmek için yönetici oturumu gerekiyor.'
        : requestError.response?.data?.error || 'STK bilgileri kaydedilemedi.');
    } finally {
      setStkSaving(false);
    }
  };

  const deleteStkTitle = async () => {
    if (!isAdmin || stkSaving) return;
    const savedTitle = String(profile.stkTitle || '').trim();
    if (!savedTitle) return;
    if (!window.confirm(`"${savedTitle}" görev unvanı silinecek.\nOnaylıyor musunuz?`)) return;

    setStkSaving(true);
    setStkError('');
    try {
      const updatedProfile = await updateVolunteerProfile(volunteerId, { stkTitle: null });
      setProfile(updatedProfile);
      setEditingStk(false);
    } catch (requestError) {
      setStkError(requestError.response?.status === 401
        ? 'Görev unvanını silmek için yönetici oturumu gerekiyor.'
        : requestError.response?.data?.error || 'Görev unvanı silinemedi.');
    } finally {
      setStkSaving(false);
    }
  };
     const addLanguage = () => {
  const availableLanguage = languages.find(
    language =>
      !languageDraft.some(item => item.language === language)
  );

  if (!availableLanguage) {
    setLanguageError('Eklenebilecek başka dil kalmadı.');
    return;
  }

  setLanguageError('');
  setLanguageDraft([
    ...languageDraft,
    { language: '', level: 'A1' },
  ]);
};

  const removeLanguage = (index) => {
    setLanguageDraft(languageDraft.filter((_, i) => i !== index));
  };

  const changeLanguage = (index, field, value) => {
    setLanguageDraft(
      languageDraft.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  };

  const deleteManagerNote = () => {
    if (window.confirm('Yönetici notunu silmek istediğinize emin misiniz?')) persistManagerNote(null);
  };

  if (error) return <PageShell><div className="profile-message">{error}<BackButton /></div></PageShell>;
  if (!profile) return <PageShell><div className="profile-message">Profil yükleniyor...</div></PageShell>;

  return (
    <PageShell>
      <main className="profile-main">
        <div className="profile-toolbar">
          <div className="profile-status"><span className={profile.active ? '' : 'passive'} />{profile.status}</div>

          <BackButton />
        </div>
        <div className="profile-layout">
          <section className="profile-left-column">
            <div className="profile-section-buttons">
              {sectionNames.map(name => <button key={name} className={activeSection === name ? 'active' : ''} onClick={() => setActiveSection(name)}>{name}</button>)}
            </div>
            <h3>Son Katıldığı Etkinlik</h3>
            <div className="profile-event-box">{profile.lastEvent ? <><span>#E{profile.lastEvent.id}</span>{profile.lastEvent.name}</> : 'Henüz etkinlik katılımı yok'}</div>
            <h3>İlgi Alanları</h3>
            <div className="profile-interests">{profile.interests.length ? profile.interests.map(item => <span key={item}>{item}</span>) : <small>İlgi alanı eklenmemiş</small>}</div>
          </section>

          <section className="profile-center-column">
           {activeSection ? (
  <DetailPanel
    section={activeSection}
    profile={profile}
    onClose={() => setActiveSection(null)}
    editingLanguages={editingLanguages}
    languageDraft={languageDraft}
    languageSaving={languageSaving}
    languageError={languageError} 
    setLanguageError={setLanguageError}
    onEditLanguages={() => {
      setLanguageDraft((profile.languages || []).map(item => ({ ...item })));
      setLanguageError('');
      setEditingLanguages(true);
    }}
    onCancelLanguages={() => {
      setLanguageDraft([]);
      setLanguageError('');
      setEditingLanguages(false);
    }}
    onSaveLanguages={persistLanguages}
    onAddLanguage={addLanguage}
    onChangeLanguage={changeLanguage}
    onRemoveLanguage={removeLanguage}
  />
) : <>
              <h1>{profile.name}</h1>
              <div className="profile-location"><span>{profile.city}</span>{profile.department && <p>#{profile.department}</p>}</div>
              {editingStk ? (
                <div className="profile-duty-area">
                  <div className="profile-duty-editor" role="group" aria-label="STK bilgilerini düzenle">
                    <label className="profile-duty-check">
                      <input
                        type="checkbox"
                        checked={stkMemberDraft}
                        onChange={event => setStkMemberDraft(event.target.checked)}
                        disabled={stkSaving}
                      />
                      STK bünyesinde görevli
                    </label>
                    {stkMemberDraft && (
                      <input
                        type="text"
                        value={stkTitleDraft}
                        onChange={event => setStkTitleDraft(event.target.value)}
                        placeholder="Görev adını yazın"
                        aria-label="STK görev unvanı"
                        maxLength={120}
                        disabled={stkSaving}
                        autoFocus
                      />
                    )}
                    {!stkMemberDraft && (String(profile.stkTitle || '').trim() || stkTitleDraft.trim()) && (
                      <p className="profile-duty-warning">Kaydettiğinizde görev unvanı da silinir.</p>
                    )}
                    <div className="profile-duty-editor-actions">
                      <button type="button" className="primary" disabled={stkSaving} onClick={persistStkInfo}>
                        {stkSaving ? 'Kaydediliyor...' : 'Kaydet'}
                      </button>
                      <button type="button" disabled={stkSaving} onClick={closeStkEditor}>
                        İptal
                      </button>
                      {String(profile.stkTitle || '').trim() && (
                        <button type="button" className="profile-duty-delete" disabled={stkSaving} onClick={deleteStkTitle}>
                          Görevi sil
                        </button>
                      )}
                    </div>
                    {stkError && <p className="profile-duty-error">{stkError}</p>}
                  </div>
                </div>
              ) : (
                <>
                  {profile.isStkMember === true && (String(profile.stkTitle || '').trim() || isAdmin) && (
                    <div className="profile-duty-area">
                      {String(profile.stkTitle || '').trim() ? (
                        <div className="profile-duty-badge">
                          <span aria-hidden="true">🏛</span>
                          <strong>{String(profile.stkTitle).trim()}</strong>
                          {isAdmin && (
                            <button
                              type="button"
                              className="profile-duty-edit"
                              aria-label="STK görev unvanını düzenle"
                              onClick={openStkEditor}
                            >
                              Düzenle
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="profile-duty-add"
                          aria-label="STK görevi ekle"
                          onClick={openStkEditor}
                        >
                          + STK görevi ekle
                        </button>
                      )}
                    </div>
                  )}
                  {isAdmin && profile.isStkMember !== true && (
                    <div className="profile-duty-area">
                      <button
                        type="button"
                        className="profile-duty-add"
                        aria-label="STK görevi tanımla"
                        onClick={openStkEditor}
                      >
                        + STK görevi tanımla
                      </button>
                    </div>
                  )}
                </>
              )}
              <div className="profile-photo-area">{profile.photoUrl ? <img src={profile.photoUrl} alt={profile.name} /> : <div>👤<small>Profil Fotoğrafı</small></div>}</div>
              <div className="profile-id">{profile.volunteerCode}</div>
              <small>Doğum Tarihi</small>
              <div className="profile-birth-value">{profile.birthDate ? `${formatDate(profile.birthDate)} (${profile.age} yaşında)` : `${profile.age} yaşında`}</div>
            </>}
          </section>

          <section className="profile-right-column">
            <div className="profile-score-row"><ScoreCard title="Gönüllülük Puanı" value={profile.scores.volunteering} target={profile.targets?.volunteering ?? 80} color="#00b894" /><ScoreCard title="Katılım Skoru" value={profile.scores.participation} target={profile.targets?.participation ?? 70} color="#049bb8" /></div>
            <div className="profile-small-card"><h3>Son Katıldığı Etkinlik</h3><strong>{profile.lastEvent ? formatDate(profile.lastEvent.date) : '—'}</strong></div>
            <div className="profile-manager-note">
              <div className="profile-note-header">
                <h3>Yönetici Notu</h3>
                {!editingNote && <button type="button" onClick={() => { setNoteDraft(profile.managerNote || ''); setNoteError(''); setEditingNote(true); }}>Düzenle</button>}
              </div>
              {editingNote ? (
                <div className="profile-note-editor">
                  <textarea value={noteDraft} onChange={event => setNoteDraft(event.target.value)} placeholder="Yönetici notunu yazın..." rows="5" />
                  {noteError && <p className="profile-note-error">{noteError}</p>}
                  <div className="profile-note-actions">
                    <button type="button" className="primary" disabled={noteSaving} onClick={() => persistManagerNote(noteDraft.trim() || null)}>{noteSaving ? 'Kaydediliyor...' : 'Kaydet'}</button>
                    <button type="button" disabled={noteSaving} onClick={() => { setNoteDraft(profile.managerNote || ''); setNoteError(''); setEditingNote(false); }}>İptal</button>
                    {profile.managerNote && <button type="button" className="danger" disabled={noteSaving} onClick={deleteManagerNote}>Notu Sil</button>}
                  </div>
                </div>
              ) : <div className="profile-note-content">{profile.managerNote || 'Yönetici notu eklenmemiş.'}</div>}
              {!editingNote && profile.managerNote && profile.managerNoteMeta && (
                <div className="profile-note-meta">
                  {formatDateTime(profile.managerNoteMeta.updatedAt)} · {profile.managerNoteMeta.authorName || 'Yönetici'}
                  {profile.managerNoteMeta.authorRole && ` · ${formatRole(profile.managerNoteMeta.authorRole)}`}
                </div>
              )}
              {!editingNote && noteError && <p className="profile-note-error">{noteError}</p>}
            </div>
          </section>
        </div>
      </main>
    </PageShell>
  );
}

function PageShell({ children }) { return <div className="profile-page"><Sidebar /><div className="profile-page-content"><Navbar />{children}</div></div>; }
function BackButton() { return <button className="profile-back" onClick={() => { window.location.hash = '#volunteers'; }}>← Gönüllü Listesine Dön</button>; }
function formatDate(value) {
  if (!value) return '—';
  const [year, month, day] = String(value).slice(0, 10).split('-');
  if (!year || !month || !day) return String(value);
  return `${day}.${month}.${year}`;
}
function formatDateTime(value) { if (!value) return 'Tarih belirtilmemiş'; const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('tr-TR'); }
function formatRole(role) { return ['yönetici', 'admin'].includes(String(role || '').toLocaleLowerCase('tr-TR')) ? 'Yönetici' : role === 'VOLUNTEER' ? 'Gönüllü' : role; }

function ScoreCard({ title, value, target, color }) {
  return <div className="profile-score-card"><h3>{title}</h3><div className="profile-score-circle" style={{ background: `conic-gradient(${color} ${value * 3.6}deg, #edf1f4 0deg)` }}><div><strong>{value}%</strong></div></div><small>Hedef <b>{target}%</b></small></div>;
}

function DetailPanel({
  section,
  profile,
  onClose,
  editingLanguages,
  languageDraft,
  languageSaving,
  languageError,
  setLanguageError,
  onEditLanguages,
  onCancelLanguages,
  onSaveLanguages,
  onAddLanguage,
  onChangeLanguage,
    onRemoveLanguage,
}) {
  const [languageSearches, setLanguageSearches] = useState({});

  const rows = {
    'Başvurular': [['Başvuru No', profile.volunteerCode], ['Başvuru Tarihi', formatDate(profile.joinedAt)], ['Durum', profile.status]],
    'Eğitim Bilgileri': profile.educations?.length
      ? profile.educations.flatMap((education, index) => [
          [`${index + 1}. Eğitim`, education.level],
          [`${index + 1}. Okul`, education.school],
          [`${index + 1}. Bölüm`, education.department || 'Belirtilmemiş'],
          [`${index + 1}. Tarih`, `${education.startYear || '—'} – ${education.current ? 'Devam ediyor' : education.endYear || '—'}`],
        ])
      : [['Eğitim Düzeyi', profile.education], ['Durum', 'Detaylı eğitim kaydı eklenmemiş']],
    'Etkinlik Katılımı': [['Toplam Katılım', `${profile.summary.eventCount} etkinlik`], ['Katılım Skoru', `%${profile.scores.participation}`], ['Son Etkinlik', profile.lastEvent?.name || 'Henüz yok']],
    'İletişim Bilgileri': [['Telefon', profile.contact.phone || 'Eklenmemiş'], ['E-posta', profile.contact.email || 'Eklenmemiş'], ['Adres', profile.contact.address || profile.city]],
    'Dil Yetkinlikleri': profile.languages?.length
    ? profile.languages.flatMap((item, index) => [
      [`${index + 1}. Dil`, item.language],
      [`${index + 1}. Seviye`, item.level],
    ])
  : [['Dil Yetkinlikleri', 'Henüz dil bilgisi eklenmemiş']],
    'Belgeler': [['Belge Sayısı', profile.summary.documentCount]],
    'Ön Yazı': [['Ön Yazı', profile.coverLetter || 'Ön yazı eklenmemiş']],
    'CV': [['Durum', 'CV eklenmemiş']],
    'Görevler': [['Görev Sayısı', profile.summary.taskCount]],
  }[section] || [];
  
  return (
    <div className="profile-detail">
      <header>
        <h2>{section}</h2>
        <button onClick={onClose}>×</button>
      </header>

      {section === 'Dil Yetkinlikleri' ? (
        <div className="language-editor">
          {!editingLanguages ? (
            <>
              {rows.map(([label, value]) => (
                <div className="profile-detail-row" key={label}>
                  <small>{label}</small>
                  <strong>{value}</strong>
                </div>
              ))}
              <button onClick={onEditLanguages}>Dilleri Düzenle</button>
            </>
          ) : (
            <>
{languageDraft.map((item, index) => (
  <div className="language-editor-row" key={index}>
  
    
    <select
      value={item.language}
      onChange={e => {
        const selectedLanguage = e.target.value;

        if (!selectedLanguage) return;

        if (
          languageDraft.some(
            (other, i) =>
              i !== index &&
              other.language === selectedLanguage
          )
        ) {
          setLanguageError('Bu dili zaten eklediniz.');
          return;
        }

        setLanguageError('');
        onChangeLanguage(index, 'language', selectedLanguage);
      }}
      style={{ width: '212px' }}
    >
      <option value="">Dil seçin</option>
      {languages.map(language => (
        <option key={language} value={language}>
          {language}
        </option>
      ))}
    </select>

    <select
      value={item.level}
      onChange={e =>
        onChangeLanguage(index, 'level', e.target.value)
      }
    >
      <option value="A1">A1 - Başlangıç</option>
      <option value="A2">A2 - Temel</option>
      <option value="B1">B1 - Orta</option>
      <option value="B2">B2 - Orta üstü</option>
      <option value="C1">C1 - İleri</option>
      <option value="C2">C2 - Yetkin</option>
      <option value="Ana dil">Ana dil</option>
    </select>

    <button onClick={() => onRemoveLanguage(index)}>
      Sil
    </button>
  </div>
))}

           

                  
                 

              <button onClick={onAddLanguage}>+ Dil Ekle</button>
              <button onClick={onSaveLanguages} disabled={languageSaving}>
                {languageSaving ? 'Kaydediliyor...' : 'Kaydet'}
              </button>
              <button onClick={onCancelLanguages}>İptal</button>

              {languageError && <p className="language-error">{languageError}</p>}
            </>
          )}
        </div>
      ) : (
        rows.map(([label, value]) => (
          <div className="profile-detail-row" key={label}>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        ))
      )}
    </div>
    ); 
}
