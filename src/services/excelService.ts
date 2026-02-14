import * as XLSX from 'xlsx';
import * as AWS from 'aws-sdk';
import { CompanyRecord, SimilarCompanyRecord } from '../types';

const s3 = new AWS.S3({
  region: process.env.AWS_REGION,
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
});

const BUCKET = process.env.S3_BUCKET!;
const EXCEL_KEY = process.env.S3_EXCEL_KEY || 'moltbot_companies.xlsx';

const LEAD_HEADERS = [
  'Company Name', 'Domain', 'LinkedIn URL', 'Twitter URL',
  'Revenue Range', 'Employee Range', 'Country', 'Location',
  'Industry', 'Website', 'HQ Location', 'Founded Year',
  'Description', 'Key Products/Services', 'Telecom Relevance', 'Recent News',
  'Email Subject', 'Email Body', 'Date Added',
];

const SIMILAR_HEADERS = [
  'Company Name', 'Domain', 'LinkedIn URL',
  'Industry', 'Employee Count', 'Location',
  'Email Subject', 'Email Body', 'Source Lead',
];

function leadToRow(r: CompanyRecord): string[] {
  return [
    r.companyName, r.domain, r.linkedinUrl, r.twitterUrl,
    r.revenueRange, r.employeeRange, r.country, r.location,
    r.industry, r.website, r.hqLocation, r.foundedYear,
    r.description, r.keyProducts, r.telecomRelevance, r.recentNews,
    r.emailSubject, r.emailBody, r.dateAdded,
  ];
}

function similarToRow(r: SimilarCompanyRecord): string[] {
  return [
    r.name, r.domain, r.linkedinUrl,
    r.industry, r.employeeCount, r.location,
    r.emailSubject, r.emailBody, r.sourceLead,
  ];
}

async function downloadExistingExcel(): Promise<XLSX.WorkBook | null> {
  try {
    const data = await s3
      .getObject({ Bucket: BUCKET, Key: EXCEL_KEY })
      .promise();
    return XLSX.read(data.Body as Buffer, { type: 'buffer' });
  } catch (err: any) {
    if (err.code === 'NoSuchKey' || err.code === 'NoSuchBucket') {
      return null;
    }
    throw err;
  }
}

function appendRowToSheet(
  worksheet: XLSX.WorkSheet,
  row: string[],
): void {
  const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
  const newRow = range.e.r + 1;
  row.forEach((value, colIdx) => {
    const cell = XLSX.utils.encode_cell({ r: newRow, c: colIdx });
    worksheet[cell] = { t: 's', v: value };
  });
  range.e.r = newRow;
  if (row.length - 1 > range.e.c) {
    range.e.c = row.length - 1;
  }
  worksheet['!ref'] = XLSX.utils.encode_range(range);
}

function ensureSheet(
  workbook: XLSX.WorkBook,
  sheetName: string,
  headers: string[],
): XLSX.WorkSheet {
  if (workbook.SheetNames.includes(sheetName)) {
    return workbook.Sheets[sheetName];
  }
  const ws = XLSX.utils.aoa_to_sheet([headers]);
  ws['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 2, 20) }));
  XLSX.utils.book_append_sheet(workbook, ws, sheetName);
  return ws;
}

export async function appendAndUpload(
  lead: CompanyRecord,
  similarCompanies: SimilarCompanyRecord[],
): Promise<string> {
  let workbook = await downloadExistingExcel();

  if (!workbook) {
    workbook = XLSX.utils.book_new();
  }

  // Sheet 1: Lead Company
  const leadSheet = ensureSheet(workbook, 'Lead Companies', LEAD_HEADERS);
  appendRowToSheet(leadSheet, leadToRow(lead));

  // Sheet 2: Similar Companies
  const similarSheet = ensureSheet(workbook, 'Similar Companies', SIMILAR_HEADERS);
  for (const sc of similarCompanies) {
    appendRowToSheet(similarSheet, similarToRow(sc));
  }

  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

  // Ensure bucket exists
  try {
    await s3.headBucket({ Bucket: BUCKET }).promise();
  } catch {
    await s3.createBucket({ Bucket: BUCKET }).promise();
  }

  const uploadResult = await s3
    .upload({
      Bucket: BUCKET,
      Key: EXCEL_KEY,
      Body: buffer,
      ContentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    .promise();

  return uploadResult.Location;
}
