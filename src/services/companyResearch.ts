import Anthropic from '@anthropic-ai/sdk';
import { CompanyData, ResearchResult, OutreachEmail, SimilarCompany } from '../types';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const SPENZA_CONTEXT = `Spenza is a telecom/SIM management platform that helps businesses manage SIM cards, mobile plans, IoT connectivity, and data usage across their workforce and devices. Spenza provides centralized control over telecom expenses, automated plan optimization, real-time usage monitoring, and multi-carrier management for enterprises with distributed teams or IoT deployments.`;

export async function researchCompany(company: CompanyData): Promise<ResearchResult> {
  const prompt = `Research the following company and return ONLY a valid JSON object (no markdown, no code fences).

Company Name: ${company.companyName}
Company Domain: ${company.domain}
Known Revenue Range: ${company.revenueRange}
Known Employee Range: ${company.employeeRange}
Country: ${company.country}
Location: ${company.location}

Return this exact JSON structure:
{
  "industry": "Primary industry/sector",
  "website": "Official website URL",
  "hqLocation": "Headquarters city, country",
  "foundedYear": "Year founded or 'Unknown'",
  "description": "2-3 sentence company description",
  "keyProducts": "Main products/services (comma-separated)",
  "telecomRelevance": "How this company relates to telecom, IoT, SIM cards, or connectivity. If not relevant, say 'No direct telecom relevance'",
  "recentNews": "1-2 recent notable developments or 'No recent news available'"
}`;

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-5-20250929',
    max_tokens: 1024,
    messages: [{ role: 'user', content: prompt }],
  });

  const responseText = (message.content[0] as { type: string; text: string }).text;

  let jsonStr = responseText.trim();
  if (jsonStr.startsWith('```')) {
    jsonStr = jsonStr.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
  }

  try {
    return JSON.parse(jsonStr) as ResearchResult;
  } catch {
    console.error('Failed to parse AI research response, using fallback.');
    return {
      industry: 'Unknown',
      website: company.domain ? `https://${company.domain}` : 'Unknown',
      hqLocation: `${company.location}, ${company.country}`,
      foundedYear: 'Unknown',
      description: `${company.companyName} is a company based in ${company.country}.`,
      keyProducts: 'Unknown',
      telecomRelevance: 'Unknown',
      recentNews: 'No recent news available',
    };
  }
}

export async function generateLeadEmail(
  company: CompanyData,
  research: ResearchResult,
): Promise<OutreachEmail> {
  const prompt = `You are a sales email writer for Spenza. Write a personalized cold outreach email to this company explaining why Spenza can help them.

About Spenza:
${SPENZA_CONTEXT}

Target Company:
- Name: ${company.companyName}
- Industry: ${research.industry}
- Description: ${research.description}
- Key Products: ${research.keyProducts}
- Telecom Relevance: ${research.telecomRelevance}
- Employee Range: ${company.employeeRange}
- Location: ${company.country}

Write a compelling, personalized email that:
1. Shows you understand their business
2. Connects their needs to Spenza's telecom/SIM management capabilities
3. Highlights specific benefits relevant to their industry
4. Keeps it concise (under 150 words for the body)

Return ONLY a valid JSON object (no markdown, no code fences):
{
  "subject": "Email subject line",
  "body": "Full email body text"
}`;

  try {
    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-5-20250929',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    });

    const responseText = (message.content[0] as { type: string; text: string }).text;
    let jsonStr = responseText.trim();
    if (jsonStr.startsWith('```')) {
      jsonStr = jsonStr.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }
    return JSON.parse(jsonStr) as OutreachEmail;
  } catch (error) {
    console.error('Failed to generate lead email:', (error as Error).message);
    return {
      subject: `How Spenza can help ${company.companyName} manage telecom`,
      body: `Hi,\n\nI noticed ${company.companyName} operates in the ${research.industry} space. At Spenza, we help companies like yours manage SIM cards, mobile plans, and IoT connectivity more efficiently.\n\nWould love to show you how we can help.\n\nBest regards`,
    };
  }
}

export async function generateSimilarCompanyEmails(
  companies: SimilarCompany[],
  sourceLeadName: string,
): Promise<{ name: string; email: OutreachEmail }[]> {
  if (companies.length === 0) return [];

  const companiesList = companies
    .map((c, i) => `${i + 1}. ${c.name} (${c.industry}, ${c.employeeCount} employees, ${c.location})`)
    .join('\n');

  const prompt = `You are a sales email writer for Spenza. Write personalized cold outreach emails to each of these companies explaining why Spenza can help them.

About Spenza:
${SPENZA_CONTEXT}

These companies are similar to ${sourceLeadName} (a recent inbound lead). Write a brief, personalized email for each.

Companies:
${companiesList}

For each company, the email should:
1. Be personalized to their industry and size
2. Connect their likely telecom/connectivity needs to Spenza
3. Be concise (under 100 words body)

Return ONLY a valid JSON array (no markdown, no code fences):
[
  { "name": "Company Name", "subject": "Email subject", "body": "Email body" },
  ...
]`;

  try {
    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-5-20250929',
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    });

    const responseText = (message.content[0] as { type: string; text: string }).text;
    let jsonStr = responseText.trim();
    if (jsonStr.startsWith('```')) {
      jsonStr = jsonStr.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }

    const results = JSON.parse(jsonStr) as { name: string; subject: string; body: string }[];
    return results.map((r) => ({
      name: r.name,
      email: { subject: r.subject, body: r.body },
    }));
  } catch (error) {
    console.error('Failed to generate similar company emails:', (error as Error).message);
    return companies.map((c) => ({
      name: c.name,
      email: {
        subject: `How Spenza can help ${c.name} with telecom management`,
        body: `Hi,\n\nCompanies in ${c.industry} like ${c.name} often face challenges managing their telecom infrastructure. Spenza helps streamline SIM management, mobile plans, and IoT connectivity.\n\nBest regards`,
      },
    }));
  }
}
