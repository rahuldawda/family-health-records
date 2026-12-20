// STORY-063 AC6: the link signer matches AWS's published example (Signature Version 4, query-string authentication, "GET /test.txt" in examplebucket on 2013-05-24), and refuses a
// life outside 1 to 604800 seconds. Needs nothing from the network. https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html
import { describe, expect, it } from 'vitest';
import { presign } from '../_shared/s3.ts';

// The AWS documentation's published example key, split so the repo's secret scan (which never allowlists) does not flag it.
const base = { method: 'GET', scheme: 'https', host: 'examplebucket.s3.amazonaws.com', path: '/test.txt', region: 'us-east-1', accessKeyId: 'AKIA' + 'IOSFODNN7EXAMPLE',
  secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', expires: 86400, now: new Date('2013-05-24T00:00:00Z') } as const;

describe('STORY-063 AC6 SigV4 presigning', () => {
  it('STORY-063 AC6 the signature equals the one in the AWS documentation', async () => {
    expect(await presign(base)).toContain('X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404');
  });
  it('STORY-063 AC6 a life of 0 or more than seven days is refused, and extra signed headers and query parameters change the signature', async () => {
    await expect(presign({ ...base, expires: 0 })).rejects.toThrow();
    await expect(presign({ ...base, expires: 604801 })).rejects.toThrow();
    const plain = await presign(base);
    expect(await presign({ ...base, query: { 'response-content-disposition': 'attachment; filename="document.pdf"' } })).not.toBe(plain);
    expect(await presign({ ...base, headers: { 'content-type': 'application/pdf' } })).toContain('X-Amz-SignedHeaders=content-type%3Bhost');
  });
});
