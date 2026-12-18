/** Shuffle once per visit so resizing and opening a photo preserve the current order. */
function shufflePhotos(items: HTMLElement[]) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}

/** Arrange the shuffled items before the browser starts loading nearby previews. */
function initGallery(gallery: HTMLElement) {
  const items = Array.from(gallery.querySelectorAll<HTMLElement>('.gallery-item'));
  if (gallery.dataset.shuffle === 'true') shufflePhotos(items);
  // One unit of column width. Read the declared dimensions before any image is loaded.
  const ratios = items.map(item => {
    const image = item.querySelector('img')!;
    const width = Number(image.getAttribute('width'));
    const height = Number(image.getAttribute('height'));
    return width && height ? height / width : 1;
  });
  let columnCount = 0;

  /** Reuse the same images when the viewport crosses a column breakpoint. */
  function renderMasonry() {
    const count = innerWidth <= 480 ? 1 : innerWidth <= 768 ? 2 : 3;
    if (count === columnCount) return;
    const columns: HTMLDivElement[] = [];
    const heights = Array<number>(count).fill(0);
    for (let i = 0; i < count; i++) {
      const column = document.createElement('div');
      column.className = 'masonry-column';
      columns.push(column);
    }
    for (const [index, item] of items.entries()) {
      if (!columnCount && index < count) {
        item.querySelector('img')!.fetchPriority = 'high';
      }
      const shortest = heights.indexOf(Math.min(...heights));
      columns[shortest].append(item);
      heights[shortest] += ratios[index];
    }

    // Height = column width × sum of ratios. A small inverse width adjustment
    // aligns the bottom edges without cropping, even when the last photo is tall.
    const tallest = Math.max(...heights);
    const shortest = Math.min(...heights);
    if (shortest > 0 && tallest <= shortest * 1.06) {
      for (const [index, column] of columns.entries()) {
        column.style.flexGrow = String(tallest / heights[index]);
      }
    }
    gallery.replaceChildren(...columns);
    columnCount = count;
  }

  renderMasonry();
  window.addEventListener('resize', renderMasonry);
  document.getElementById('loader-wrapper')?.classList.add('loaded');
}

/** Display the current preview immediately and request the large JPG only on demand. */
function initLightbox() {
  const box = document.getElementById('lightbox')!;
  const image = document.querySelector<HTMLImageElement>('#lightboxImg')!;
  const close = document.getElementById('lightboxClose')!;
  let pending: HTMLImageElement | undefined;

  /** Ignore a late download after the visitor closes or switches photos. */
  function closeLightbox() {
    pending = undefined;
    box.classList.remove('active');
    document.body.style.overflow = '';
  }

  /** Support both gallery items and regular images in blog posts. */
  function openLightbox(event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    const thumb = event.target.closest('.gallery-item')?.querySelector('img')
      ?? event.target.closest<HTMLImageElement>('.content img');
    if (!thumb) return;
    image.src = thumb.currentSrc || thumb.src;
    image.alt = thumb.alt;
    box.classList.add('active');
    document.body.style.overflow = 'hidden';
    if (thumb.dataset.full) {
      const full = new Image();
      pending = full;
      full.onload = () => {
        if (pending === full) image.src = full.src;
      };
      full.src = thumb.dataset.full;
    }
  }

  document.addEventListener('click', openLightbox);
  close.addEventListener('click', closeLightbox);
  box.addEventListener('click', event => {
    if (event.target === box) closeLightbox();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeLightbox();
  });
}

const gallery = document.getElementById('gallery');
if (gallery) initGallery(gallery);
initLightbox();
