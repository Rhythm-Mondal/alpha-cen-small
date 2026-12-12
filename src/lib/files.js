export const DEFAULT_SUPPORTED_EXTENSIONS = [
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.tif',
  '.tiff',
  '.webp',
  '.heic',
  '.heif',
];

export function acceptedAttribute(extensions = DEFAULT_SUPPORTED_EXTENSIONS) {
  return extensions.join(',');
}

export function isSupportedFile(file, extensions = DEFAULT_SUPPORTED_EXTENSIONS) {
  if (!file || typeof file.name !== 'string') return false;
  const dot = file.name.lastIndexOf('.');
  if (dot < 0) return false;
  return extensions.includes(file.name.slice(dot).toLowerCase());
}

export function fileExtension(fileName) {
  const dot = String(fileName ?? '').lastIndexOf('.');
  return dot < 0 ? '' : String(fileName).slice(dot).toLowerCase();
}

export function itemsFromFileList(fileList) {
  return Array.from(fileList ?? []).map((file) => ({
    file,
    path: file.webkitRelativePath || file.name,
  }));
}

async function readDirectoryEntries(reader) {
  const entries = [];
  while (true) {
    const batch = await new Promise((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
    if (!batch || batch.length === 0) break;
    entries.push(...batch);
  }
  return entries;
}

async function walkEntry(entry, items, depth = 0) {
  if (!entry || depth > 20) return;
  if (entry.isFile) {
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
    items.push({ file, path: entry.fullPath?.replace(/^\//, '') || file.name });
    return;
  }
  if (entry.isDirectory) {
    const reader = entry.createReader();
    const children = await readDirectoryEntries(reader);
    for (const child of children) {
      await walkEntry(child, items, depth + 1);
    }
  }
}

/**
 * Read both loose files and dropped folders (Chrome/Edge expose folder entries
 * through webkitGetAsEntry). The sync pass over dataTransfer.items is important:
 * the browser revokes them once async work begins.
 */
export async function itemsFromDataTransfer(dataTransfer) {
  if (!dataTransfer) return [];
  const entries = [];
  for (const item of Array.from(dataTransfer.items ?? [])) {
    const entry = item.webkitGetAsEntry?.();
    if (entry) entries.push(entry);
  }

  if (entries.length > 0) {
    const items = [];
    for (const entry of entries) await walkEntry(entry, items);
    return items;
  }

  return itemsFromFileList(dataTransfer.files);
}
