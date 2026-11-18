/**
 * Mirrors the backend FileStorage options in Blockchain/appsettings.json.
 * Backend remains the source of truth; this only gives early client-side feedback.
 */
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx', '.txt'];

export function validateDocumentFile(file: File | null): string | null {
  if (!file) {
    return 'A file is required.';
  }

  const extension = file.name.includes('.')
    ? file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
    : '';

  if (!ALLOWED_EXTENSIONS.includes(extension)) {
    return `Unsupported file type. Allowed extensions: ${ALLOWED_EXTENSIONS.join(', ')}.`;
  }

  if (file.size === 0) {
    return 'The selected file is empty.';
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'The file exceeds the backend limit of 10 MB.';
  }

  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
