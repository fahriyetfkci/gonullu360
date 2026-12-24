import { getEventDetails, scopeLabel } from './eventDetails';

/** Etkinlik penceresinin üst kısmı: sunucudaki bilgiler ve önizlemede tarayıcıda saklanan ek bilgiler. */
export default function EventDetailsView({ event }) {
  const details = getEventDetails(event.id);
  const facts = [
    ['Tür', details?.category],
    ['Mekân', event.type === 'ONLINE' ? 'Online' : event.address],
    ['Kontenjan', event.capacity ? `${event.capacity} kişi` : null],
    ['Katılım kapsamı', scopeLabel(details?.scope)],
    ['İletişim', event.contactInfo],
  ].filter(([, value]) => value);

  return <div className="cev-details">
    {facts.length > 0 && <dl className="cev-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}

    {event.description && <section><h5>Etkinlik amacı</h5><p>{event.description}</p></section>}
    {details?.program && <section><h5>Program akışı</h5><p>{details.program}</p></section>}

    {details?.speakers?.length > 0 && <section><h5>Konuk konuşmacılar</h5>
      <ul className="cev-list">{details.speakers.map((speaker, index) => <li key={index}>
        <strong>{speaker.name}</strong>{[speaker.title, speaker.organization].filter(Boolean).length > 0 && <small>{[speaker.title, speaker.organization].filter(Boolean).join(', ')}</small>}
      </li>)}</ul>
    </section>}

    {(details?.services?.length > 0 || details?.purchases?.length > 0) && <section><h5>Ek talepler</h5>
      {details.services?.length > 0 && <div className="cev-chips">{details.services.map(service => <span key={service}>{service}</span>)}</div>}
      {details.purchases?.length > 0 && <p className="cev-details__sub">Satın alma</p>}
      {details.purchases?.length > 0 && <ul className="cev-list">{details.purchases.map((purchase, index) => <li key={index}>
        <strong>{purchase.item}</strong><span className="cev-list__qty">{purchase.quantity} {purchase.unit}</span>
        {purchase.note && <small>{purchase.note}</small>}
      </li>)}</ul>}
    </section>}

    {details && <p className="cev-details__note">Tür, program akışı, kapsam, konuşmacılar ve talepler önizleme modunda bu tarayıcıda saklanır.</p>}
  </div>;
}
