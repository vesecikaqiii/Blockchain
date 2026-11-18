import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { DocumentService } from './document.service';
import { environment } from '../../../environments/environment';

describe('DocumentService', () => {
  let service: DocumentService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(DocumentService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('posts multipart form data with the backend field names', () => {
    const file = new File(['content'], 'contract.pdf', { type: 'application/pdf' });

    service.registerDocument('Service agreement', file).subscribe();

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/api/documents`);
    expect(request.request.method).toBe('POST');
    const body = request.request.body as FormData;
    expect(body.get('Title')).toBe('Service agreement');
    expect(body.get('File')).toBeTruthy();
    expect(request.request.headers.has('Content-Type')).toBeFalse();
    request.flush({});
  });

  it('verifies a specific version using the documented route', () => {
    const file = new File(['content'], 'contract.pdf', { type: 'application/pdf' });

    service.verifyVersion('11111111-1111-1111-1111-111111111111', 2, file).subscribe();

    const request = httpMock.expectOne(
      `${environment.apiBaseUrl}/api/documents/11111111-1111-1111-1111-111111111111/versions/2/verify`
    );
    expect(request.request.method).toBe('POST');
    request.flush({});
  });
});
