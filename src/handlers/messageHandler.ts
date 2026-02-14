import { WebClient } from '@slack/web-api';
import { parseCompanyMessage } from '../services/companyParser';
import { enrichCompanyWithApollo, findSimilarCompanies } from '../services/apolloEnrichment';
import { researchCompany, generateLeadEmail, generateSimilarCompanyEmails } from '../services/companyResearch';
import { appendAndUpload } from '../services/excelService';
import { sendStatusUpdate } from '../services/slackNotifier';
import { CompanyRecord, SimilarCompanyRecord } from '../types';

const targetChannelId = process.env.MOLTBOT_CHANNEL_ID!;

export async function handleMessage(
  client: WebClient,
  event: { text?: string; channel?: string; bot_id?: string; subtype?: string },
): Promise<void> {
  if (event.channel !== targetChannelId) return;
  if (event.bot_id || event.subtype) return;

  const text = event.text || '';
  if (!text.trim()) return;

  try {
    // Step 1: AI parse raw message
    await sendStatusUpdate(client, 'Received message — Extracting company data with AI...');

    const companyData = await parseCompanyMessage(text);
    if (!companyData) {
      console.log('AI could not extract company data from message, skipping.');
      await sendStatusUpdate(client, 'Could not extract company data from message. Skipping.');
      return;
    }

    console.log(`Processing company: ${companyData.companyName}`);

    // Step 2: Apollo enrichment (LinkedIn URL, etc.)
    await sendStatusUpdate(
      client,
      `Identified: *${companyData.companyName}* — Fetching LinkedIn via Apollo...`,
    );

    const apolloData = await enrichCompanyWithApollo(companyData.domain);
    console.log(`Apollo enrichment done: LinkedIn=${apolloData.linkedinUrl || 'N/A'}`);

    // Step 3: AI deep research
    await sendStatusUpdate(
      client,
      `Researching *${companyData.companyName}* with AI...`,
    );

    const research = await researchCompany(companyData);
    console.log(`AI research complete for ${companyData.companyName}`);

    // Step 4: AI generate lead email
    await sendStatusUpdate(
      client,
      `Generating outreach email for *${companyData.companyName}*...`,
    );

    const leadEmail = await generateLeadEmail(companyData, research);
    console.log(`Lead email generated: "${leadEmail.subject}"`);

    // Step 5: Apollo find 10 similar companies
    await sendStatusUpdate(
      client,
      `Searching for 10 similar companies via Apollo...`,
    );

    const industry = research.industry || apolloData.industry || '';
    const employeeRange = companyData.employeeRange || apolloData.estimatedEmployees || '';
    const country = companyData.country || '';

    const similarCompanies = await findSimilarCompanies(industry, employeeRange, country);
    console.log(`Found ${similarCompanies.length} similar companies`);

    // Step 6: Generate outreach emails for similar companies
    let similarRecords: SimilarCompanyRecord[] = [];

    if (similarCompanies.length > 0) {
      await sendStatusUpdate(
        client,
        `Generating outreach emails for ${similarCompanies.length} similar companies...`,
      );

      const similarEmails = await generateSimilarCompanyEmails(
        similarCompanies,
        companyData.companyName,
      );

      similarRecords = similarCompanies.map((sc) => {
        const emailData = similarEmails.find((e) => e.name === sc.name);
        return {
          ...sc,
          emailSubject: emailData?.email.subject || '',
          emailBody: emailData?.email.body || '',
          sourceLead: companyData.companyName,
        };
      });

      console.log(`Generated emails for ${similarRecords.length} similar companies`);
    }

    // Step 7: Build Excel (2 sheets) → S3
    await sendStatusUpdate(client, 'Exporting to Excel...');

    const leadRecord: CompanyRecord = {
      ...companyData,
      ...research,
      linkedinUrl: apolloData.linkedinUrl,
      twitterUrl: apolloData.twitterUrl,
      emailSubject: leadEmail.subject,
      emailBody: leadEmail.body,
      dateAdded: new Date().toISOString().split('T')[0],
    };

    const s3Url = await appendAndUpload(leadRecord, similarRecords);
    console.log(`Excel uploaded: ${s3Url}`);

    // Step 8: Final Slack notification
    const linkedinLine = leadRecord.linkedinUrl
      ? `\n*LinkedIn:* ${leadRecord.linkedinUrl}`
      : '';
    const similarLine = similarCompanies.length > 0
      ? `\n*Similar companies found:* ${similarCompanies.length}`
      : '\n_No similar companies found_';

    await sendStatusUpdate(
      client,
      `*Done!* Lead: *${companyData.companyName}*${linkedinLine}${similarLine}\n*Excel Sheet:* ${s3Url}`,
    );
  } catch (error) {
    console.error('Error processing message:', error);
    await sendStatusUpdate(
      client,
      `*Error* processing message: ${(error as Error).message}`,
    );
  }
}
