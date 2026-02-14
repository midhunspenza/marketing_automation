import Anthropic from '@anthropic-ai/sdk';
import { CompanyData } from '../types';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

export async function parseCompanyMessage(rawText: string): Promise<CompanyData | null> {
  if (!rawText || rawText.trim().length < 10) {
    return null;
  }

  const prompt = `Extract company information from this raw Slack message. The message may be in any format — structured, unstructured, or partially formatted. Extract whatever you can find.

Return ONLY a valid JSON object (no markdown, no code fences):
{
  "companyName": "Company name",
  "domain": "company domain/website (without http://)",
  "revenueRange": "revenue range if mentioned, otherwise empty string",
  "employeeRange": "employee count/range if mentioned, otherwise empty string",
  "country": "country if mentioned, otherwise empty string",
  "location": "city/location if mentioned, otherwise empty string"
}

If you cannot identify a company name from the message, return: {"companyName": ""}

Raw message:
${rawText}`;

  try {
    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-5-20250929',
      max_tokens: 512,
      messages: [{ role: 'user', content: prompt }],
    });

    const responseText = (message.content[0] as { type: string; text: string }).text;

    let jsonStr = responseText.trim();
    if (jsonStr.startsWith('```')) {
      jsonStr = jsonStr.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }

    const parsed = JSON.parse(jsonStr);

    if (!parsed.companyName) {
      console.log('AI could not extract company name from message.');
      return null;
    }

    return {
      companyName: parsed.companyName || '',
      domain: parsed.domain || '',
      revenueRange: parsed.revenueRange || '',
      employeeRange: parsed.employeeRange || '',
      country: parsed.country || '',
      location: parsed.location || '',
    };
  } catch (error) {
    console.error('AI parsing failed:', (error as Error).message);
    return null;
  }
}
