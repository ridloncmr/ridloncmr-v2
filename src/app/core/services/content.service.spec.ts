import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Introduction } from '../../data/content-index';
import { ContentService } from './content.service';

const URL = 'assets/data/content-data.json';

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

  it('is empty until loaded, then resolves contentKey text', async () => {
    expect(service.fileSystem()).toEqual([]);

    http.expectOne(URL).flush([
      {
        id: 'root',
        fileName: 'Root',
        type: 'directory',
        children: [
          { id: 'intro', fileName: 'Intro.txt', type: 'file', contentKey: 'Introduction' },
        ],
      },
    ]);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(service.getFileNodeById('intro')?.content).toBe(Introduction);
    expect(service.getAllFileNodes(service.fileSystem())).toEqual([]);
    expect(service.getAllFileNodes(service.fileSystem(), true).map((n) => n.id)).toEqual(['intro']);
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
