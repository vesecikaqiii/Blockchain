import { validateDocumentFile } from './file-validation';

describe('validateDocumentFile', () => {
  function makeFile(name: string, size: number): File {
    const file = new File(['x'], name);
    Object.defineProperty(file, 'size', { value: size });
    return file;
  }

  it('requires a file', () => {
    expect(validateDocumentFile(null)).toContain('required');
  });

  it('rejects unsupported extensions', () => {
    expect(validateDocumentFile(makeFile('image.png', 10))).toContain('Unsupported file type');
  });

  it('rejects empty files', () => {
    expect(validateDocumentFile(makeFile('contract.pdf', 0))).toContain('empty');
  });

  it('rejects files larger than the backend limit', () => {
    expect(validateDocumentFile(makeFile('contract.pdf', 11 * 1024 * 1024))).toContain('10 MB');
  });

  it('accepts a valid document', () => {
    expect(validateDocumentFile(makeFile('contract.pdf', 1024))).toBeNull();
  });
});
