export interface CompanyData {
  companyName: string;
  domain: string;
  revenueRange: string;
  employeeRange: string;
  country: string;
  location: string;
}

export interface ApolloEnrichment {
  linkedinUrl: string;
  twitterUrl: string;
  websiteUrl: string;
  foundedYear: string;
  estimatedEmployees: string;
  annualRevenue: string;
  industry: string;
  city: string;
  state: string;
}

export interface ResearchResult {
  industry: string;
  website: string;
  hqLocation: string;
  foundedYear: string;
  description: string;
  keyProducts: string;
  telecomRelevance: string;
  recentNews: string;
}

export interface OutreachEmail {
  subject: string;
  body: string;
}

export interface CompanyRecord extends CompanyData, ResearchResult {
  linkedinUrl: string;
  twitterUrl: string;
  emailSubject: string;
  emailBody: string;
  dateAdded: string;
}

export interface SimilarCompany {
  name: string;
  domain: string;
  linkedinUrl: string;
  industry: string;
  employeeCount: string;
  location: string;
}

export interface SimilarCompanyRecord extends SimilarCompany {
  emailSubject: string;
  emailBody: string;
  sourceLead: string;
}
