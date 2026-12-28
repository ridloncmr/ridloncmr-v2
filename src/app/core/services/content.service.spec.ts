import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ContentService } from './content.service';

const URL = 'assets/data/content.json';

describe('ContentService', () => {
  let service: ContentService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ContentService);
    http = TestBed.inject(HttpTestingController);
    TestBed.tick();
  });

  it('is empty until loaded, then feeds the GUI and the terminal', async () => {
    expect(service.content()).toBeUndefined();
    expect(service.fileSystem()).toEqual([]);

    http
      .expectOne(URL)
      .flush({ intro: 'Hello', jobs: [], community: [], projects: [], stories: [], contacts: [] });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(service.content()?.intro).toBe('Hello');
    const [home] = service.fileSystem();
    expect(home.children?.[0]).toMatchObject({ fileName: 'Introduction.txt', content: 'Hello' });
  });

  it('logs a failed load and stays empty', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    http.expectOne(URL).flush('', { status: 500, statusText: 'Server Error' });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(service.fileSystem()).toEqual([]);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
