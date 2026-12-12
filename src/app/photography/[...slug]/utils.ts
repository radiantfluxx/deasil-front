// URL helpers for Sanity images and SmugMug source URLs; initialises the shared Sanity image builder.

import imageUrlBuilder from "@sanity/image-url";
import type { SanityImageSource } from "@sanity/image-url";
import { client } from "../../sanity-client";
import type { FolderItem, Photograph, PhotoData } from "./types";

export const builder = imageUrlBuilder(client);

/** GROQ projection for a photograph in a grid or lightbox. */
export const PHOTO_FIELDS = `
  _id,
  title,
  "slug": coalesce(slug.current, slug),
  image { ..., asset-> { url, metadata { dimensions } } },
  sourceUrl,
  width,
  height,
  "dimensions": image.asset->metadata.dimensions,
  shutterSpeed,
  aperture,
  focalLength,
  cameraBody,
  cameraLens,
  captureDateTime,
  caption,
  "species": species[]->{ title, "slug": slug.current, scientificName, matchStatus },
  "location": location->{ title, "slug": slug.current }
`;

/** GROQ projection for a folder or album shown as a tile inside a folder. */
export const FOLDER_ITEM_FIELDS = `
  _id,
  _type,
  title,
  "slug": coalesce(slug.current, slug),
  "photoCount": count(photographs),
  "coverImage": coalesce(photographs[0]->image, (children[]->photographs[0]->image)[defined(@)][0]),
  "coverSourceUrl": coalesce(photographs[0]->sourceUrl, (children[]->photographs[0]->sourceUrl)[defined(@)][0]),
  "coverDimensions": coalesce(photographs[0]->image.asset->metadata.dimensions, (children[]->photographs[0]->image.asset->metadata.dimensions)[defined(@)][0]),
  "childCount": count(children),
  "total": coalesce(count(photographs), 0) + coalesce(count(children[]->photographs[]), 0),
  "previews": coalesce(photographs[1...7]->{ image, sourceUrl }, (children[]->photographs[0]->{ image, sourceUrl })[1...7])
`;

/** A photo's own page. Photo slugs are unique, so it needs no album in front. */
export function photoPath(photo: { slug: string | null }): string {
  return photo.slug ? `/photography/${photo.slug}` : "/photography";
}

export function urlFor(source: SanityImageSource, width: number): string {
  return builder.image(source).width(width).url();
}

export function smugmugResize(url: string, size: string): string {
  return url.replace(
    /\/([A-Z][A-Z0-9]*)\/([^/]+)-([A-Z][A-Z0-9]*)(\.[a-zA-Z]+)$/,
    `/${size}/$2-${size}$4`
  );
}

export function getCoverUrl(item: FolderItem): string | null {
  if (item.coverImage) return builder.image(item.coverImage).width(600).url();
  if (item.coverSourceUrl) return smugmugResize(item.coverSourceUrl, "L");
  return null;
}

export function getThumbnailUrl(photo: Photograph): string {
  if (photo.image) return urlFor(photo.image, 600);
  if (photo.sourceUrl) return smugmugResize(photo.sourceUrl, "L");
  return "";
}

export function getFullUrl(photo: Photograph): string {
  if (photo.image) return urlFor(photo.image, 1600);
  if (photo.sourceUrl) return smugmugResize(photo.sourceUrl, "X2");
  return "";
}

export function getPhotoDetailUrl(photo: PhotoData, width: number): string {
  if (photo.image) return urlFor(photo.image, width);
  if (photo.sourceUrl) return smugmugResize(photo.sourceUrl, "X2");
  return "";
}
