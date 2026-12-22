// Shapes of the files written by scripts/library/fetch-books.mjs

export interface TocEntry {
  level: number;
  id: string;
  text: string;
}

export interface BookInfo {
  slug: string;
  gutenberg: number;
  title: string;
  translator?: string;
  author?: string;
  year: number;
  source: string;
  /** _id of the matching `inspiration` document in Sanity, if it is one */
  inspiration?: string;
}

export interface BookMeta extends BookInfo {
  toc: TocEntry[];
}

export const bookFile = (slug: string, file: string) => `/library/${slug}/${file}`;

export const epubUrl = (book: BookInfo) => `https://www.gutenberg.org/ebooks/${book.gutenberg}.epub3.images`;

export const byline = (book: BookInfo) =>
  [book.author && `by ${book.author}`, book.translator && `translated by ${book.translator}`].filter(Boolean).join(', ');
