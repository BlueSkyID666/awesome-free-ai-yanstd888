// SEO and GEO rules for the static site. The reasoning and sources are in
// research/seo-geo-2026.md (kit) — short version:
//  - answer first: the title and the first paragraph answer the query;
//  - non-commodity facts: limits, requirements, quoted evidence, dates;
//  - no thin pages in the index (scaled content abuse): a page is indexed only
//    when it carries verified, specific data;
//  - structured data for meaning, not for rich-result hopes (FAQ rich results
//    are gone since May 2026; Dataset only feeds Dataset Search).
import { SITE_URL, REPO_URL, OWNER, ORG_INFO, displayStatus, baseDomain, host } from './data.mjs';

export const ORG = {
  '@type': 'Organization',
  '@id': `${SITE_URL}/#org`,
  name: ORG_INFO.name,
  url: ORG_INFO.url,
  sameAs: [`https://github.com/${OWNER}`, `https://t.me/${ORG_INFO.telegram}`],
};

export const FREE_TYPE_SHORT = { permanent: 'Renews', credits: 'Recurring credits', trial: 'One-time credit', 'open-source': 'Open source' };
export const FREE_TYPE_PHRASE = {
  permanent: 'a free tier that renews',
  credits: 'free credits that renew',
  trial: 'a one-time free credit or trial',
  'open-source': 'open-source software you can run for free',
};

/** True when the entry has enough verified, specific data to deserve an indexed page. */
export function indexableEntry(e, health) {
  if (displayStatus(e, health) !== 'active') return false;
  if (e.free_type === 'open-source') return Boolean(e.open_source?.license && e.open_source?.repo);
  const r = e.requires || {};
  const hasRequirement = [r.account, r.credit_card, r.phone].some((v) => v === true || v === false);
  const hasOwnEvidence = (e.evidence || []).some((x) => baseDomain(x.url) === baseDomain(e.url));
  return Boolean((e.limits || hasRequirement) && hasOwnEvidence);
}

export function robotsMeta(indexable) {
  return indexable ? 'index,follow,max-image-preview:large,max-snippet:-1' : 'noindex,follow';
}

const human = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`;
};
export const humanDate = human;
export const shortDate = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
};

/** The one-sentence answer a page leads with. Used as the first paragraph, meta description and OG text. */
export function answerFor(e) {
  if (e.free_type === 'open-source') return { verdict: 'Yes.', rest: `${e.name} is open source and free to run yourself.` };
  if (e.free_type === 'trial') return { verdict: 'Partly.', rest: `${e.name} gives ${FREE_TYPE_PHRASE.trial}, not a free tier that renews.` };
  return { verdict: 'Yes.', rest: `${e.name} has ${FREE_TYPE_PHRASE[e.free_type]}.` };
}

export function serviceTitle(e, year) {
  return e.free_type === 'open-source'
    ? `Is ${e.name} free? License and how to run it (${year})`
    : `Is ${e.name} free? Free tier, limits and requirements (${year})`;
}

export function serviceDescription(e) {
  const a = answerFor(e);
  const parts = [`${a.verdict} ${a.rest}`];
  if (e.limits) parts.push(`Limits: ${e.limits}.`);
  const r = e.requires || {};
  if (r.credit_card === false) parts.push('No credit card.');
  if (r.credit_card === true) parts.push('Needs a credit card.');
  if (e.last_verified) parts.push(`Checked ${human(e.last_verified)}.`);
  return parts.join(' ').slice(0, 300);
}

export function categoryTitle(c, n, year) {
  return `${c.h1}: ${n} compared, with sources (${year})`;
}

export function breadcrumbLd(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url })),
  };
}

export function homeLd({ total, updated, description }) {
  return [
    {
      '@context': 'https://schema.org',
      '@graph': [
        ORG,
        { '@type': 'WebSite', '@id': `${SITE_URL}/#site`, url: `${SITE_URL}/`, name: 'Awesome Free AI', description, publisher: { '@id': ORG['@id'] }, inLanguage: 'en' },
        {
          '@type': 'Dataset',
          '@id': `${SITE_URL}/#dataset`,
          name: 'Awesome Free AI catalog',
          description: `${total} free AI services with their free limits, requirements, quoted sources and the date each was last checked.`,
          url: `${SITE_URL}/`,
          license: 'https://creativecommons.org/publicdomain/zero/1.0/',
          isAccessibleForFree: true,
          creator: { '@id': ORG['@id'] },
          dateModified: updated,
          keywords: ['free AI', 'free LLM API', 'free AI tools', 'AI free tier', 'OpenAI-compatible API'],
          distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${SITE_URL}/free-ai.json` }],
          sameAs: REPO_URL,
        },
      ],
    },
  ];
}

export function serviceLd(e, c, pageUrl, dateModified) {
  const isCode = e.free_type === 'open-source';
  const thing = isCode
    ? { '@type': 'SoftwareSourceCode', name: e.name, url: e.url, codeRepository: e.open_source?.repo, license: e.open_source?.license, description: e.summary }
    : {
        '@type': 'SoftwareApplication',
        name: e.name,
        url: e.url,
        description: e.summary,
        applicationCategory: ['llm-api', 'embeddings-rag', 'gateways', 'coding', 'hosting', 'gpu-notebooks', 'local', 'agents'].includes(c.id) ? 'DeveloperApplication' : 'MultimediaApplication',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: e.limits || FREE_TYPE_PHRASE[e.free_type] },
      };
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      url: pageUrl,
      name: `Is ${e.name} free?`,
      description: serviceDescription(e),
      dateModified,
      isPartOf: { '@id': `${SITE_URL}/#site` },
      about: thing,
      citation: (e.evidence || []).map((x) => x.url),
    },
    breadcrumbLd([
      ['Awesome Free AI', `${SITE_URL}/`],
      [c.h1, `${SITE_URL}/c/${c.id}/`],
      [e.name, pageUrl],
    ]),
  ];
}

export function categoryLd(c, list, pageUrl) {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      url: pageUrl,
      name: c.h1,
      isPartOf: { '@id': `${SITE_URL}/#site` },
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: list.length,
        itemListElement: list.map((e, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}/s/${e.id}/`, name: e.name })),
      },
    },
    breadcrumbLd([['Awesome Free AI', `${SITE_URL}/`], [c.h1, pageUrl]]),
  ];
}

export function evidenceLabel(x) {
  return x.note || host(x.url);
}
