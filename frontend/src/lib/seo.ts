import { useEffect } from 'react';

export interface PageSeoOptions {
  title: string;
  description: string;
  canonicalPath?: string;
  ogType?: 'website' | 'article';
  jsonLd?: Record<string, unknown> | null;
}

export interface JobPostingSeoInput {
  slug: string;
  title: string;
  department: string;
  location: string;
  workMode: string;
  employmentType: string;
  description: string;
  requirements: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  publishedAt: string | null;
  closingAt?: string | null;
  companyName: string;
}

const DEFAULT_TITLE = 'Smart Recruitment ATS';
const DEFAULT_DESCRIPTION =
  'Smart Recruitment ATS: search open positions, submit applications, schedule interviews, and track hiring workflows.';
const JSONLD_SCRIPT_ID = 'ats-page-jsonld';

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string) {
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function buildJobPostingJsonLd(
  job: JobPostingSeoInput,
  origin: string,
): Record<string, unknown> {
  const cleanDescription = `${job.description}\n\nRequirements:\n${job.requirements}`
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1500);

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: cleanDescription,
    employmentType: job.employmentType,
    url: `${origin.replace(/\/+$/, '')}/jobs/${job.slug}`,
    hiringOrganization: {
      '@type': 'Organization',
      name: job.companyName,
    },
    jobLocation: {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        addressLocality: job.location,
      },
    },
  };

  if (job.publishedAt) {
    schema.datePosted = job.publishedAt;
  }
  if (job.closingAt) {
    schema.validThrough = job.closingAt;
  }
  if (job.workMode === 'REMOTE') {
    schema.jobLocationType = 'TELECOMMUTE';
  }
  if (job.salaryMin != null || job.salaryMax != null) {
    const value: Record<string, unknown> = {
      '@type': 'QuantitativeValue',
      unitText: 'YEAR',
    };
    if (job.salaryMin != null) value.minValue = job.salaryMin;
    if (job.salaryMax != null) value.maxValue = job.salaryMax;
    schema.baseSalary = {
      '@type': 'MonetaryAmount',
      currency: job.salaryCurrency || 'INR',
      value,
    };
  }

  return schema;
}

export function usePageSeo({
  title,
  description,
  canonicalPath,
  ogType = 'website',
  jsonLd = null,
}: PageSeoOptions) {
  const jsonLdSerialized = jsonLd ? JSON.stringify(jsonLd) : null;

  useEffect(() => {
    const envPublicUrl = import.meta.env.VITE_PUBLIC_URL?.trim();
    const cleanOrigin = (envPublicUrl || window.location.origin).replace(/\/+$/, '');
    const normalizedPath = canonicalPath
      ? canonicalPath.startsWith('/')
        ? canonicalPath
        : `/${canonicalPath}`
      : window.location.pathname;
    const canonicalUrl = `${cleanOrigin}${normalizedPath}`;

    document.title = title;
    upsertMetaTag('name', 'description', description);
    upsertMetaTag('property', 'og:title', title);
    upsertMetaTag('property', 'og:description', description);
    upsertMetaTag('property', 'og:type', ogType);
    upsertMetaTag('property', 'og:url', canonicalUrl);
    upsertCanonicalLink(canonicalUrl);

    const existingScript = document.getElementById(JSONLD_SCRIPT_ID);
    if (jsonLdSerialized) {
      const script = existingScript ?? document.createElement('script');
      script.id = JSONLD_SCRIPT_ID;
      script.setAttribute('type', 'application/ld+json');
      script.textContent = jsonLdSerialized;
      if (!existingScript) {
        document.head.appendChild(script);
      }
    } else if (existingScript) {
      existingScript.remove();
    }

    return () => {
      const scriptToClean = document.getElementById(JSONLD_SCRIPT_ID);
      if (scriptToClean) {
        scriptToClean.remove();
      }
      document.title = DEFAULT_TITLE;
      upsertMetaTag('name', 'description', DEFAULT_DESCRIPTION);
    };
  }, [title, description, canonicalPath, ogType, jsonLdSerialized]);
}
