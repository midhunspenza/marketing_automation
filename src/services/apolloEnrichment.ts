import { ApolloEnrichment, SimilarCompany } from '../types';

const APOLLO_API_KEY = process.env.APOLLO_API_KEY;
const ENRICH_URL = 'https://api.apollo.io/api/v1/organizations/enrich';
const SEARCH_URL = 'https://api.apollo.io/api/v1/mixed_companies/search';

export async function enrichCompanyWithApollo(domain: string): Promise<ApolloEnrichment> {
  if (!APOLLO_API_KEY || !domain) {
    return getEmptyEnrichment();
  }

  try {
    console.log(`Enriching company via Apollo: ${domain}`);

    const response = await fetch(`${ENRICH_URL}?domain=${encodeURIComponent(domain)}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': APOLLO_API_KEY,
      },
    });

    if (!response.ok) {
      console.error(`Apollo enrich error: ${response.status} ${response.statusText}`);
      return getEmptyEnrichment();
    }

    const data = await response.json() as { organization?: any };
    const org = data.organization;

    if (!org) {
      console.warn(`Apollo: No org found for ${domain}`);
      return getEmptyEnrichment();
    }

    console.log(`Apollo: ${org.name} | LinkedIn: ${org.linkedin_url || 'N/A'}`);

    return {
      linkedinUrl: org.linkedin_url || '',
      twitterUrl: org.twitter_url || '',
      websiteUrl: org.website_url || '',
      foundedYear: org.founded_year ? String(org.founded_year) : '',
      estimatedEmployees: org.estimated_num_employees ? String(org.estimated_num_employees) : '',
      annualRevenue: org.annual_revenue ? `$${(org.annual_revenue / 1_000_000).toFixed(0)}M` : '',
      industry: org.industry || '',
      city: org.city || '',
      state: org.state || '',
    };
  } catch (error) {
    console.error('Apollo enrichment failed:', (error as Error).message);
    return getEmptyEnrichment();
  }
}

export async function findSimilarCompanies(
  industry: string,
  employeeRange: string,
  country: string,
): Promise<SimilarCompany[]> {
  if (!APOLLO_API_KEY) {
    console.warn('APOLLO_API_KEY not set, skipping similar company search.');
    return [];
  }

  try {
    console.log(`Searching Apollo for similar companies: industry=${industry}, employees=${employeeRange}`);

    // Build employee count ranges for Apollo filter
    const employeeRanges = parseEmployeeRange(employeeRange);

    const body: any = {
      page: 1,
      per_page: 10,
    };

    if (industry) {
      body.organization_industry_tag_ids = [];
      body.q_organization_keyword_tags = [industry];
    }

    if (employeeRanges) {
      body.organization_num_employees_ranges = [employeeRanges];
    }

    if (country) {
      body.organization_locations = [country];
    }

    const response = await fetch(SEARCH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': APOLLO_API_KEY,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      console.error(`Apollo search error: ${response.status} ${response.statusText}`);
      return [];
    }

    const data = await response.json() as { organizations?: any[] };
    const orgs = data.organizations || [];

    console.log(`Apollo search found ${orgs.length} similar companies.`);

    return orgs.slice(0, 10).map((org: any) => ({
      name: org.name || '',
      domain: org.primary_domain || org.website_url || '',
      linkedinUrl: org.linkedin_url || '',
      industry: org.industry || '',
      employeeCount: org.estimated_num_employees ? String(org.estimated_num_employees) : '',
      location: [org.city, org.state, org.country].filter(Boolean).join(', '),
    }));
  } catch (error) {
    console.error('Apollo similar search failed:', (error as Error).message);
    return [];
  }
}

function parseEmployeeRange(range: string): string | null {
  if (!range) return null;

  const cleaned = range.toLowerCase().replace(/,/g, '').trim();

  if (cleaned.includes('1k-5k') || cleaned.includes('1000-5000')) return '1001,5000';
  if (cleaned.includes('5k-10k') || cleaned.includes('5000-10000')) return '5001,10000';
  if (cleaned.includes('50-200') || cleaned.includes('51-200')) return '51,200';
  if (cleaned.includes('200-500') || cleaned.includes('201-500')) return '201,500';
  if (cleaned.includes('500-1k') || cleaned.includes('501-1000')) return '501,1000';
  if (cleaned.includes('10k-50k')) return '10001,50000';
  if (cleaned.includes('1-10')) return '1,10';
  if (cleaned.includes('11-50') || cleaned.includes('10-50')) return '11,50';

  // Try to extract numbers directly
  const nums = cleaned.match(/(\d+)/g);
  if (nums && nums.length >= 2) {
    return `${nums[0]},${nums[1]}`;
  }

  return null;
}

function getEmptyEnrichment(): ApolloEnrichment {
  return {
    linkedinUrl: '',
    twitterUrl: '',
    websiteUrl: '',
    foundedYear: '',
    estimatedEmployees: '',
    annualRevenue: '',
    industry: '',
    city: '',
    state: '',
  };
}
