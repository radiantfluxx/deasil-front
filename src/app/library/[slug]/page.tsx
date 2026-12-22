"use client";

import * as React from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Box, Typography } from '@mui/material';
import BookContents from './BookContents';
import { bookFile, byline, epubUrl, type BookMeta } from '../types';
import '../library.css';

const BOOKS = '/inspirations#tags=book';

interface Book {
  meta: BookMeta;
  html: string;
  css: string;
}

const positionKey = (slug: string) => `library:position:${slug}`;

export default function BookPage() {
  const slug = useParams().slug as string;
  const [book, setBook] = React.useState<Book | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    if (!slug) return;
    const text = (file: string) => fetch(bookFile(slug, file)).then(r => (r.ok ? r.text() : Promise.reject()));
    Promise.all([text('meta.json'), text('content.html'), text('style.css')])
      .then(([meta, html, css]) => setBook({ meta: JSON.parse(meta), html, css }))
      .catch(() => setFailed(true));
  }, [slug]);

  React.useEffect(() => {
    if (book) document.title = `${book.meta.title} · Deasil`;
  }, [book]);

  // Return to the anchor in the URL, or else to where the reader left off
  React.useEffect(() => {
    if (!book) return;
    const hash = decodeURIComponent(window.location.hash.slice(1));
    requestAnimationFrame(() => {
      if (hash) {
        document.getElementById(hash)?.scrollIntoView();
        return;
      }
      try {
        const saved = Number(localStorage.getItem(positionKey(slug)));
        if (saved > 0) window.scrollTo(0, saved);
      } catch { /* storage unavailable */ }
    });

    let timer: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try { localStorage.setItem(positionKey(slug), String(Math.round(window.scrollY))); } catch { /* ignore */ }
      }, 300);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    };
  }, [book, slug]);

  if (failed) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Typography sx={{ mb: 2 }}>This book couldn&apos;t be loaded.</Typography>
        <Link href={BOOKS}>Back to the books</Link>
      </Box>
    );
  }
  if (!book) return <Box sx={{ p: 4, textAlign: 'center', opacity: 0.65 }}>Loading…</Box>;

  const { meta } = book;

  return (
    <Box sx={{ px: { xs: 2, md: 4 }, py: { xs: 10, sm: 4 } }}>
      <BookContents toc={meta.toc} />
      <Box sx={{ maxWidth: 760, mx: 'auto' }}>
        <Box sx={{ mb: 4, pb: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <Link href={BOOKS} style={{ opacity: 0.65 }}>← Books</Link>
          </Typography>
          <Typography variant="h4" component="h1">{meta.title}</Typography>
          <Typography color="text.secondary">
            {byline(meta)} · {meta.year}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Text from{' '}
            <a href={meta.source} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>
              Project Gutenberg eBook #{meta.gutenberg}
            </a>
            {' · '}
            <a href={epubUrl(meta)} style={{ textDecoration: 'underline' }}>Download EPUB</a>
          </Typography>
        </Box>
        <style>{book.css}</style>
        <div className="gutenberg-book" dangerouslySetInnerHTML={{ __html: book.html }} />
      </Box>
    </Box>
  );
}
