import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import matter from 'gray-matter';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const distDir = path.resolve(__dirname, 'dist');
const publicDir = path.resolve(__dirname, 'public');
const contentDir = path.resolve(__dirname, 'src/content/blog');
const indexHtmlPath = path.join(distDir, 'index.html');

if (!fs.existsSync(indexHtmlPath)) {
    console.error("dist/index.html not found! Ensure 'vite build' ran successfully.");
    process.exit(1);
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function trimAtWord(text, maxLen) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    const sliced = clean.slice(0, maxLen - 1);
    const lastSpace = sliced.lastIndexOf(' ');
    const cut = lastSpace > Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced;
    return cut.replace(/[,:;.\-–—\s]+$/, '') + '…';
}

function buildBlogSeoTitle(rawTitle) {
    const clean = String(rawTitle || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= 39) return `${clean} | Screen Stickynote`;
    if (clean.length <= 62) return clean;
    return trimAtWord(clean, 62);
}

function formatInlineMarkdown(text) {
    let out = escapeHtml(text);
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/g, '<a href="$2">$1</a>');
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    return out;
}

function markdownToSemanticHtml(md) {
    const lines = md.split(/\r?\n/);
    const chunks = [];
    let inList = false;

    const closeList = () => {
        if (inList) {
            chunks.push('</ul>');
            inList = false;
        }
    };

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
            closeList();
            continue;
        }
        if (line.startsWith('### ')) {
            closeList();
            chunks.push(`<h3>${formatInlineMarkdown(line.slice(4))}</h3>`);
        } else if (line.startsWith('## ')) {
            closeList();
            chunks.push(`<h2>${formatInlineMarkdown(line.slice(3))}</h2>`);
        } else if (line.startsWith('# ')) {
            closeList();
            chunks.push(`<h2>${formatInlineMarkdown(line.slice(2))}</h2>`);
        } else if (/^[-*]\s+/.test(line)) {
            if (!inList) {
                chunks.push('<ul>');
                inList = true;
            }
            chunks.push(`<li>${formatInlineMarkdown(line.replace(/^[-*]\s+/, ''))}</li>`);
        } else {
            closeList();
            chunks.push(`<p>${formatInlineMarkdown(line)}</p>`);
        }
    }
    closeList();
    return chunks.join('\n');
}

function applyRouteMetadata(html, { title, description, url, imageUrl, seoSectionHtml, robots = 'index, follow', schemaObj = null }) {
    let out = html;
    const safeTitle = escapeHtml(title);
    const safeDesc = escapeHtml(description);

    out = out.replace(
        /<!-- NATIVE STATIC SEO LANDING CONTENT -->[\s\S]*?<\/section>/gi,
        seoSectionHtml
    );

    // Strip homepage-only JSON-LD blocks (WebApplication & FAQPage) from all subpages
    out = out.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/gi, '');

    if (schemaObj) {
        const schemaTag = `\n  <script data-rh="true" type="application/ld+json">${JSON.stringify(schemaObj)}</script>`;
        out = out.replace(/<\/head>/i, `${schemaTag}\n</head>`);
    }

    out = out.replace(/<title[^>]*>[\s\S]*?<\/title>/gi, `<title data-rh="true">${safeTitle}</title>`);
    out = out.replace(/<meta\s+[^>]*?name="description"[\s\S]*?\/>/gi, `<meta data-rh="true" name="description" content="${safeDesc}" />`);
    out = out.replace(/<meta\s+[^>]*?name="robots"[\s\S]*?\/>/gi, `<meta data-rh="true" name="robots" content="${robots}" />`);
    out = out.replace(/<link\s+[^>]*?rel="canonical"[\s\S]*?\/>/gi, `<link data-rh="true" rel="canonical" id="canonical-link" href="${url}" />`);

    out = out.replace(/<meta\s+[^>]*?property="og:title"[\s\S]*?\/>/gi, `<meta data-rh="true" property="og:title" content="${safeTitle}" />`);
    out = out.replace(/<meta\s+[^>]*?property="og:description"[\s\S]*?\/>/gi, `<meta data-rh="true" property="og:description" content="${safeDesc}" />`);
    out = out.replace(/<meta\s+[^>]*?property="og:url"[\s\S]*?\/>/gi, `<meta data-rh="true" property="og:url" content="${url}" />`);
    if (imageUrl) {
        out = out.replace(/<meta\s+[^>]*?property="og:image"[\s\S]*?\/>/gi, `<meta data-rh="true" property="og:image" content="${imageUrl}" />`);
        out = out.replace(/<meta\s+[^>]*?name="twitter:image"[\s\S]*?\/>/gi, `<meta data-rh="true" name="twitter:image" content="${imageUrl}" />`);
    }

    out = out.replace(/<meta\s+[^>]*?name="twitter:title"[\s\S]*?\/>/gi, `<meta data-rh="true" name="twitter:title" content="${safeTitle}" />`);
    out = out.replace(/<meta\s+[^>]*?name="twitter:description"[\s\S]*?\/>/gi, `<meta data-rh="true" name="twitter:description" content="${safeDesc}" />`);
    out = out.replace(/<meta\s+[^>]*?property="twitter:url"[\s\S]*?\/>/gi, `<meta data-rh="true" property="twitter:url" content="${url}" />`);

    return out;
}

const baseHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
const files = fs.readdirSync(contentDir).filter(f => f.endsWith('.md'));

console.log(`Generating static routes for ${files.length} blog posts...`);

let rssItems = '';
let llmsFullContent = `# Screen Stickynote - Full AI Catalog\n\n`;
const blogEntries = [];

files.forEach(file => {
    const slug = file.replace('.md', '');
    const filePath = path.join(contentDir, file);
    const content = fs.readFileSync(filePath, 'utf-8');

    const parsed = matter(content);
    const rawTitle = parsed.data.title || slug;
    const seoTitle = buildBlogSeoTitle(rawTitle);
    const fullDescription = parsed.data.excerpt || 'Read the latest updates and deep-dives on the Screen Stickynote application.';
    const description = trimAtWord(fullDescription, 158);
    const url = `https://screenstickynote.com/blog/${slug}/`;
    const imageUrl = parsed.data.thumbnail || 'https://screenstickynote.com/og-image.jpg';
    const dateIso = parsed.data.date ? new Date(parsed.data.date).toISOString() : '2026-09-25T00:00:00.000Z';
    const dateStr = dateIso.slice(0, 10);

    const semanticBody = markdownToSemanticHtml(parsed.content);
    const seoSectionHtml = `<section id="seo-content" class="sr-only">\n<article>\n<h1>${escapeHtml(rawTitle)}</h1>\n<p>${escapeHtml(fullDescription)}</p>\n${semanticBody}\n<p><a href="/blog/">All Blog Articles</a> | <a href="/">Launch Screen Stickynote</a></p>\n</article>\n</section>`;

    const schemaObj = {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: rawTitle,
        datePublished: dateIso,
        dateModified: dateIso,
        description,
        image: imageUrl,
        author: {
            '@type': 'Person',
            name: 'Balachandar Nadar',
            url: 'https://www.linkedin.com/in/balachandar-nadar',
        },
        publisher: {
            '@type': 'Organization',
            name: 'Screen Stickynote',
            logo: {
                '@type': 'ImageObject',
                url: 'https://screenstickynote.com/icons/icon-192.png',
            },
        },
        mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': url,
        },
    };

    const specificHtml = applyRouteMetadata(baseHtml, {
        title: seoTitle,
        description,
        url,
        imageUrl,
        seoSectionHtml,
        schemaObj,
    });

    const routeDir = path.join(distDir, 'blog', slug);
    fs.mkdirSync(routeDir, { recursive: true });
    fs.writeFileSync(path.join(routeDir, 'index.html'), specificHtml);

    blogEntries.push({ slug, rawTitle, description, url, dateStr });
    llmsFullContent += `## ${rawTitle}\nURL: ${url}\n\n${parsed.content}\n\n---\n\n`;

    const pubDate = parsed.data.date ? new Date(parsed.data.date).toUTCString() : new Date().toUTCString();
    rssItems += `    <item>
      <title><![CDATA[${rawTitle}]]></title>
      <link>${url}</link>
      <description><![CDATA[${description}]]></description>
      <pubDate>${pubDate}</pubDate>
      <guid>${url}</guid>
    </item>\n`;

    console.log(`- Generated metadata static file: /blog/${slug}/index.html`);
});

blogEntries.sort((a, b) => b.dateStr.localeCompare(a.dateStr));

// Generate /blog/ index static page
const blogIndexLinks = blogEntries
    .map(entry => `<li><a href="/blog/${entry.slug}/">${escapeHtml(entry.rawTitle)}</a> — ${escapeHtml(entry.description)}</li>`)
    .join('\n');
const blogIndexHtml = applyRouteMetadata(baseHtml, {
    title: 'Development Blog | Screen Stickynote',
    description: 'Read productivity workflows, spatial organization guides, and offline-first insights from the Screen Stickynote blog.',
    url: 'https://screenstickynote.com/blog/',
    imageUrl: 'https://screenstickynote.com/og-image.jpg',
    seoSectionHtml: `<section id="seo-content" class="sr-only">\n<h1>Screen Stickynote Development Blog</h1>\n<p>Product updates, visual organization workflows, and local-first productivity insights.</p>\n<ul>\n${blogIndexLinks}\n</ul>\n</section>`,
});
const blogIndexDir = path.join(distDir, 'blog');
fs.mkdirSync(blogIndexDir, { recursive: true });
fs.writeFileSync(path.join(blogIndexDir, 'index.html'), blogIndexHtml);
console.log('- Generated static blog index: /blog/index.html');

const rssOutput = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0">
  <channel>
    <title>Screen Stickynote Blog</title>
    <link>https://screenstickynote.com/</link>
    <description>Insights on offline-first organization and productivity.</description>
${rssItems}  </channel>
</rss>`;
fs.writeFileSync(path.join(distDir, 'feed.xml'), rssOutput);
console.log('- Generated static feed: /feed.xml');

fs.writeFileSync(path.join(distDir, 'llms-full.txt'), llmsFullContent);
console.log('- Generated full LLM catalog: /llms-full.txt');

const windowsAppSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Screen Stickynote',
    operatingSystem: 'Windows 10, Windows 11',
    applicationCategory: 'ProductivityApplication',
    softwareVersion: '1.2',
    fileSize: '49MB',
    isAccessibleForFree: true,
    url: 'https://screenstickynote.com/download/',
    downloadUrl: 'https://pub-8faf7ac3f9aa408e9e6bac3c218957da.r2.dev/ScreenStickyNote_Setup.exe',
    installUrl: 'https://apps.microsoft.com/store/detail/9PL2QLTGZD9V?cid=DevShareMCLPCB',
    description: 'Download Screen Stickynote for Windows 10 & 11. Floating desktop sticky notes with rich text, reminders, system tray integration, and 100% offline local storage.',
    publisher: {
        '@type': 'Organization',
        name: 'Kamaksi',
    },
    offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
    },
};

// Core static fallback routes
const coreRoutesConfig = {
    'download': {
        title: 'Download Screen Stickynote for Windows | Offline Desktop App',
        description: 'Download Screen Stickynote for Windows 10 & 11. Floating desktop sticky notes with rich text, reminders, system tray integration, and 100% offline storage.',
        heading: 'Download Screen Stickynote for Windows',
        body: 'Install the free Windows 10 & 11 desktop sticky notes app (v1.2) via direct setup executable or Microsoft Store. 100% offline local storage, rich text, reminders, and system tray access.',
        priority: '0.9',
        changefreq: 'weekly',
        schemaObj: windowsAppSchema,
    },
    'about': {
        title: 'About Us | Screen Stickynote',
        description: 'Learn about Screen Stickynote, a free offline-first infinite virtual canvas and desktop sticky notes app built for privacy-focused visual thinkers.',
        heading: 'About Screen Stickynote',
        body: 'The infinite virtual canvas built for visual thinkers, entirely offline. Traditional linear to-do lists force thoughts into rigid rows; Screen Stickynote gives your ideas room to grow locally in IndexedDB.',
        priority: '0.8',
        changefreq: 'monthly',
    },
    'privacy': {
        title: 'Privacy Policy | Screen Stickynote',
        description: 'Read the Screen Stickynote Web Privacy Policy. Your sticky notes stay in local browser IndexedDB storage and are never uploaded to our servers.',
        heading: 'Privacy Policy',
        body: 'We prioritize your data sovereignty. All notes and stickers are stored locally in your browser IndexedDB database.',
        priority: '0.8',
        changefreq: 'monthly',
    },
    'terms': {
        title: 'Terms of Service | Screen Stickynote',
        description: 'Review the Terms of Service for Screen Stickynote covering local-first storage, user backup responsibility, permitted use, and third-party advertising.',
        heading: 'Terms of Service',
        body: 'Terms and conditions for using Screen Stickynote, including local storage responsibilities and permitted use.',
        priority: '0.8',
        changefreq: 'monthly',
    },
    'contact': {
        title: 'Contact Us | Screen Stickynote',
        description: 'Contact the Screen Stickynote team by email for feature requests, feedback, bug reports, or support for the web canvas and Windows desktop app.',
        heading: 'Contact Screen Stickynote',
        body: 'Contact Screen Stickynote support team for feedback, questions, feature requests, or bug reports.',
        priority: '0.8',
        changefreq: 'monthly',
    },
    'windows-app-privacy': {
        title: 'Windows App Privacy Policy | Screen Stickynote',
        description: 'Privacy Policy for Screen StickyNote on Windows 10 & 11. All notes, layouts, and reminders remain 100% offline in a local SQLite database with zero telemetry.',
        heading: 'Windows App Privacy Policy',
        body: 'Windows App Privacy Policy for Screen StickyNote — all notes, themes, and reminders remain stored locally on your device with zero tracking.',
        robots: 'noindex, nofollow',
        excludeFromSitemap: true,
    },
    'install': {
        title: 'Installation Successful | Screen Stickynote',
        description: 'Screen Stickynote for Windows installation complete. Follow these quick steps to launch and start creating sticky notes.',
        heading: 'Screen Stickynote Installation',
        body: 'Screen Stickynote installation complete.',
        robots: 'noindex, nofollow',
        excludeFromSitemap: true,
    },
    'uninstall': {
        title: 'Uninstallation Complete | Screen Stickynote',
        description: 'Screen Stickynote for Windows has been uninstalled. Share feedback or try the web-based infinite canvas anytime.',
        heading: 'Screen Stickynote Uninstallation',
        body: 'Screen Stickynote uninstallation complete.',
        robots: 'noindex, nofollow',
        excludeFromSitemap: true,
    },
};

Object.entries(coreRoutesConfig).forEach(([route, cfg]) => {
    const url = `https://screenstickynote.com/${route}/`;
    const specificHtml = applyRouteMetadata(baseHtml, {
        title: cfg.title,
        description: cfg.description,
        url,
        imageUrl: 'https://screenstickynote.com/og-image.jpg',
        robots: cfg.robots || 'index, follow',
        schemaObj: cfg.schemaObj || null,
        seoSectionHtml: `<section id="seo-content" class="sr-only">\n<h1>${escapeHtml(cfg.heading)}</h1>\n<p>${escapeHtml(cfg.body)}</p>\n<p><a href="/">Home</a> | <a href="/blog/">Blog</a> | <a href="/download/">Download</a></p>\n</section>`,
    });

    const routeDir = path.join(distDir, route);
    fs.mkdirSync(routeDir, { recursive: true });
    fs.writeFileSync(path.join(routeDir, 'index.html'), specificHtml);
    console.log(`- Generated static directory for core route: /${route}/index.html`);
});

// Auto-generate sitemap.xml in both dist/ and public/
const todayStr = new Date().toISOString().slice(0, 10);
const latestBlogDate = blogEntries[0]?.dateStr || todayStr;
const sitemapUrls = [
    { loc: 'https://screenstickynote.com/', lastmod: todayStr, changefreq: 'weekly', priority: '1.0' },
    ...Object.entries(coreRoutesConfig)
        .filter(([, cfg]) => !cfg.excludeFromSitemap)
        .map(([route, cfg]) => ({
            loc: `https://screenstickynote.com/${route}/`,
            lastmod: todayStr,
            changefreq: cfg.changefreq || 'monthly',
            priority: cfg.priority || '0.7',
        })),
    { loc: 'https://screenstickynote.com/blog/', lastmod: latestBlogDate, changefreq: 'daily', priority: '0.9' },
    ...blogEntries.map(entry => ({
        loc: entry.url,
        lastmod: entry.dateStr,
        changefreq: 'monthly',
        priority: '0.8',
    })),
];

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls
    .map(
        u => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
    )
    .join('\n')}
</urlset>
`;

fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml);
if (fs.existsSync(publicDir)) {
    fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml);
}
console.log(`- Generated sitemap.xml (${sitemapUrls.length} URLs)`);
console.log('Static route generation complete.');
