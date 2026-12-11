import assert from "node:assert/strict";
import test from "node:test";
import {
  isPrivateOrReservedIp,
  validatePublicUrl,
} from "../src/core/research/ssrf.ts";
import {
  buildPublicSafeSearchQuery,
  classifySearchIntent,
  evaluateSourceCredibility,
  extractWebPageContent,
  hasVerifiedCitationEvidence,
  isAllowedByRobotsTxt,
  parseRssFeedXml,
} from "../src/core/research/pure.ts";

test("SSRF guard blocks private IPv4, IPv6, IPv4-mapped IPv6, metadata endpoints, encoded IPs, and unsafe schemes", () => {
  const blockedIps = [
    "127.0.0.1",
    "10.0.0.5",
    "172.16.0.1",
    "192.168.1.10",
    "100.64.0.1",
    "169.254.169.254",
    "224.0.0.1",
    "::1",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
  ];
  for (const ip of blockedIps) {
    assert.equal(isPrivateOrReservedIp(ip), true, `Expected ${ip} to be blocked`);
  }

  assert.equal(isPrivateOrReservedIp("8.8.8.8"), false);
  assert.equal(isPrivateOrReservedIp("2606:4700:4700::1111"), false);

  const blockedUrls = [
    "http://localhost:3000/api",
    "http://127.0.0.1:8080",
    "https://example.com:8443/api",
    "http://example.com:6379/",
    "http://169.254.169.254/latest/meta-data/",
    "http://metadata.google.internal/computeMetadata/v1/",
    "http://2130706433/",
    "http://0x7f000001/",
    "http://0177.0.0.1/",
    "file:///etc/passwd",
    "ftp://example.com/file",
    "https://user:secret@example.com/",
  ];
  for (const u of blockedUrls) {
    assert.equal(validatePublicUrl(u).ok, false, `Expected ${u} to be rejected`);
  }

  assert.equal(validatePublicUrl("https://nextjs.org/docs").ok, true);
  assert.equal(validatePublicUrl("https://ai.google.dev/gemini-api/docs").ok, true);
});

test("RSS parser parses RSS/Atom safely, deduplicates entries, and blocks XXE DOCTYPE/ENTITY", () => {
  const xxe = `<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><rss><channel><item><title>&xxe;</title></item></channel></rss>`;
  assert.throws(() => parseRssFeedXml(xxe, "https://example.com/feed.xml"));

  const validRss = `
    <rss version="2.0">
      <channel>
        <title>Tech Feed</title>
        <item>
          <title>Next.js 16 Release</title>
          <link>https://nextjs.org/blog/next-16</link>
          <description><![CDATA[Pembaruan performa dan caching.]]></description>
          <pubDate>2026-12-10T08:00:00Z</pubDate>
        </item>
        <item>
          <title>Duplicate Entry</title>
          <link>https://nextjs.org/blog/next-16</link>
          <description>Duplikat</description>
        </item>
      </channel>
    </rss>
  `;
  const entries = parseRssFeedXml(validRss, "https://nextjs.org/feed.xml", "teknologi");
  assert.equal(entries.length, 1);
  assert.equal(entries[0]?.title, "Next.js 16 Release");
  assert.equal(entries[0]?.domain, "nextjs.org");
  assert.equal(entries[0]?.category, "teknologi");
});

test("Public Web Reader extracts metadata, strips scripts, and respects robots noindex", () => {
  const html = `
    <html>
      <head>
        <title>Dokumentasi Resmi</title>
        <meta name="author" content="Tim JAWIR" />
        <meta property="article:published_time" content="2026-12-01" />
        <link rel="canonical" href="https://docs.example.com/guide" />
      </head>
      <body>
        <nav>Menu Navigasi</nav>
        <script>alert("xss")</script>
        <main><p>Panduan integrasi API resmi.</p></main>
      </body>
    </html>
  `;
  const extracted = extractWebPageContent(html, "https://docs.example.com/guide");
  assert.equal(extracted.title, "Dokumentasi Resmi");
  assert.equal(extracted.author, "Tim JAWIR");
  assert.deepEqual(extracted.robotsDirectives, {
    noindex: false,
    nofollow: false,
    noarchive: false,
  });
  assert.ok(extracted.mainText.includes("Panduan integrasi API resmi"));
  assert.ok(!extracted.mainText.includes("alert"));

  const noindexHtml = `<html><head><meta name="robots" content="noindex, noarchive" /></head><body>Content</body></html>`;
  assert.deepEqual(
    extractWebPageContent(noindexHtml, "https://example.com").robotsDirectives,
    { noindex: true, nofollow: false, noarchive: true }
  );

  const robotsTxt = "User-agent: *\nDisallow: /private/\nAllow: /public/\n";
  assert.equal(isAllowedByRobotsTxt(robotsTxt, "/private/secret"), false);
  assert.equal(isAllowedByRobotsTxt(robotsTxt, "/public/guide"), true);

  assert.equal(
    hasVerifiedCitationEvidence({
      url: "https://nextjs.org/docs",
      title: "Next.js Docs",
      retrievedAt: "2026-12-12T00:00:00Z",
      evidenceText: "",
    }),
    false
  );
  assert.equal(
    hasVerifiedCitationEvidence({
      url: "https://nextjs.org/docs",
      title: "Next.js Docs",
      retrievedAt: "2026-12-12T00:00:00Z",
      hasGroundingChunk: true,
    }),
    true
  );
});

test("Search Intent Router and public-safe query builder respect preferences and strip secrets", () => {
  const off = classifySearchIntent({
    prompt: "Berita teknologi terbaru hari ini",
    preference: "off",
  });
  assert.equal(off.shouldSearch, false);

  const autoChat = classifySearchIntent({
    prompt: "Apa tugas prioritasku hari ini?",
    preference: "auto",
  });
  assert.equal(autoChat.shouldSearch, false);

  const autoUrl = classifySearchIntent({
    prompt: "Tolong rangkum https://nextjs.org/docs",
    preference: "auto",
  });
  assert.equal(autoUrl.shouldSearch, true);
  assert.deepEqual(autoUrl.explicitUrls, ["https://nextjs.org/docs"]);

  const safeQuery = buildPublicSafeSearchQuery({
    prompt: "Riset tren ride-hailing token=secret123 email owner@example.com https://nextjs.org",
  });
  assert.ok(!safeQuery.query.includes("secret123"));
  assert.ok(!safeQuery.query.includes("owner@example.com"));
  assert.ok(!safeQuery.query.includes("https://nextjs.org"));

  assert.equal(
    evaluateSourceCredibility("https://docs.nextjs.org/app").sourceKind,
    "official_docs"
  );
});
