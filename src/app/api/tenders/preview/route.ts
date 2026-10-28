import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { extractStructuredPdf } from '@/lib/pdf-extractor';
import { extractTenderRequirements } from '@/lib/analysis-engine';

/**
 * POST /api/tenders/preview
 * Extracts and returns tender requirements from uploaded PDF files without saving to DB.
 * Used by the upload wizard Step 1 → Step 2 to pre-populate the requirements review list.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
    }

    const formData = await req.formData();
    const title = (formData.get('title') as string) || '';
    const organization = (formData.get('organization') as string) || '';
    const tenderReference = (formData.get('tenderReference') as string) || '';
    const directText = (formData.get('extractedText') as string) || '';

    const rawFiles = formData.getAll('files') as File[];

    let combinedText = directText.trim();

    // Extract text from each uploaded PDF
    for (const file of rawFiles) {
      if (!file || file.size === 0) continue;
      try {
        const buffer = Buffer.from(await file.arrayBuffer());
        const parsed = await extractStructuredPdf(buffer);
        if (parsed.text && parsed.text.trim().length > 0) {
          const docSegment = `--- Document: ${file.name} ---\n${parsed.text.trim()}`;
          combinedText = combinedText ? `${combinedText}\n\n${docSegment}` : docSegment;
        } else if (parsed.isScanned) {
          console.warn(`[Preview] Scanned PDF detected: ${file.name}`);
        }
      } catch (err) {
        console.warn(`[Preview] Failed to extract from ${file.name}:`, err);
      }
    }

    if (!combinedText || combinedText.trim().length < 20) {
      return NextResponse.json(
        { error: 'Could not extract text from the uploaded document(s). Please use a searchable PDF or paste the tender clauses directly.' },
        { status: 400 }
      );
    }

    // Extract structured requirements from the combined text
    const requirements = extractTenderRequirements(combinedText, {
      title: title.trim(),
      organization: organization.trim(),
      tenderReference: tenderReference.trim(),
    });

    return NextResponse.json({ success: true, requirements, extractedText: combinedText });
  } catch (err) {
    console.error('[Tender Preview Error]', err);
    return NextResponse.json({ error: 'Failed to preview tender requirements.' }, { status: 500 });
  }
}

