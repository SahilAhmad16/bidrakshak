import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { dbStore } from '@/lib/db';
import { extractStructuredPdf } from '@/lib/pdf-extractor';
import { DocumentItem, ApplicationStatus } from '@/types';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Please log in to apply for this tender.' }, { status: 401 });
    }

    const { id: tenderId } = await context.params;
    const tender = await dbStore.findTenderById(tenderId);

    if (!tender) {
      return NextResponse.json({ error: 'Target tender not found.' }, { status: 404 });
    }

    // Check publication status
    if (tender.status !== 'Published' && tender.status !== ('Completed' as any)) {
      return NextResponse.json(
        { error: 'This tender is currently not accepting applications (status is Draft or Closed).' },
        { status: 400 }
      );
    }

    // Enforce submission deadline on backend
    if (tender.submissionDeadline) {
      const deadlineDate = new Date(tender.submissionDeadline);
      // set to end of day
      deadlineDate.setHours(23, 59, 59, 999);
      if (Date.now() > deadlineDate.getTime()) {
        return NextResponse.json(
          { error: `The submission deadline (${tender.submissionDeadline}) for this tender has passed. Applications are closed.` },
          { status: 400 }
        );
      }
    }

    const formData = await req.formData();
    const bidderName = (formData.get('bidderName') as string) || user.name || '';
    const companyPan = (formData.get('companyPan') as string) || '';
    const companyGstin = (formData.get('companyGstin') as string) || '';
    const companyUdyam = (formData.get('companyUdyam') as string) || '';
    const companyTurnover = (formData.get('companyTurnover') as string) || '';
    const directText = (formData.get('extractedText') as string) || '';
    const isDraft = formData.get('isDraft') === 'true';

    const status: ApplicationStatus = isDraft ? 'Application Draft' : 'Submitted';

    if (!bidderName.trim()) {
      return NextResponse.json({ error: 'Please enter a valid company / bidder name.' }, { status: 400 });
    }

    const rawFiles = formData.getAll('files') as File[];
    const singleFile = formData.get('file') as File | null;
    const files: File[] = rawFiles.length > 0 ? rawFiles : (singleFile ? [singleFile] : []);

    if (files.length > 10) {
      return NextResponse.json({ error: 'Maximum 10 PDF documents allowed per application submittal.' }, { status: 400 });
    }

    if (!isDraft && files.length === 0 && (!directText || directText.trim().length < 5)) {
      // Allow submission with only company registration details (no PDF) for partial bid tracking
      // The analysis engine will mark all requirements as 'Missing Evidence'
    }

    const documents: DocumentItem[] = [];

    // Process all uploaded PDFs
    for (const file of files) {
      const fileName = file.name || 'bidder_document.pdf';
      const lowerName = fileName.toLowerCase();

      if (!lowerName.endsWith('.pdf') && file.type !== 'application/pdf') {
        documents.push({
          fileName,
          fileReference: fileName,
          extractedText: '',
          status: 'Failed',
          fileSize: file.size,
        });
        continue;
      }

      if (file.size > 25 * 1024 * 1024) {
        documents.push({
          fileName,
          fileReference: fileName,
          extractedText: '',
          status: 'Failed',
          fileSize: file.size,
        });
        continue;
      }

      try {
        const buffer = Buffer.from(await file.arrayBuffer());
        const parsed = await extractStructuredPdf(buffer);
        if (parsed.text && parsed.text.trim().length > 0) {
          documents.push({
            fileName,
            fileReference: fileName,
            extractedText: parsed.text.trim(),
            status: 'Processed',
            fileSize: file.size,
            pages: parsed.pages,
            pageCount: parsed.pageCount,
            isScanned: parsed.isScanned,
            hasUnreadableText: parsed.hasUnreadableText,
          });
        } else {
          documents.push({
            fileName,
            fileReference: fileName,
            extractedText: '',
            status: parsed.isScanned ? 'Processed' : 'Failed',
            fileSize: file.size,
            pages: parsed.pages,
            pageCount: parsed.pageCount,
            isScanned: parsed.isScanned,
            hasUnreadableText: true,
          });
        }
      } catch (err) {
        console.warn(`[Application Upload] PDF extraction error for ${fileName}:`, err);
        documents.push({
          fileName,
          fileReference: fileName,
          extractedText: '',
          status: 'Failed',
          fileSize: file.size,
        });
      }
    }

    // Prepend verified form credentials to extracted text so official statutory inputs are always matched
    const credLines: string[] = [`--- Bidder Profile & Registered Credentials ---`];
    credLines.push(`BIDDER / COMPANY: ${bidderName.trim()}`);
    if (companyPan) credLines.push(`PAN: ${companyPan.trim().toUpperCase()}`);
    if (companyGstin) credLines.push(`GSTIN: ${companyGstin.trim().toUpperCase()}`);
    if (companyUdyam) credLines.push(`UDYAM / MSME REGISTRATION: ${companyUdyam.trim().toUpperCase()}`);
    if (companyTurnover) credLines.push(`ANNUAL FINANCIAL TURNOVER: ${companyTurnover.trim()}`);
    if (directText.trim()) credLines.push(`STATEMENT: ${directText.trim()}`);

    const processedDocs = documents.filter((d) => d.status === 'Processed' && d.extractedText);
    const docSegments = processedDocs.map((d) => `--- Document: ${d.fileName} ---\n${d.extractedText}`);

    let extractedText = credLines.join('\n');
    if (docSegments.length > 0) {
      extractedText = `${extractedText}\n\n${docSegments.join('\n\n')}`;
    } else if (documents.some((d) => d.isScanned)) {
      extractedText = `${extractedText}\n\nNote: Scanned photocopy documents attached. Original physical seals/signatures require manual inspection.`;
    }

    try {
      const application = await dbStore.createApplication({
        tenderId,
        tenderTitle: tender.title,
        tenderReference: tender.tenderReference,
        tenderDeadline: tender.submissionDeadline,
        bidderId: user.id,
        bidderName: bidderName.trim(),
        bidderEmail: user.email,
        companyPan: companyPan.trim(),
        companyGstin: companyGstin.trim(),
        companyUdyam: companyUdyam.trim(),
        companyTurnover: companyTurnover.trim(),
        documents,
        extractedText,
        status,
      });

      return NextResponse.json({
        success: true,
        application,
        message: isDraft
          ? 'Application saved as Draft.'
          : 'Application submitted successfully! It is now queued for verification.',
      });
    } catch (createErr: any) {
      return NextResponse.json(
        { error: createErr.message || 'Failed to submit application.' },
        { status: 400 }
      );
    }
  } catch (err) {
    console.error('[Apply for Tender Error]', err);
    return NextResponse.json({ error: 'Failed to process application.' }, { status: 500 });
  }
}
