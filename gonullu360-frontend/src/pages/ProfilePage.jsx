import React, { useEffect, useState } from 'react';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import { addVolunteerEducation, deleteVolunteerEducation, getStoredUser, getVolunteerProfile, updateVolunteerProfile } from '../services/api';
import { languages } from '../constants/languages';
import './ProfilePage.css';
import './ManagerNote.css';
import LanguageSelect from '../components/LanguageSelect';
import { EditVolunteerProfileDialog } from '../components/VolunteerActionDialogs';

const sectionNames = ['Başvurular', 'Eğitim Bilgileri', 'Etkinlik Katılımı', 'İletişim Bilgileri', 'Dil Yetkinlikleri', 'Belgeler', 'Ön Yazı', 'CV', 'Görevler'];

export default function ProfilePage() {
  const hashId = window.location.hash.match(/^#profile\/(\d+)$/)?.[1];
  const volunteerId = hashId || localStorage.getItem('selectedVolunteerId');
  const [profile, setProfile] = useState(null);
  const [activeSection, setActiveSection] = useState(null);
  const [error, setError] = useState('');
  const [editingLanguages, setEditingLanguages] = useState(false);
  const [languageDraft, setLanguageDraft] = useState([]);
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
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [educationSaving, setEducationSaving] = useState(false);
  const [educationError, setEducationError] = useState('');
  const normalizedRole = String(getStoredUser()?.role || '').trim().toUpperCase();
  const isAdmin = normalizedRole === 'ADMIN' || normalizedRole === 'YÖNETİCİ';
  const isProvinceManager = normalizedRole === 'IL_SORUMLUSU' || normalizedRole === 'İL SORUMLUSU';
  const canEditProfile = isAdmin || isProvinceManager;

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
    const cleanedLanguages = languageDraft.map(item => ({
      language: item.language,
      level: item.level || 'A1',
    }));
    if (cleanedLanguages.some(item => !item.language)) {
      setLanguageError('Lütfen her satır için bir dil seçin.');
      return;
    }
    if (new Set(cleanedLanguages.map(item => item.language)).size !== cleanedLanguages.length) {
      setLanguageError('Aynı dil birden fazla kez eklenemez.');
      return;
    }

    setLanguageSaving(true);
    setLanguageError('');

    try {
      const updatedProfile = await updateVolunteerProfile(volunteerId, {
        languages: cleanedLanguages,
      });

      setProfile(updatedProfile);
      setLanguageDraft(updatedProfile.languages || []);
      setEditingLanguages(false);
    } catch (requestError) {
      const serverError = requestError.response?.data?.error;
      setLanguageError(
        requestError.response?.status === 401
          ? 'Dil bilgilerini kaydetmek için yönetici oturumu gerekiyor.'
          : (typeof serverError === 'string' ? serverError : serverError?.message) || 'Dil bilgileri kaydedilemedi.'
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
  const persistEducation = async (payload) => {
    if (!isAdmin) return false;
    setEducationSaving(true);
    setEducationError('');
    try {
      await addVolunteerEducation(volunteerId, payload);
      const refreshed = await getVolunteerProfile(volunteerId);
      setProfile(refreshed);
      return true;
    } catch (requestError) {
      setEducationError(requestError.response?.status === 401 || requestError.response?.status === 403
        ? 'Eğitim eklemek için yönetici yetkisi gerekiyor.'
        : requestError.response?.data?.error || 'Eğitim kaydı eklenemedi.');
      return false;
    } finally {
      setEducationSaving(false);
    }
  };

  const removeEducation = async (educationId) => {
    if (!isAdmin) return;
    if (!window.confirm('Bu eğitim kaydını silmek istediğinize emin misiniz?')) return;
    setEducationSaving(true);
    setEducationError('');
    try {
      await deleteVolunteerEducation(volunteerId, educationId);
      const refreshed = await getVolunteerProfile(volunteerId);
      setProfile(refreshed);
    } catch (requestError) {
      setEducationError(requestError.response?.status === 401 || requestError.response?.status === 403
        ? 'Eğitim silmek için yönetici yetkisi gerekiyor.'
        : requestError.response?.data?.error || 'Eğitim kaydı silinemedi.');
    } finally {
      setEducationSaving(false);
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

  const totalAttendanceHours = Number(profile.totalAttendanceHours ?? profile.summary?.totalAttendanceHours ?? 0);
  const interests = Array.isArray(profile.interests) ? profile.interests : [];
  const scores = profile.scores || {};

  const openSection = (name) => {
    setActiveSection(name);
    // Mobilde bölüm detayı kişi bilgisinin yerine gelir; kullanıcıyı detayın başına kaydır.
    if (window.matchMedia?.('(max-width: 760px)')?.matches) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <PageShell>
      <main className="profile-main">
        <div className="profile-toolbar">
          <div className="profile-status"><span className={profile.active ? '' : 'passive'} />{profile.status}</div>

          <div className="profile-toolbar-actions">
            {canEditProfile && (
              <button type="button" className="profile-edit-button" onClick={() => setEditProfileOpen(true)}>
                Profili Düzenle
              </button>
            )}
            <BackButton />
          </div>
        </div>
        <div className="profile-layout">
          <section className="profile-left-column">
            <div className="profile-section-buttons">
              {sectionNames.map(name => <button key={name} type="button" aria-pressed={activeSection === name} className={activeSection === name ? 'active' : ''} onClick={() => openSection(name)}>{name}</button>)}
            </div>
            <h3>Son Katıldığı Etkinlik</h3>
            <div className="profile-event-box">{profile.lastEvent ? <><span>#E{profile.lastEvent.id}</span>{profile.lastEvent.name}</> : 'Henüz etkinlik katılımı yok'}</div>
            <h3>İlgi Alanları</h3>
            <div className="profile-interests">{interests.length ? interests.map(item => <span key={item}>{item}</span>) : <small>İlgi alanı eklenmemiş</small>}</div>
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
    canEditProfile={canEditProfile}
    isAdmin={isAdmin}
    onAddEducation={persistEducation}
    onDeleteEducation={removeEducation}
    educationSaving={educationSaving}
    educationError={educationError}
    setEducationError={setEducationError}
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
                  {!isAdmin && profile.isStkMember === true && !String(profile.stkTitle || '').trim() && (
                    <div className="profile-duty-area">
                      <span className="profile-stk-status is-member">STK Üyesi</span>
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
              <div className="profile-summary-grid">
                <div><small>Telefon</small><strong>{profile.contact?.phone || 'Eklenmemiş'}</strong></div>
                <div><small>E-posta</small><strong>{profile.contact?.email || 'Eklenmemiş'}</strong></div>
                <div><small>Eğitim</small><strong>{profile.education || '—'}</strong></div>
                <div><small>Bölüm</small><strong>{profile.department || 'Belirtilmemiş'}</strong></div>
                <div><small>İl</small><strong>{profile.provinceName || profile.city || '—'}</strong></div>
                <div><small>Toplam Katılım Saati</small><strong>{totalAttendanceHours} saat</strong></div>
              </div>
            </>}
          </section>

          <section className="profile-right-column">
            <div className="profile-score-row"><ScoreCard title="Gönüllülük Puanı" value={scores.volunteering ?? 0} target={profile.targets?.volunteering ?? 80} color="var(--g360-accent)" /><ScoreCard title="Katılım Skoru" value={scores.participation ?? 0} target={profile.targets?.participation ?? 70} color="var(--g360-score-blue)" /></div>
            <div className="profile-stats-row">
              <div className="profile-small-card"><h3>Katıldığı Etkinlik</h3><strong>{profile.summary?.eventCount ?? profile.events?.length ?? 0}</strong></div>
              <div className="profile-small-card"><h3>Toplam Katılım Saati</h3><strong>{totalAttendanceHours} saat</strong></div>
            </div>
            <div className="profile-small-card"><h3>Son Katıldığı Etkinlik</h3><strong>{profile.lastEvent ? formatDate(profile.lastEvent.date) : '—'}</strong></div>
            <div className="profile-manager-note">
              <div className="profile-note-header">
                <h3>Yönetici Notu</h3>
                {!editingNote && canEditProfile && <button type="button" onClick={() => { setNoteDraft(profile.managerNote || ''); setNoteError(''); setEditingNote(true); }}>Düzenle</button>}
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

        {editProfileOpen && (
          <EditVolunteerProfileDialog
            volunteerId={volunteerId}
            profile={profile}
            isProvinceManager={isProvinceManager}
            onClose={() => setEditProfileOpen(false)}
            onSaved={(updated) => {
              setProfile(updated);
              setNoteDraft(updated.managerNote || '');
              setStkTitleDraft(updated.stkTitle || '');
              setEditProfileOpen(false);
            }}
          />
        )}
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
function formatRole(role) {
  const normalized = String(role || '').toLocaleUpperCase('tr-TR');
  if (['YÖNETİCİ', 'ADMIN'].includes(normalized)) return 'Yönetici';
  if (normalized === 'IL_SORUMLUSU') return 'İl Sorumlusu';
  return normalized === 'VOLUNTEER' ? 'Gönüllü' : role;
}

function ScoreCard({ title, value, target, color }) {
  return <div className="profile-score-card"><h3>{title}</h3><div className="profile-score-circle" style={{ background: `conic-gradient(${color} ${value * 3.6}deg, var(--g360-score-track) 0deg)` }}><div><strong>{value}%</strong></div></div><small>Hedef <b>{target}%</b></small></div>;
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
  canEditProfile = false,
  isAdmin = false,
  onAddEducation,
  onDeleteEducation,
  educationSaving = false,
  educationError = '',
  setEducationError,
}) {
  const [languageSearches, setLanguageSearches] = useState({});

  const rows = {
    'Başvurular': [['Gönüllü Kodu', profile.volunteerCode], ['Kayıt Tarihi', formatDate(profile.joinedAt)], ['Durum', profile.status]],
    'Eğitim Bilgileri': profile.educations?.length
      ? profile.educations.flatMap((education, index) => [
          [`${index + 1}. Eğitim`, education.level],
          [`${index + 1}. Okul`, education.school],
          [`${index + 1}. Bölüm`, education.department || 'Belirtilmemiş'],
          [`${index + 1}. Tarih`, `${education.startYear || '—'} – ${education.current ? 'Devam ediyor' : education.endYear || '—'}`],
        ])
      : [['Eğitim Düzeyi', profile.education], ['Durum', 'Detaylı eğitim kaydı eklenmemiş']],
    'Etkinlik Katılımı': [
      ['Toplam Katılım', `${profile.summary?.eventCount ?? profile.events?.length ?? 0} etkinlik`],
      ['Toplam Katılım Saati', `${Number(profile.totalAttendanceHours ?? profile.summary?.totalAttendanceHours ?? 0)} saat`],
      ['Katılım Skoru', `%${profile.scores?.participation ?? 0}`],
      ['Son Etkinlik', profile.lastEvent?.name || 'Henüz yok'],
      ...(profile.events || []).flatMap((event, index) => [
        [`${index + 1}. Etkinlik`, event.name],
        [`${index + 1}. Tarih`, formatDate(event.date)],
        [`${index + 1}. Durum`, event.completed ? 'Tamamlandı' : 'Planlandı'],
        [`${index + 1}. Saat`, event.attendanceHours !== null && event.attendanceHours !== undefined ? `${event.attendanceHours} saat` : 'Belirtilmemiş'],
      ]),
    ],
    'İletişim Bilgileri': [['Telefon', profile.contact.phone || 'Eklenmemiş'], ['E-posta', profile.contact.email || 'Eklenmemiş'], ['Adres', profile.contact.address || profile.city]],
    'Dil Yetkinlikleri': profile.languages?.length
    ? profile.languages.flatMap((item, index) => [
      [`${index + 1}. Dil`, item.language],
      [`${index + 1}. Seviye`, item.level],
    ])
  : [['Dil Yetkinlikleri', 'Henüz dil bilgisi eklenmemiş']],
    'Belgeler': [['Belgeler', 'Gönüllü belge kaydı bulunmuyor']],
    'Ön Yazı': [['Ön Yazı', profile.coverLetter || 'Ön yazı eklenmemiş']],
    'CV': [['Durum', 'CV eklenmemiş']],
    'Görevler': [['Görevler', 'Gönüllü görev kaydı bulunmuyor']],
  }[section] || [];
  
  return (
    <div className="profile-detail">
      <header>
        <h2>{section}</h2>
        <button type="button" aria-label={`${section} panelini kapat`} onClick={onClose}>×</button>
      </header>

      {section === 'Eğitim Bilgileri' ? (
        <EducationPanel
          profile={profile}
          isAdmin={isAdmin}
          onAdd={onAddEducation}
          onDelete={onDeleteEducation}
          saving={educationSaving}
          error={educationError}
          setError={setEducationError}
        />
      ) : section === 'Dil Yetkinlikleri' ? (
        <div className="language-editor">
          {!editingLanguages ? (
            <>
              {rows.map(([label, value]) => (
                <div className="profile-detail-row" key={label}>
                  <small>{label}</small>
                  <strong>{value}</strong>
                </div>
              ))}
              {canEditProfile && (
                <div className="language-editor-actions">
                  <button type="button" className="primary" onClick={onEditLanguages}>Dilleri Düzenle</button>
                </div>
              )}
            </>
          ) : (
            <>
              {languageDraft.length === 0 && (
                <p className="language-editor-empty">Henüz dil bilgisi eklenmemiş. Yeni dil eklemek için “+ Dil Ekle” butonunu kullanın.</p>
              )}
              {languageDraft.map((item, index) => (
                <div className="language-editor-row" key={index}>
                  <LanguageSelect
                    languages={languages}
                    value={item.language}
                    search={languageSearches[index] || ''}
                    onSearchChange={value => setLanguageSearches(current => ({ ...current, [index]: value }))}
                    onSelect={selectedLanguage => {
                      if (!selectedLanguage) return;
                      if (languageDraft.some((other, i) => i !== index && other.language === selectedLanguage)) {
                        setLanguageError('Bu dili zaten eklediniz.');
                        return;
                      }
                      setLanguageError('');
                      onChangeLanguage(index, 'language', selectedLanguage);
                      setLanguageSearches(current => ({ ...current, [index]: '' }));
                    }}
                  />
                  <select
                    className="language-level-select"
                    aria-label={`${index + 1}. dil seviyesi`}
                    value={item.level}
                    onChange={event => onChangeLanguage(index, 'level', event.target.value)}
                  >
                    <option value="A1">A1 - Başlangıç</option>
                    <option value="A2">A2 - Temel</option>
                    <option value="B1">B1 - Orta</option>
                    <option value="B2">B2 - Orta üstü</option>
                    <option value="C1">C1 - İleri</option>
                    <option value="C2">C2 - Yetkin</option>
                    <option value="Ana dil">Ana dil</option>
                  </select>
                  <button
                    type="button"
                    className="language-remove-button"
                    aria-label={`${index + 1}. dili kaldır`}
                    onClick={() => onRemoveLanguage(index)}
                  >
                    Sil
                  </button>
                </div>
              ))}
              {languageError && <p className="language-error" role="alert">{languageError}</p>}
              <div className="language-editor-actions">
                <button type="button" onClick={onAddLanguage}>+ Dil Ekle</button>
                <button type="button" className="primary" onClick={onSaveLanguages} disabled={languageSaving}>
                  {languageSaving ? 'Kaydediliyor...' : 'Kaydet'}
                </button>
                <button type="button" onClick={onCancelLanguages} disabled={languageSaving}>İptal</button>
              </div>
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


function EducationPanel({ profile, isAdmin, onAdd, onDelete, saving, error, setError }) {
  const [draft, setDraft] = useState({
    level: 'Lisans',
    school: '',
    department: '',
    startYear: '',
    endYear: '',
    current: false,
  });

  const change = (field) => (event) => setDraft((current) => ({
    ...current,
    [field]: event.target.type === 'checkbox' ? event.target.checked : event.target.value,
  }));

  const submit = async () => {
    if (!draft.school.trim()) {
      setError('Okul adı zorunludur.');
      return;
    }
    const ok = await onAdd({
      level: draft.level,
      school: draft.school.trim(),
      department: draft.department.trim() || null,
      startYear: draft.startYear ? Number(draft.startYear) : null,
      endYear: draft.current ? null : (draft.endYear ? Number(draft.endYear) : null),
      current: Boolean(draft.current),
    });
    if (ok) {
      setDraft({ level: 'Lisans', school: '', department: '', startYear: '', endYear: '', current: false });
    }
  };

  return (
    <div className="education-panel">
      {profile.educations?.length ? profile.educations.map((education) => (
        <div className="profile-detail-row education-record" key={education.id || `${education.school}-${education.level}`}>
          <small>{education.level}</small>
          <strong>{education.school}</strong>
          <span>{education.department || 'Bölüm belirtilmemiş'}</span>
          <span>{education.startYear || '—'} – {education.current ? 'Devam ediyor' : education.endYear || '—'}</span>
          {isAdmin && (
            <button
              type="button"
              className="education-delete-button"
              disabled={saving}
              onClick={() => onDelete(education.id)}
              aria-label={`${education.school} eğitimini sil`}
            >
              Sil
            </button>
          )}
        </div>
      )) : (
        <>
          <div className="profile-detail-row"><small>Eğitim Düzeyi</small><strong>{profile.education}</strong></div>
          <div className="profile-detail-row"><small>Durum</small><strong>Detaylı eğitim kaydı eklenmemiş</strong></div>
        </>
      )}

      {isAdmin && (
        <div className="education-add-form">
          <h3>Yeni Eğitim Ekle</h3>
          <label>Eğitim Düzeyi
            <select value={draft.level} onChange={change('level')}>
              {['Lise', 'Ön Lisans', 'Lisans', 'Yüksek Lisans'].map((level) => <option key={level} value={level}>{level}</option>)}
            </select>
          </label>
          <label>Okul
            <input value={draft.school} onChange={change('school')} placeholder="Okul / üniversite" />
          </label>
          <label>Bölüm
            <input value={draft.department} onChange={change('department')} />
          </label>
          <div className="education-year-row">
            <label>Başlangıç Yılı
              <input type="number" value={draft.startYear} onChange={change('startYear')} min="1950" max="2100" />
            </label>
            <label>Bitiş Yılı
              <input type="number" value={draft.endYear} onChange={change('endYear')} min="1950" max="2100" disabled={draft.current} />
            </label>
          </div>
          <label className="education-current-check">
            <input type="checkbox" checked={draft.current} onChange={change('current')} /> Devam ediyor
          </label>
          <button type="button" className="education-add-button" disabled={saving} onClick={submit}>
            {saving ? 'Ekleniyor…' : 'Eğitim Ekle'}
          </button>
        </div>
      )}
      {error && <p className="profile-note-error">{error}</p>}
    </div>
  );
}
