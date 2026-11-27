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

function applyRouteMetadata(html, { title, description, url, imageUrl, seoSectionHtml, robots = 'index, follow' }) {
    let out = html;
    const safeTitle = escapeHtml(title);
    const safeDesc = escapeHtml(description);

    out = out.replace(
        /<!-- NATIVE STATIC SEO LANDING CONTENT -->[\s\S]*?<\/section>/gi,
        seoSectionHtml
    );

    out = out.replace(/<title[^>]*>[\s\S]*?<\/title>/gi, `<title data-rh="true">${safeTitle}</title>`);
    out = out.replace(/<meta\s+[^>]*?name="description"[\s\S]*?\/>/gi, `<meta data-rh="true" name="description" content="${safeDesc}" />`);
    out = out.replace(/<meta\s+[^>]*?name="robots"[\s\S]*?\/>/gi, `<meta name="robots" content="${robots}" />`);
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
    const title = `${rawTitle} | Screen Stickynote Blog`;
    const description = parsed.data.excerpt || 'Read the latest updates and deep-dives on the Screen Stickynote application.';
    const url = `https://screenstickynote.com/blog/${slug}/`;
    const imageUrl = parsed.data.thumbnail || 'https://screenstickynote.com/og-image.jpg';
    const dateStr = parsed.data.date ? new Date(parsed.data.date).toISOString().slice(0, 10) : '2026-09-25';

    const semanticBody = markdownToSemanticHtml(parsed.content);
    const seoSectionHtml = `<section id="seo-content" class="sr-only">\n<article>\n<h1>${escapeHtml(rawTitle)}</h1>\n<p>${escapeHtml(description)}</p>\n${semanticBody}\n<p><a href="/blog/">All Blog Articles</a> | <a href="/">Launch Screen Stickynote</a></p>\n</article>\n</section>`;

    const specificHtml = applyRouteMetadata(baseHtml, {
        title,
        description,
        url,
        imageUrl,
        seoSectionHtml,
    });

    const routeDir = path.join(distDir, 'blog', slug);
    fs.mkdirSync(routeDir, { recursive: true });
    fs.writeFileSync(path.join(routeDir, 'index.html'), specificHtml);

    blogEntries.push({ slug, rawTitle, description, url, dateStr });
    llmsFullContent += `## ${title}\nURL: ${url}\n\n${parsed.content}\n\n---\n\n`;

    const pubDate = parsed.data.date ? new Date(parsed.data.date).toUTCString() : new Date().toUTCString();
    rssItems += `    <item>
      <title><![CDATA[${title}]]></title>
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
    description: 'Read the latest updates, productivity workflows, and offline-first insights from the Screen Stickynote blog.',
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

// Core static fallback routes
const coreRoutesConfig = {
    'download': {
        title: 'Download Screen Stickynote for Windows | Offline Desktop App',
        description: 'Download the native Windows executable for Screen Stickynote. Experience an infinite 3D virtual canvas with 100% offline local storage.',
        heading: 'Download Screen Stickynote for Windows',
        body: 'Download the native Windows desktop app or launch the offline-first web canvas directly in your browser.',
        priority: '0.9',
        changefreq: 'weekly',
    },
    'about': {
        title: 'About Us | Screen Stickynote',
        description: 'About Screen Stickynote - An infinite virtual canvas for visual thinkers, built 100% offline-first and privacy-focused.',
        heading: 'About Screen Stickynote',
        body: 'The infinite virtual canvas built for visual thinkers, entirely offline. Traditional linear to-do lists force thoughts into rigid rows; Screen Stickynote gives your ideas room to grow locally in IndexedDB.',
        priority: '0.8',
        changefreq: 'monthly',
    },
    'privacy': {
        title: 'Privacy Policy | Screen Stickynote',
        description: 'Privacy Policy for Screen Stickynote - Your sticky notes stay in your local browser storage and are never uploaded to our servers.',
        heading: 'Privacy Policy',
        body: 'We prioritize your data sovereignty. All notes and stickers are stored locally in your browser IndexedDB database.',
        priority: '0.8',
        changefreq: 'monthly',
    },
    'terms': {
        title: 'Terms of Service | Screen Stickynote',
        description: 'Terms of Service for Screen Stickynote.',
        heading: 'Terms of Service',
        body: 'Terms and conditions for using Screen Stickynote.',
        priority: '0.8',
        changefreq: 'monthly',
    },
    'contact': {
        title: 'Contact Us | Screen Stickynote',
        description: 'Contact the Screen Stickynote support team for feedback, questions, or bug reports.',
        heading: 'Contact Screen Stickynote',
        body: 'Contact Screen Stickynote support team. We would love to hear your feedback and ideas.',
        priority: '0.8',
        changefreq: 'monthly',
    },
    'windows-app-privacy': {
        title: 'Windows App Privacy Policy | Screen Stickynote',
        description: 'Windows App Privacy Policy for Screen Stickynote.',
        heading: 'Windows App Privacy Policy',
        body: 'Windows App Privacy Policy for Screen Stickynote — all notes remain stored locally on your device.',
        priority: '0.5',
        changefreq: 'monthly',
    },
    'install': {
        title: 'Installation Complete | Screen Stickynote',
        description: 'Screen Stickynote installation guide.',
        heading: 'Screen Stickynote Installation',
        body: 'Screen Stickynote installation complete.',
        robots: 'noindex, nofollow',
        excludeFromSitemap: true,
    },
    'uninstall': {
        title: 'Uninstallation Complete | Screen Stickynote',
        description: 'Screen Stickynote uninstallation complete.',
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
