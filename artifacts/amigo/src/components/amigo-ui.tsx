import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'wouter';
import { ArrowUpRight, MapPin, Users } from 'lucide-react';
import type { Event, Person, Clan, Plan } from '@workspace/api-client-react';

type AvatarPerson = {
  id?: string | number;
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  userName?: string | null;
  avatarUrl?: string | null;
  profileImageUrl?: string | null;
  location?: string | null;
  distance?: string | null;
  bio?: string | null;
  match?: number;
  interests?: string[];
};

export function Avatar({ person, size = 'md' }: { person: AvatarPerson; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const imageUrl = [person.avatarUrl, person.profileImageUrl]
    .find((url) => typeof url === 'string' && url.trim().length > 0)
    ?.trim();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  const fullName = `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim();
  const name = person.name?.trim() || fullName || person.userName?.trim() || 'Member';
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'A';

  return imageUrl && !imgFailed ? (
    <img
      className={`avatar avatar-${size}`}
      src={imageUrl}
      alt={name}
      onError={() => setImgFailed(true)}
    />
  ) : (
    <span className={`avatar avatar-${size} avatar-fallback`} aria-label={name}>
      {initials}
    </span>
  );
}

export function PageTitle({ action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  if (!action) return null;
  return <header className="page-title fade-up"><div />{action}</header>;
}

export function SectionHeading({ title, href, link = 'See all' }: { title: string; href?: string; link?: string }) {
  return <div className="section-heading"><h2 className="display">{title}</h2>{href && <Link href={href} className="text-link" data-testid={`link-${title.toLowerCase().replaceAll(' ', '-')}`}>{link}<ArrowUpRight size={15}/></Link>}</div>;
}

export function EventCard({ event, feature = false }: { event: Event; feature?: boolean }) {
  const startsAt = new Date(event.startsAt);
  const readableDate = Number.isNaN(startsAt.getTime())
    ? 'Date TBD'
    : startsAt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

  return <Link href={`/events/${event.id}`} className={`event-card ${feature ? 'event-feature' : ''}`} data-testid={`card-event-${event.id}`}>
    <div className="event-image-wrap">
      <img src={event.imageUrl || 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=900&q=80'} alt="" className="event-image"/>
      {event.lookingForCompany > 0 && <span className="image-badge">{event.lookingForCompany} looking for company</span>}
    </div>
    <div className="event-meta"><span>{event.category}</span><span>{readableDate}</span></div>
    <h3>{event.title}</h3>
    <p className="subtle"><MapPin size={14}/>{event.location}</p>
    <span className="subtle">{event.attendeeCount} going</span>
  </Link>;
}

export function PersonCard({ person, action }: { person: Person; action?: React.ReactNode }) {
  const rec = person as unknown as Record<string, unknown>;
  const userName =
    (typeof rec.userName === "string" && rec.userName) ||
    (typeof rec.username === "string" && rec.username) ||
    "";
  const displayName =
    person.name ||
    `${typeof rec.firstName === "string" ? rec.firstName : ""} ${typeof rec.lastName === "string" ? rec.lastName : ""}`.trim() ||
    userName ||
    "Amigo";
  const locationText =
    person.location || (typeof rec.city === "string" ? rec.city : "");
  const distanceText = person.distance || "";
  const subtitle = [locationText, distanceText].filter(Boolean).join(" · ");
  const hasMatch =
    typeof person.match === "number" &&
    Number.isFinite(person.match) &&
    person.match > 0;
  const profileSlug = userName || String(person.id);

  return <article className="person-card" data-testid={`card-person-${person.id}`}>
    <Link href={`/profile/${encodeURIComponent(profileSlug)}`} className="person-link"><Avatar person={{ ...person, name: displayName }}/><div className="person-copy"><strong>{displayName}</strong>{subtitle && <span>{subtitle}</span>}</div>{hasMatch && <span className="match-pill">{person.match}% match</span>}</Link>
    <p className="person-bio">{person.bio}</p><div className="tag-row">{person.interests?.slice(0, 3).map((interest) => <span className="tag" key={interest}>{interest}</span>)}</div>
    {action && <div className="person-actions">{action}</div>}
  </article>;
}

export function ClanCard({ clan }: { clan: Clan }) {
  return <Link href={`/clans/${clan.id}`} className="clan-card" data-testid={`card-clan-${clan.id}`}><img src={clan.coverUrl} alt="" /><div className="clan-copy"><span className="eyebrow">{clan.category}</span><h3>{clan.name}</h3><p>{clan.description}</p><span className="subtle"><Users size={14}/>{clan.membersCount} members</span></div></Link>;
}

export function PlanRow({ plan, action }: { plan: Plan; action?: React.ReactNode }) {
  return <div className="plan-row"><div className="plan-date"><strong>{new Date(plan.startsAt).toLocaleDateString(undefined, { day: '2-digit' })}</strong><span>{new Date(plan.startsAt).toLocaleDateString(undefined, { month: 'short' })}</span></div><div className="plan-info"><strong>{plan.title}</strong><span>{plan.location} · {plan.peopleCount}/{plan.maxPeople} going</span></div>{action}</div>;
}

export function LoadingRows({ count = 3 }: { count?: number }) {
  return <div className="skeleton-list" aria-label="Loading"><span/><span/><span/></div>;
}

export function EmptyState({ title, text, href, cta }: { title: string; text: string; href?: string; cta?: string }) {
  return <div className="empty-state"><div className="empty-mark">a.</div><h3>{title}</h3><p>{text}</p>{href && <Link className="button button-dark" href={href}>{cta || 'Explore'}</Link>}</div>;
}

export function ErrorState({ retry }: { retry: () => void }) {
  return <div className="error-state"><strong>That didn't load.</strong><span>Give it another try in a moment.</span><button className="button button-light" onClick={retry} data-testid="button-retry">Try again</button></div>;
}

export function Button({ children, variant = 'dark', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'dark' | 'light' | 'coral' }) {
  return <button className={`button button-${variant}`} {...props}>{children}</button>;
}
