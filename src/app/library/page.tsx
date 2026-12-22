// The books from the inspirations list, then other Project Gutenberg texts. Inspirations come
// from Sanity (tagged "book"); one with a matching entry in scripts/library/books.json can be
// read here or downloaded, and any other is a recommended reading that links out.

"use client";

import * as React from 'react';
import Link from 'next/link';
import { client } from '../sanity-client';
import { byline, epubUrl, type BookInfo } from './types';

interface Inspiration {
  _id: string;
  title: string;
  creator: string | null;
  year: number | null;
  url: string | null;
  note: string | null;
}

const QUERY = `
  *[_type == "inspiration" && defined(title) && "book" in tags] | order(year asc, title asc) {
    _id, title, creator, year, url, note
  }
`;

const linkStyle = { color: 'var(--primary)', textDecoration: 'underline' };

// Open Library lists editions to borrow or buy
const findCopyUrl = ({ title, creator }: Inspiration) =>
  `https://openlibrary.org/search?${new URLSearchParams({ title, ...(creator && { author: creator }) })}`;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ width: '100%', maxWidth: 520, marginBottom: '2.5rem' }}>
      <h2 style={{ fontSize: '1.1em', opacity: 0.65, padding: '0 1rem', marginBottom: '0.5rem' }}>{title}</h2>
      {children}
    </section>
  );
}

function Entry({ title, href, details, note, children }: {
  title: string;
  href?: string;
  details: string;
  note?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div style={{ padding: '0.75rem 1rem' }}>
      <div style={{ fontWeight: 600, fontSize: '1.3em' }}>
        {href ? <Link href={href} style={{ textDecoration: 'none', color: 'inherit' }}>{title}</Link> : title}
      </div>
      <div style={{ opacity: 0.65, marginTop: 2 }}>{details}</div>
      {note && <p style={{ margin: '0.5rem 0 0', whiteSpace: 'pre-line' }}>{note}</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 1rem', marginTop: 6 }}>{children}</div>
    </div>
  );
}

function BookEntry({ book, title = book.title, note }: { book: BookInfo; title?: string; note?: string | null }) {
  const href = `/library/${book.slug}`;
  return (
    <Entry title={title} href={href} details={`${byline(book)} · ${book.year}`} note={note}>
      <Link href={href} style={linkStyle}>Read here</Link>
      <a href={epubUrl(book)} style={linkStyle} aria-label={`Download ${title} as EPUB`}>Download EPUB</a>
      <a href={book.source} target="_blank" rel="noreferrer" style={linkStyle}>Project Gutenberg</a>
    </Entry>
  );
}

function RecommendedEntry({ item }: { item: Inspiration }) {
  const details = [item.creator && `by ${item.creator}`, item.year].filter(Boolean).join(' · ');
  return (
    <Entry title={item.title} details={details} note={item.note}>
      <a href={findCopyUrl(item)} target="_blank" rel="noreferrer" style={linkStyle}>Find a copy</a>
      {item.url && <a href={item.url} target="_blank" rel="noreferrer" style={linkStyle}>About this book</a>}
    </Entry>
  );
}

export default function LibraryPage() {
  const [books, setBooks] = React.useState<BookInfo[] | null>(null);
  const [inspirations, setInspirations] = React.useState<Inspiration[] | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    document.title = 'Library · Deasil';
    // Either list is still worth showing without the other
    const load = <T,>(request: Promise<T[]>, set: (list: T[]) => void) =>
      request.then(set).catch(() => { set([]); setFailed(true); });
    load<BookInfo>(fetch('/library/index.json').then(r => (r.ok ? r.json() : Promise.reject())), setBooks);
    load(client.fetch<Inspiration[]>(QUERY), setInspirations);
  }, []);

  const ready = books && inspirations;
  const bookFor = (item: Inspiration) => books?.find(b => b.inspiration === item._id);
  const readable = ready ? inspirations.filter(bookFor) : [];
  const recommended = ready ? inspirations.filter(i => !bookFor(i)) : [];
  const others = ready ? books.filter(b => !readable.some(i => i._id === b.inspiration)) : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '2rem 1rem' }}>
      <h1 style={{ marginBottom: '0.5rem' }}>Library</h1>
      <p style={{ opacity: 0.65, marginBottom: '2rem', textAlign: 'center', maxWidth: 480 }}>
        Books from the <Link href="/inspirations#tags=book" style={linkStyle}>inspirations</Link>, with free
        editions from Project Gutenberg where there is one, and more myths, sagas and epics beside them.
      </p>
      {failed && <p style={{ opacity: 0.65, marginBottom: '2rem' }}>Part of the library couldn&apos;t be loaded.</p>}
      {readable.length > 0 && (
        <Section title="From the inspirations">
          {readable.map(item => <BookEntry key={item._id} book={bookFor(item)!} title={item.title} note={item.note} />)}
        </Section>
      )}
      {recommended.length > 0 && (
        <Section title="Recommended reading">
          {recommended.map(item => <RecommendedEntry key={item._id} item={item} />)}
        </Section>
      )}
      {others.length > 0 && (
        <Section title="Myths, sagas and epics">
          {others.map(book => <BookEntry key={book.slug} book={book} />)}
        </Section>
      )}
    </div>
  );
}
