import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

// The walkthrough's media store (the product form v2, decision 1: a new product needs a photo or a video, so the seller
// uploads one). The real server keeps media in an S3-compatible store (D3-4); here it is this stand-in, in the manner of
// the load test's (deploy/load/outside/server.mjs): Node's own modules, everything in memory, answering each call as the
// server's S3 client (apps/server/src/modules/media/providers/s3-media-storage.ts) and the browser's signed upload read
// it. Path-style addresses, /<bucket>/<key>; a signature is never checked, as no key is real. The browser uploads to it
// from the dashboard's own address, so it answers CORS; the dashboard shows the photos from it, as from the media bucket.

interface Stored {
  body: Buffer;
  contentType: string;
  etag: string;
  modified: Date;
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, HEAD, PUT, POST, DELETE',
  'access-control-expose-headers': 'etag',
  'access-control-max-age': '600',
};

const escaped = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function bodyOf(request: IncomingMessage): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part as Buffer);
  return Buffer.concat(parts);
}

/**
 * A body sent as aws-chunked (the S3 client's streaming checksum): "<hex size>[;extensions]\r\n<bytes>\r\n" chunks up to a
 * zero-size one, then its trailers. Anything else is the object as it is.
 */
export function unchunked(body: Buffer, request: Pick<IncomingMessage, 'headers'>): Buffer {
  const encoding = request.headers['content-encoding'] ?? '';
  const payload = String(request.headers['x-amz-content-sha256'] ?? '');
  if (!encoding.includes('aws-chunked') && !payload.startsWith('STREAMING-')) return body;
  const parts: Buffer[] = [];
  let at = 0;
  while (at < body.length) {
    const end = body.indexOf('\r\n', at);
    if (end < 0) break;
    const size = parseInt(body.subarray(at, end).toString('latin1').split(';')[0] ?? '', 16);
    if (!Number.isFinite(size) || size === 0) break;
    parts.push(body.subarray(end + 2, end + 2 + size));
    at = end + 2 + size + 2;
  }
  return Buffer.concat(parts);
}

function noSuchKey(response: ServerResponse, key: string, head: boolean): void {
  response.writeHead(404, { ...CORS, 'content-type': 'application/xml' });
  response.end(
    head
      ? undefined
      : `<?xml version="1.0" encoding="UTF-8"?><Error><Code>NoSuchKey</Code><Message>The specified key does not exist.</Message><Key>${escaped(key)}</Key></Error>`,
  );
}

/** The stand-in: its objects by "<bucket>/<key>", and the server answering for them. */
export class StorageStandIn {
  private readonly objects = new Map<string, Stored>();
  private readonly server: Server;

  constructor() {
    this.server = createServer((request, response) => {
      this.answer(request, response).catch((error: unknown) => {
        response.writeHead(500, CORS);
        response.end(String(error));
      });
    });
  }

  listen(port: number): Promise<void> {
    return new Promise((done) => {
      this.server.listen(port, '127.0.0.1', done);
    });
  }

  close(): Promise<void> {
    return new Promise((done) => {
      this.server.close(() => {
        done();
      });
    });
  }

  private async answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? '/', 'http://storage.local');
    const [bucket = '', ...rest] = url.pathname.slice(1).split('/');
    const key = rest.map((part) => decodeURIComponent(part)).join('/');
    const id = `${bucket}/${key}`;
    const method = request.method ?? 'GET';

    if (method === 'OPTIONS') {
      response.writeHead(204, {
        ...CORS,
        'access-control-allow-headers': request.headers['access-control-request-headers'] ?? '*',
      });
      response.end();
      return;
    }
    if (method === 'PUT') {
      const body = unchunked(await bodyOf(request), request);
      const etag = `"${createHash('md5').update(body).digest('hex')}"`;
      this.objects.set(id, {
        body,
        contentType: request.headers['content-type'] ?? 'application/octet-stream',
        etag,
        modified: new Date(),
      });
      response.writeHead(200, { ...CORS, etag });
      response.end();
      return;
    }
    if (method === 'POST' && url.searchParams.has('delete')) {
      // DeleteObjects: every <Key> named goes; each is said deleted.
      const xml = (await bodyOf(request)).toString('utf8');
      const keys = [...xml.matchAll(/<Key>([^<]*)<\/Key>/g)].map((match) => match[1] ?? '');
      for (const each of keys) this.objects.delete(`${bucket}/${each}`);
      response.writeHead(200, { ...CORS, 'content-type': 'application/xml' });
      response.end(
        `<?xml version="1.0" encoding="UTF-8"?><DeleteResult>${keys
          .map((each) => `<Deleted><Key>${escaped(each)}</Key></Deleted>`)
          .join('')}</DeleteResult>`,
      );
      return;
    }
    if (method === 'DELETE') {
      this.objects.delete(id);
      response.writeHead(204, CORS);
      response.end();
      return;
    }
    if (method === 'GET' && key === '' && url.searchParams.get('list-type') === '2') {
      // ListObjectsV2, one page: the bucket's keys under the prefix.
      const prefix = url.searchParams.get('prefix') ?? '';
      const listed = [...this.objects.entries()].filter(([each]) =>
        each.startsWith(`${bucket}/${prefix}`),
      );
      response.writeHead(200, { ...CORS, 'content-type': 'application/xml' });
      response.end(
        `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><Name>${escaped(bucket)}</Name><Prefix>${escaped(
          prefix,
        )}</Prefix><KeyCount>${String(listed.length)}</KeyCount><IsTruncated>false</IsTruncated>${listed
          .map(
            ([each, stored]) =>
              `<Contents><Key>${escaped(each.slice(bucket.length + 1))}</Key><Size>${String(
                stored.body.length,
              )}</Size><LastModified>${stored.modified.toISOString()}</LastModified><ETag>${escaped(
                stored.etag,
              )}</ETag></Contents>`,
          )
          .join('')}</ListBucketResult>`,
      );
      return;
    }
    if (method === 'GET' || method === 'HEAD') {
      const stored = this.objects.get(id);
      if (!stored) {
        noSuchKey(response, key, method === 'HEAD');
        return;
      }
      response.writeHead(200, {
        ...CORS,
        'content-type': stored.contentType,
        'content-length': String(stored.body.length),
        etag: stored.etag,
        'last-modified': stored.modified.toUTCString(),
      });
      response.end(method === 'HEAD' ? undefined : stored.body);
      return;
    }
    response.writeHead(405, CORS);
    response.end();
  }
}
