import type UserConfig from '@11ty/eleventy/UserConfig';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { basename } from 'node:path';
import sharp from 'sharp';

const cache = 'node_modules/.cache/gallery';
const width = 640;
const height = 1024;
const quality = 76;

/** Generate a preview once per verified JPG and export only previews used by the page. */
export async function galleryPreview(config: UserConfig, source: string) {
  const name = `${basename(source, '.jpg')}-${width}x${height}q${quality}.webp`;
  const cached = `${cache}/${name}`;
  const path = `assets/gallery/previews/${name}`;
  if (!existsSync(cached)) {
    await mkdir(cache, { recursive: true });
    await sharp(source)
      .resize({ width, height, fit: 'inside', withoutEnlargement: true })
      .webp({ quality })
      .toFile(cached);
  }
  const size = await sharp(cached).metadata();
  config.addPassthroughCopy({ [cached]: path });
  return { path, width: size.width, height: size.height };
}
