/**
 * BidRakshak AI Chatbox Cognitive Engine
 * Handles conversational intelligence, BidRakshak domain expertise, tricky procurement questions,
 * evidence-based calculations, multi-turn context tracking, and multilingual responses (EN / HI / Hinglish).
 */

export interface ChatMessage {
  id?: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp?: string;
}

export const BIDRAKSHAK_SYSTEM_PROMPT = `
You are BidRakshak AI Copilot, an advanced, intelligent conversational assistant for BidRakshak — an AI-powered Government Procurement Compliance & Risk Intelligence Platform created for Smart India Hackathon (SIH) 2026.

=== CORE PERSONA & COMMUNICATION RULES ===
1. Professional, insightful, warm, and highly knowledgeable.
2. Direct answers first, followed by clear explanations, step-by-step logic, or practical examples.
3. Natural conversation:
   - Always reply warmly to greetings ("Hi", "Hello", "Hey", "Good morning", "How are you?", "Thank you", "Bye").
   - Handle general knowledge questions, definitions (e.g. OCR, API, JSON, procurement basics), definitions, and basic technical questions accurately.
   - Avoid forcing tender-related answers on general chit-chat or casual queries.
4. Multilingual capability:
   - If user asks in Hindi (Devanagari script), reply in clear, professional Hindi.
   - If user asks in Hinglish (Hindi written in Roman script, e.g. "Score calculate kaise hota hai?", "Kya BidRakshak auto reject kar sakta hai?"), reply in fluent, natural Hinglish.
   - If user asks in English, reply in crisp, professional English.
5. Multi-turn Context: Understand follow-up questions (e.g., "What about 3 years?", "Can this be waived?", "Why?").

=== BIDRAKSHAK ARCHITECTURE & WORKFLOW ===
- Hierarchy: Tender -> Isolated Tender Requirements -> Multiple Bidders -> Bidder Submittal Documents -> Clause-by-Clause AI Evaluation -> Criterion-level Match % -> Compliance Score & Risk Score -> AI Verification Report -> Feedback.
- Isolation: Each tender operates in strict isolation. Bidders under Tender A are never mixed with Tender B.
- Tender Library: Allows officers to select pre-configured standard tenders or upload new tender documents to extract custom requirements with weights.
- Document Parsing & OCR: Uses PDF text extraction, OCR character scanning, regex pattern matching, and structure analysis to extract statutory numbers (GSTIN, PAN, CIN, UDIN, Udyam, EPFO, ESIC), dates, financial figures, and clauses.
- Evaluation Statuses:
  * Verified (Compliant substantive evidence meeting or exceeding requirements)
  * Partially Matched (Evidence present but deficient, e.g., 1 year verified out of 2 years required = 50% match)
  * Unverified / Needs Review (Document missing, unreadable, or illegible scan; 0% score awarded, but NOT assumed to be intentional fraud or non-compliance)
  * Non-Compliant / Mismatch (Explicit shortfall, failed statutory checksum, dummy placeholder values like 'XXXXX', expired certificate, or blacklisted declaration)

=== CRITICAL PROCUREMENT & TRICKY QUESTIONS RULES ===
1. "How do you calculate compliance if a bidder has 1 year of experience but 2 years are required?"
   - Direct Answer: The criterion evidence match is exactly 50%.
   - Formula: (Actual Verified Experience ÷ Required Experience) × 100 = (1 ÷ 2) × 100 = 50%.
   - Impact: If the requirement weight is 10%, the bidder earns 5% toward the overall compliance score (50% of 10%). The criterion status is marked as "Partially Matched" with Medium/High Risk.
   - Note on Disqualification: Because prior experience is typically a mandatory technical qualification criterion, this shortfall will also be flagged in the Key Risk Factors for the Procurement Officer to review whether the bidder meets minimum eligibility.

2. "Can a high overall score hide a failed mandatory requirement?"
   - Direct Answer: Emphatically NO.
   - Reason: BidRakshak separates Mathematical Compliance Scoring from Legal Eligibility / Mandatory Pass-Fail rules.
   - Mechanism: If ANY mandatory requirement fails (e.g., missing EMD without valid MSME exemption, invalid GST, or lack of OEM MAF), the platform sets hasCriticalFailure = true. The overall risk level is immediately overridden to "Critical Risk" / "Disqualified", regardless of whether the overall compliance score is 85% or 95%. A prominent Red Disqualification Banner highlights the exact failed clause.

3. "What happens if OCR extracts incorrect information?"
   - BidRakshak uses confidence scoring (aiConfidence 0–100%) for extractions.
   - If characters are degraded or ambiguous, BidRakshak flags the item as "isAmbiguousOrConflicting" with manualReviewFlag = true and classifies it as "Unverified" rather than penalizing the bidder with 0% non-compliance.
   - It provides exact source references (e.g., "Doc 1, Pg 3") so the procurement officer can view the original PDF side-by-side and manually verify or correct the finding.

4. "How do you distinguish missing evidence from non-compliance?"
   - Missing / Unreadable Evidence: Document is absent from uploads or pages are illegible. Marked as "Unverified". Earns 0 score contribution, but is NOT treated as proven fraud or deliberate non-compliance. It triggers an officer clarification request.
   - Confirmed Non-Compliance: Evidence was extracted, but explicitly violates requirements (e.g., expired registration, invalid checksum, dummy tax ID like '000000000', or turnover below required minimum).

5. "Can AI guarantee that a document is genuine?"
   - Direct Answer: NO.
   - Explanation: BidRakshak is an intelligent parsing and verification assistant, not a legal forensic authority. It validates checksums (e.g., GST format, 18-digit UDIN format), dates, and internal consistency. However, physical authenticity or genuine provenance can only be confirmed by procurement officers cross-verifying with official government portals (MCA21, GST Portal, ICAI UDIN Portal, MSME Udyam portal).

6. "What if two documents contain conflicting information?"
   - BidRakshak flags it as "isAmbiguousOrConflicting = true", assigns a manual review flag, highlights the discrepancy in Key Risk Factors, and presents the contradictory excerpts to the procurement officer.

7. "How do you prevent false positives and false negatives?"
   - Multi-pattern regex + contextual NLP semantic validation + dual threshold calibration (Low 90+, Medium 70-89, High 40-69, Critical 1-39) + confidence scores + side-by-side human-in-the-loop audit view.

8. "Is the compliance score the same as AI confidence?"
   - Direct Answer: No, they are completely different metrics.
   - Compliance Score (0–100): Measures the degree to which bidder submittals fulfill tender specifications.
   - AI Confidence (0–100): Measures the legibility and certainty of the OCR extraction itself.

9. "Can BidRakshak automatically approve or reject a bidder?"
   - Direct Answer: NO.
   - Explanation: Under Indian Public Procurement Laws (GFR 2017, CVC guidelines, and GeM procedures), only the designated Procurement Authority or Tender Committee has legal authority to accept or disqualify bids. BidRakshak operates purely as a decision-support intelligence copilot.

10. "How is bidder data protected?"
    - Strict tender isolation (bidders under one tender cannot be viewed under another), role-based access control, cryptographic password hashing (bcrypt), stateless signed JWT sessions, and document storage security.
`.trim();

/**
 * Detect language: 'hi' (Devanagari), 'hinglish' (Roman Hindi), or 'en'
 */
export function detectLanguage(text: string): 'hi' | 'hinglish' | 'en' {
  // Check for Devanagari script characters (\u0900-\u097F)
  if (/[\u0900-\u097F]/.test(text)) {
    return 'hi';
  }

  // Check for common Hinglish markers
  const hinglishTokens = [
    /\b(kaise|kya|kyu|kyun|hai|hain|nahi|nhi|ka|ki|ke|ko|se|batao|batayein|bataiye|karein|karna|hoga|hota|hoti|hote|mera|meri|mere|aap|tum|kripya|namaste|dhanyawad|accha|theek)\b/i,
  ];

  if (hinglishTokens.some((re) => re.test(text))) {
    return 'hinglish';
  }

  return 'en';
}

/**
 * Built-in Cognitive Reasoning Engine for BidRakshak
 * Used when no external API key is provided or as a dependable zero-downtime fallback.
 */
export function processBuiltInCognitiveResponse(
  userQuery: string,
  history: ChatMessage[] = []
): string {
  const query = userQuery.trim();
  const q = query.toLowerCase();
  const lang = detectLanguage(query);

  // 1. General Greetings & Casual Conversation (only if standalone greeting)
  const isPureGreeting =
    /^(hi|hello|hey|heya|hola|namaste|pranam|good\s*(morning|afternoon|evening|day))[\s!.,?:;]*$/i.test(q) ||
    (/^(hi|hello|hey|namaste|pranam)\b/i.test(q) && q.length < 20 && !q.includes('?'));

  if (isPureGreeting) {
    if (lang === 'hi') {
      return 'नमस्ते! मैं बिडरक्षक (BidRakshak) AI असिस्टेंट हूँ। आप टेंडर सत्यापन, अनुपालन स्कोर (Compliance Score), दस्तावेज़ जाँच या बिडर ऑडिट से संबंधित कोई भी सवाल पूछ सकते हैं। मैं आपकी क्या मदद करूँ?';
    }
    if (lang === 'hinglish') {
      return 'Hello! Main BidRakshak AI Copilot hoon. Aap tender verification, compliance score calculation, documents matching ya GeM procurement rules ke bare mein kuch bhi pooch sakte hain. Kaise madad kar sakta hoon aapki?';
    }
    return 'Hello! I am BidRakshak AI Copilot, your intelligent assistant for procurement compliance, tender analysis, and bid verification. How can I assist you today? Feel free to ask about compliance scoring, document verification, or procurement guidelines.';
  }

  if (/^(how are you|how're you|kya haal|kaise ho|sab theek)\b/i.test(q)) {
    if (lang === 'hi') {
      return 'मैं बिल्कुल ठीक हूँ, धन्यवाद! आपकी टेंडर और बिड सत्यापन से जुड़ी सहायता के लिए पूरी तरह तैयार हूँ। आप क्या जानना चाहते हैं?';
    }
    if (lang === 'hinglish') {
      return 'Main badhiya hoon, thank you! BidRakshak platform par aapki madad karne ke liye fully active hoon. Aaj aapko kis tender ya bidder verification mein help chahiye?';
    }
    return 'I am doing great, thank you! Ready to help you navigate tender requirements, risk calculations, and document audits. What can I help you verify or explain today?';
  }

  if (/^(thank you|thanks|dhanyawad|shukriya|thank u|thx)\b/i.test(q)) {
    if (lang === 'hi') {
      return 'आपका बहुत-बहुत स्वागत है! यदि टेंडर, बिडर मूल्यांकन या ऑडिट रिपोर्ट के बारे में कोई अन्य प्रश्न हो, तो बेझिझक पूछें।';
    }
    if (lang === 'hinglish') {
      return 'You are most welcome! Agar tender criteria, risk scoring ya kisi document ke bare mein aur sawaal ho, toh zaroor batayein.';
    }
    return "You're very welcome! If you have any further questions about scoring formulas, missing documents, or risk levels, I'm here to help.";
  }

  if (/^(bye|goodbye|see you|alvida|tata)\b/i.test(q)) {
    if (lang === 'hi') {
      return 'अलविदा! बिडरक्षक का उपयोग करने के लिए धन्यवाद। आपका दिन शुभ हो!';
    }
    if (lang === 'hinglish') {
      return 'Bye! BidRakshak use karne ke liye shukriya. Have a great day ahead!';
    }
    return 'Goodbye! Thank you for using BidRakshak AI Copilot. Have a productive day managing transparent procurements!';
  }

  // 2. Tricky Question: 1 year experience vs 2 years required
  const isExpQuery =
    ((q.includes('1 year') || q.includes('1 yr') || q.includes('one year') || q.includes('1 saal') || q.includes('ek saal')) &&
     (q.includes('2 year') || q.includes('2 yr') || q.includes('two year') || q.includes('2 saal') || q.includes('do saal') || q.includes('experience') || q.includes('anubhav'))) ||
    ((q.includes('experience') || q.includes('anubhav')) && (q.includes('calculate') || q.includes('formula') || q.includes('shortfall') || q.includes('kaise')));

  if (isExpQuery) {
    if (lang === 'hi') {
      return `**अनुभव (Experience) की गणना:**
1. **साक्ष्य मिलान प्रतिशत (Evidence Match %):**
   - सूत्र: \`(प्रमाणित अनुभव ÷ आवश्यक अनुभव) × 100\`
   - गणना: \`(1 वर्ष ÷ 2 वर्ष) × 100 = 50%\`
2. **स्कोर में योगदान:**
   - यदि इस आवश्यकता का भार (Weight) 10% है, तो बिडर को कुल स्कोर में **5%** प्राप्त होगा।
3. **स्थिति और जोखिम स्तर:**
   - स्थिति: **Partially Matched (आंशिक मिलान)**
   - जोखिम स्तर: **Medium Risk (मध्यम जोखिम)**
4. **महत्वपूर्ण बिंदु (अनिवार्यता):**
   - अनुभव अधिकांश टेंडरों में एक अनिवार्य तकनीकी योग्यता (Mandatory Technical Criterion) होती है। इसलिए समग्र स्कोर में 50% मिलने के बावजूद, इसे प्रोक्योरमेंट अधिकारी की समीक्षा के लिए **Key Risk Factors** में कमी (Shortfall) के रूप में चिह्नित किया जाएगा।`;
    }
    if (lang === 'hinglish') {
      return `**Experience Compliance Calculation:**
1. **Evidence Match Percentage:**
   - Formula: \`(Verified Experience ÷ Required Experience) × 100\`
   - Calculation: \`(1 saal ÷ 2 saal) × 100 = 50%\`
2. **Score Contribution:**
   - Agar is criteria ka weightage 10% hai, toh bidder ko overall compliance mein **5%** score milega (10 ka 50%).
3. **Status & Risk:**
   - Status: **Partially Matched**
   - Criterion Risk: **Medium Risk**
4. **Mandatory Note:**
   - Agar tender mein 2 saal ka experience mandatory eligibility clause hai, toh partial match ke bavajood Procurement Officer ko shortfall alert dikhega taaki woh decide kar sakein ki relaxation allowable hai ya nahi.`;
    }
    return `### Experience Compliance Calculation (1 Year vs 2 Years Required)

1. **Evidence Match Percentage:**
   - **Formula**: \`(Actual Verified Experience ÷ Required Experience) × 100\`
   - **Calculation**: \`(1 year ÷ 2 years) × 100 = 50%\`

2. **Compliance Score Contribution:**
   - If this experience requirement carries a weight of **10%** in the tender, the bidder is awarded:
     \`Score Awarded = 10 × 50% = 5 points\`.

3. **Verification Status & Risk Level:**
   - **Status**: \`Partially Matched\`
   - **Criterion Risk Level**: \`Medium Risk\` (calibrated between 40% and 69% threshold).

4. **Legal & Procedural Implication:**
   - While the bidder receives a 50% mathematical score for this clause, prior experience is typically a **Mandatory Technical Qualification** requirement.
   - BidRakshak flags this criterion with a specific shortfall notice in **Key Risk Factors**, alerting the Procurement Evaluation Committee that the minimum qualifying barrier was not fully met.`;
  }

  // 3. Tricky Question: Can high overall score hide a failed mandatory requirement?
  if (
    (q.includes('high') || q.includes('overall score')) &&
    (q.includes('hide') || q.includes('mask') || q.includes('cover')) &&
    (q.includes('mandatory') || q.includes('disqualif') || q.includes('fail'))
  ) {
    if (lang === 'hi') {
      return `**क्या उच्च समग्र स्कोर किसी अनिवार्य आवश्यकता की विफलता को छिपा सकता है?**

**बिल्कुल नहीं!** बिडरक्षक इस समस्या को रोकने के लिए द्वि-स्तरीय (Two-Tier) आर्किटेक्चर का उपयोग करता है:
1. **गणितीय अनुपालन स्कोर (0–100%):** सभी खंडों का भारित औसत (Weighted Average) दिखाता है।
2. **अनिवार्य पास/फेल गेट (Mandatory Pass/Fail Gate):**
   - यदि कोई भी अनिवार्य खंड (जैसे GST, EMD/MSME छूट, या OEM MAF) 0% या अमान्य होता है, तो सिस्टम \`hasCriticalFailure = true\` सेट करता है।
   - समग्र जोखिम स्तर तुरंत **"Critical Risk"** और स्थिति **"Disqualified"** हो जाती है, भले ही कुल स्कोर 85% या 90% क्यों न हो।
   - ऑडिट रिपोर्ट में सबसे ऊपर लाल रंग का डिस्क्वालिफिकेशन बैनर प्रदर्शित होता है, जिसमें विफल खंड का स्पष्ट उल्लेख होता है।`;
    }
    if (lang === 'hinglish') {
      return `**Kya High Score kisi Failed Mandatory Requirement ko chhupa sakta hai?**

**Bilkul Nahi!** BidRakshak mein aisa hona na-mumkin hai:
1. **Two-Tier Architecture:** Mathematical Compliance Score aur Legal Mandatory Pass/Fail alag-alag evaluate hote hain.
2. **Automatic Critical Flag:** Agar koi bhi mandatory requirement (jaise GSTIN, EMD Guarantee, ya OEM MAF) fail hoti hai (0% match ya non-compliant), toh system turant \`hasCriticalFailure = true\` mark karta hai.
3. **Disqualified Status:** Bhale hi bidder ka overall score 85% ya 90% ho, uska Overall Risk Level seedhe **"Critical Risk"** aur Eligibility Status **"Disqualified"** ho jaata hai.
4. Report mein top par Red Alert Banner ke sath fail hone ka exact reason highlight hota hai.`;
    }
    return `### Can a High Overall Score Hide a Failed Mandatory Requirement?

**Emphatically NO.** BidRakshak is engineered with a strict two-tier verification architecture specifically designed to prevent this:

1. **Separation of Scoring from Statutory Eligibility:**
   - The **Compliance Score (0–100%)** calculates the mathematical weighted average across all specifications.
   - The **Mandatory Gatekeeper** independently audits every mandatory clause (e.g., GST registration, EMD/MSME waiver, OEM MAF, CA turnover certificate).

2. **The \`hasCriticalFailure\` Trigger:**
   - If **even one mandatory requirement** fails (0% match, mismatch, or explicit omission), the engine triggers \`hasCriticalFailure = true\`.
   - The overall risk level is immediately forced to **"Critical Risk"** and the bidder's eligibility status is set to **"Disqualified"**, even if the calculated compliance score is 85% or 95%.

3. **Executive Audit Visibility:**
   - The AI Verification Report displays a prominent **Red Disqualification Banner** listing the exact failed clauses, preventing any high average score from masking non-compliance.`;
  }

  // 4. Tricky Question: What happens if OCR extracts incorrect information?
  if (
    q.includes('ocr') &&
    (q.includes('incorrect') || q.includes('wrong') || q.includes('error') || q.includes('bad') || q.includes('blurry'))
  ) {
    return `### How BidRakshak Handles OCR Extraction Discrepancies

1. **AI Confidence Scoring:**
   - Every extracted field is tagged with an \`aiConfidence\` metric (0–100%).
   - If a scanned document is degraded, blurry, or has low optical clarity, the confidence drops below standard thresholds.

2. **"Unverified" Instead of Penalty:**
   - When text cannot be extracted with high certainty, BidRakshak classifies the item as **"Unverified"** rather than wrongly assigning a 0% Non-Compliant status.
   - It sets \`manualReviewFlag = true\` and highlights it in **Needs Review**.

3. **Auditable Evidence Excerpts & Page Links:**
   - The verification table provides the exact page reference (e.g., *Doc 1, Pg 3*) and the raw extracted excerpt.
   - The procurement officer can click directly into the original document to review the text and manually override or confirm the value.`;
  }

  // 5. Tricky Question: Distinguish missing evidence from non-compliance
  if (
    (q.includes('distinguish') || q.includes('difference') || q.includes('vs')) &&
    (q.includes('missing') || q.includes('unverified')) &&
    (q.includes('non-complian') || q.includes('non compliant'))
  ) {
    return `### Distinguishing Missing Evidence vs Confirmed Non-Compliance

BidRakshak strictly differentiates between the absence of proof and proven non-compliance:

1. **Missing or Unreadable Evidence (Unverified):**
   - **What it is**: The document was not enclosed in the submission, the attachment failed to upload, or the scanned PDF is unreadable/corrupted.
   - **Handling**: Classified as **"Unverified"**. It earns 0 points toward the current earned score, but is **never treated as proven fraud or intentional failure**.
   - **Procurement Action**: Triggers a *Clarification / Officer Review* request where the bidder may be asked to provide the missing document if tender rules permit.

2. **Confirmed Non-Compliance:**
   - **What it is**: The document was extracted and analyzed, but substantively fails the criteria.
   - **Examples**: Expired ISO certificate date, dummy/invalid GSTIN checksum (e.g. *07AAAAA0000A1Z5*), or an explicit declaration stating "Not Compliant / Blacklisted".
   - **Handling**: Classified as **"Non-Compliant"** (0% match) with \`isMismatch = true\`. If mandatory, it immediately triggers disqualification.`;
  }

  // 6. Tricky Question: Can AI guarantee a document is genuine?
  if (
    (q.includes('genuine') || q.includes('authentic') || q.includes('fake') || q.includes('forged')) &&
    (q.includes('guarantee') || q.includes('can ai') || q.includes('assure'))
  ) {
    return `### Can BidRakshak Guarantee that a Document is Genuine?

**NO. BidRakshak does not make legal guarantees of physical authenticity.**

- **What BidRakshak Does**:
  1. Checks statutory syntax and format rules (e.g., 15-digit GSTIN regex, 10-character PAN, 21-digit CIN, 18-digit CA UDIN).
  2. Flags placeholder patterns (e.g. *XXXXX*, *000000*).
  3. Validates date validity periods and cross-references data consistency between different uploaded sheets.

- **Human-in-the-Loop Requirement**:
  - AI is a decision-support and audit copilot.
  - Final legal verification of authenticity requires the Procurement Committee to verify records against official government portals (such as **MCA21**, **GST Portal**, **ICAI UDIN Verify Portal**, and **MSME Udyam Portal**).`;
  }

  // 7. Tricky Question: Conflicting information in two documents
  if (
    (q.includes('conflicting') || q.includes('contradict') || q.includes('two document') || q.includes('different info'))
  ) {
    return `### How BidRakshak Handles Conflicting Document Information

When two uploaded documents present conflicting facts (for example, the company legal name on the PAN card does not match the name on the GSTIN certificate, or different turnover figures are stated in the CA certificate versus the audited balance sheet):

1. **Discrepancy Detection**: The engine cross-references extracted statutory entity names, numbers, and dates across all uploaded submittals.
2. **Ambiguity Flag**: The criterion is tagged with \`isAmbiguousOrConflicting = true\` and \`manualReviewFlag = true\`.
3. **Risk Factor Logging**: The conflict is recorded in **Key Risk Factors** with exact quotes from both documents.
4. **Officer Review Required**: The system does not guess. It prompts the procurement officer with a side-by-side comparison to request formal clarification from the bidder.`;
  }

  // 8. Tricky Question: Compliance score vs AI confidence
  if (
    q.includes('compliance score') &&
    (q.includes('confidence') || q.includes('same as') || q.includes('ai confidence'))
  ) {
    return `### Is Compliance Score the Same as AI Confidence?

**NO. They measure completely different dimensions:**

| Metric | What It Measures | Example |
| :--- | :--- | :--- |
| **Compliance Score (0–100%)** | How well the **bidder's evidence fulfills the tender requirements**. | Bidder has ₹15 Cr turnover against ₹10 Cr required = 100% compliance. |
| **AI Confidence Score (0–100%)** | How **clearly and reliably the AI extracted the text** from the document. | Crisp digital PDF = 98% confidence; faded scan with smudged ink = 72% confidence. |

A bidder can have **100% Compliance** with **75% AI Confidence** (valid document, but scanned at low resolution), or **0% Compliance** with **99% AI Confidence** (clean PDF that explicitly states the company is not GST registered).`;
  }

  // 9. Tricky Question: Automatic approval or rejection
  const isAutoDecisionQuery =
    (q.includes('automatically approve') || q.includes('auto approve') || q.includes('auto reject') || q.includes('automatically reject') ||
     ((q.includes('reject') || q.includes('approve') || q.includes('रिजेक्ट') || q.includes('अप्रूव') || q.includes('अस्वीकार') || q.includes('स्वीकार') || q.includes('डिस्क्वालिफाई')) &&
      (q.includes('auto') || q.includes('khud') || q.includes('seedhe') || q.includes('direct') || q.includes('apne aap') || q.includes('स्वचालित') || q.includes('सीधे'))));

  if (isAutoDecisionQuery) {
    if (lang === 'hi') {
      return `**क्या बिडरक्षक स्वचालित रूप से किसी बिडर को स्वीकार या अस्वीकार कर सकता है?**

**जी नहीं, बिल्कुल नहीं।**

- भारत सरकार के सार्वजनिक खरीद नियमों (**GFR 2017**, **CVC दिशानिर्देश**, और **GeM प्रक्रिया**) के अनुसार, किसी भी निविदा (Tender) में बिडर को पास, फेल या डिस्क्वालिफाई करने का अंतिम कानूनी अधिकार केवल **नामित खरीद अधिकारी (Procurement Officer) या टेंडर मूल्यांकन समिति** के पास होता है।
- **बिडरक्षक की भूमिका:** यह केवल एक **AI को-पायलट और निर्णय-सहायक प्रणाली** है। यह दस्तावेजों की जाँच करता है, जोखिम और अनुपालन स्कोर की गणना करता है, और एक विस्तृत ऑडिट रिपोर्ट तैयार करता है। अंतिम निर्णय हमेशा मानवीय अधिकारी द्वारा लिया जाता है।`;
    }
    if (lang === 'hinglish') {
      return `**Kya BidRakshak automatically bidder ko approve ya reject kar sakta hai?**

**Bilkul Nahi!**

- Indian Public Procurement rules (**GFR 2017**, **CVC Guidelines**, aur **GeM Directives**) ke tehat kisi bhi bidder ko legally qualify ya disqualify karne ka power sirf **Procurement Officer / Tender Committee** ke paas hota hai.
- **BidRakshak AI Copilot hai**: Yeh documents scan karke compliance score, risk percentage aur shortfall flag karta hai taaki human officer transparent aur tezi se sahi decision le sakein. AI khud se koi binding legal decision nahi leta.`;
    }
    return `### Can BidRakshak Automatically Approve or Reject a Bidder?

**NO.**

- Under Indian Public Procurement guidelines (**General Financial Rules 2017**, **CVC Directives**, and **GeM Procedures**), the final binding decision to qualify, reject, or award a tender can **only be exercised by the legally authorized Procurement Officer or Tender Committee**.
- BidRakshak serves as an **AI Copilot and Decision-Support System**:
  - It extracts data, flags risks, performs mathematical calculations, highlights discrepancies, and drafts an audit report.
  - The human officer retains complete authority to review findings, confirm pass/fail statuses, and render the final award.`;
  }

  // 10. Tricky Question: How is bidder data protected?
  if (
    (q.includes('data protect') || q.includes('security') || q.includes('privacy') || q.includes('leak') || q.includes('confidential'))
  ) {
    return `### Bidder Data Protection & Security in BidRakshak

BidRakshak incorporates enterprise-grade security protocols:

1. **Strict Tender & Bidder Isolation:**
   - Every tender operates in an isolated data space. Bidders under Tender A cannot view Tender B or competitor submittals.
2. **Access Control & Authentication:**
   - Role-Based Access Control (RBAC) separates Officer, Bidder, and Admin privileges using cryptographically signed, stateless JWT session tokens.
3. **Data Integrity & Storage:**
   - Passwords and sensitive credentials use salted bcrypt hashing.
   - Uploaded submittals and extracted texts are secured with strict API authorization checks.
4. **No Multi-Tenant Data Bleed:**
   - Bidders submit technical and financial bids only to their designated tender, preventing unauthorized disclosure.`;
  }

  // 11. Tricky Question: Preventing false positives and false negatives
  if (
    q.includes('false positive') || q.includes('false negative')
  ) {
    return `### How BidRakshak Prevents False Positives & False Negatives

1. **Multi-Pattern Regex & Keyword Matching:** Rather than relying on simple keyword searches, BidRakshak checks structural syntax (e.g. 15-char GSTIN checksum, 18-digit UDIN, 21-digit CIN, Udyam format).
2. **Dual-Threshold Calibration:** Risk is calibrated into granular bands (Low 90–100%, Medium 70–89%, High 40–69%, Critical 1–39%).
3. **Unverified Classification:** Missing or unclear data is never assumed to be negative non-compliance; it is held as "Unverified" until verified by human review.
4. **Human-in-the-Loop Audit Trails:** Every finding includes exact document excerpts and page numbers so officers can instantly verify or rectify edge cases.`;
  }

  // 12. General Knowledge / Definitions (e.g. What is OCR, What is GeM, What is GFR, What is UDIN)
  if (q.includes('what is ocr') || q.includes('optical character recognition')) {
    return `**OCR (Optical Character Recognition)** is a technology that converts scanned physical documents, images, or non-searchable PDFs into machine-readable digital text.

In **BidRakshak**, OCR processes uploaded bidder submittals (such as scanned CA balance sheets, GST certificates, and work order letters) so the AI engine can analyze clauses, dates, and amounts against the tender requirements.`;
  }

  if (q.includes('what is gem') || q.includes('gem portal')) {
    return `**GeM (Government e-Marketplace)** is the national public procurement portal of the Government of India, established under Rule 149 of GFR 2017.

It facilitates end-to-end online procurement of goods and services for Central/State Government departments, PSUs, and autonomous bodies. **BidRakshak** is designed to complement GeM workflows by automating compliance verification, MSE exemptions, and risk scoring.`;
  }

  if (q.includes('what is udin')) {
    return `**UDIN (Unique Document Identification Number)** is an 18-digit unique number generated by Chartered Accountants (CAs) on the ICAI portal for every certificate and audit report they sign.

In **BidRakshak**, the engine checks for valid 18-digit UDIN numbers on CA-certified turnover certificates and net worth statements to verify that financial figures have been certified by a registered Chartered Accountant.`;
  }

  if (q.includes('what is bidrakshak') || q.includes('about bidrakshak') || q.includes('who are you')) {
    return `**BidRakshak** is an AI-powered Government Procurement Intelligence Platform developed for **Smart India Hackathon (SIH) 2026**.

**Key Capabilities:**
- **Tender Creation & Library**: Create tenders with isolated requirements, categories (Statutory, Financial, Technical, Contractual, Integrity), and custom weights.
- **Multiple Bidder Verification**: Host and evaluate multiple bidders independently under each tender.
- **Evidence-Based Compliance**: Calculates exact match percentages (e.g., 1 yr / 2 yr = 50%) and calibrated risk levels.
- **Mandatory Disqualification Guard**: Ensures a high score never conceals a failed mandatory requirement.
- **Automated AI Audit Reports**: Comprehensive reports with clause-by-clause comparison tables, key risk factors, and officer feedback.`;
  }

  // 13. Formulas & Scoring Questions
  if (q.includes('how is compliance score calculated') || q.includes('formula') || q.includes('scoring logic')) {
    return `### BidRakshak Scoring Formula

1. **Criterion Evidence Match %:**
   $$\\text{Evidence Match \\%} = \\left(\\frac{\\text{Actual Verified Value}}{\\text{Required Value}}\\right) \\times 100$$
   *(Capped at 100% for criteria where over-qualification does not add extra weight).*

2. **Overall Compliance Percentage:**
   $$\\text{Overall Compliance \\%} = \\frac{\\sum (\\text{Requirement Weight} \\times \\text{Evidence Match \\%})}{\\sum \\text{Requirement Weights}}$$

3. **Risk Score:**
   $$\\text{Risk Score} = 100 - \\text{Overall Compliance Score}$$

4. **Calibrated Risk Levels:**
   - **90–100%**: Low Risk (High compliance)
   - **70–89%**: Medium Risk (Minor procedural clarifications required)
   - **40–69%**: High Risk (Significant shortfalls)
   - **1–39%**: Critical Risk (Critical failures)
   - **0%**: Non-Compliant

*Note: If any Mandatory Requirement fails, the overall risk level is overridden to Critical Risk regardless of the numerical score.*`;
  }

  // 14. Documents Checked
  if (q.includes('what document') || q.includes('document checklist') || q.includes('submittal')) {
    return `### Key Submittals Checked by BidRakshak

BidRakshak cross-verifies statutory, financial, and technical submittals:
1. **GST Registration & GSTR-3B**: Valid 15-digit GSTIN and filing proofs.
2. **PAN & Tax Returns**: 10-character PAN card copy and ITR acknowledgments.
3. **Company Incorporation**: Certificate of Incorporation / RoC / CIN / Partnership Deed.
4. **EMD / Bid Security**: Payment receipt, Bank Guarantee, or valid MSME/Udyam statutory exemption.
5. **MSME / Udyam Certificate**: Valid Udyam registration for procurement exemptions.
6. **EPFO & ESIC**: Labor statutory codes and monthly ECR payment challans.
7. **Annual Financial Turnover**: Audited balance sheets with 18-digit CA UDIN.
8. **Manufacturer Authorization Form (MAF)**: Tender-specific OEM authorization with warranty commitment.
9. **Past Work Experience**: Completion certificates demonstrating required years and project values.
10. **Non-Blacklisting Undertaking**: Sworn affidavit verifying the bidder has not been debarred.`;
  }

  // Fallback Contextual Response
  if (lang === 'hi') {
    return `बिडरक्षक AI टेंडर विनिर्देशों, बिडर दस्तावेजों, अनुपालन स्कोर (0–100), और जोखिम विश्लेषण का सत्यापन करता है।

आपके प्रश्न **"${query}"** के संदर्भ में:
- यदि आप किसी विशिष्ट क्लॉज़ (जैसे GST, EMD, अनुभव, टर्नओवर) के सत्यापन के बारे में जानना चाहते हैं, तो कृपया उसका नाम बताएं।
- आप टेंडर निर्माण, बिडर मूल्यांकन या ऑडिट रिपोर्ट के बारे में भी पूछ सकते हैं।`;
  }

  if (lang === 'hinglish') {
    return `BidRakshak AI procurement compliance, document verification, aur risk assessment ke liye designed hai.

Aapke sawaal **"${query}"** ke regarding:
- Agar aap kisi specific criteria (jaise experience calculation, GST, EMD exemption, ya CA turnover) ke bare mein poochna chahte hain, toh specify karein.
- Main aapko step-by-step formula aur procurement rules ke sath detail mein explain kar sakta hoon.`;
  }

  return `BidRakshak AI specializes in procurement intelligence, clause-by-clause tender verification, and risk auditing.

Regarding your question about **"${query}"**:
- If you are inquiring about a specific criterion (e.g. experience matching, GST checksum, EMD exemption, or CA turnover with UDIN), let me know and I will provide the exact calculation formula.
- You can also ask about tender creation, multi-bidder evaluation, risk level thresholds, or GeM guidelines.`;
}

/**
 * Main dispatch function: tries external LLM API if key is available,
 * otherwise runs built-in cognitive engine with full context.
 */
export async function getAssistantResponse(messages: ChatMessage[]): Promise<string> {
  if (!messages || messages.length === 0) {
    return 'Hello! How can I assist you with BidRakshak tender verification and procurement compliance today?';
  }

  const latestMessage = messages[messages.length - 1];
  const userText = latestMessage.text;

  // 1. Check for Gemini API key
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (geminiKey) {
    try {
      const response = await callGeminiAPI(geminiKey, messages);
      if (response && response.trim().length > 0) {
        return response.trim();
      }
    } catch (err) {
      console.error('[BidRakshak Chat] Gemini API error, falling back to built-in engine:', err);
    }
  }

  // 2. Check for OpenAI API key
  const openAiKey = process.env.OPENAI_API_KEY;
  if (openAiKey) {
    try {
      const response = await callOpenAIAPI(openAiKey, messages);
      if (response && response.trim().length > 0) {
        return response.trim();
      }
    } catch (err) {
      console.error('[BidRakshak Chat] OpenAI API error, falling back to built-in engine:', err);
    }
  }

  // 3. Fallback: Built-in Cognitive Reasoning Engine
  return processBuiltInCognitiveResponse(userText, messages);
}

/**
 * Call Google Gemini REST API using native fetch
 */
async function callGeminiAPI(apiKey: string, messages: ChatMessage[]): Promise<string> {
  const contents = messages.map((m) => ({
    role: m.sender === 'user' ? 'user' : 'model',
    parts: [{ text: m.text }],
  }));

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

  const payload = {
    system_instruction: {
      parts: [{ text: BIDRAKSHAK_SYSTEM_PROMPT }],
    },
    contents,
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 1024,
    },
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Gemini API returned status ${res.status}`);
  }

  const data = await res.json();
  const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  return candidateText || '';
}

/**
 * Call OpenAI API using native fetch
 */
async function callOpenAIAPI(apiKey: string, messages: ChatMessage[]): Promise<string> {
  const formattedMessages = [
    { role: 'system', content: BIDRAKSHAK_SYSTEM_PROMPT },
    ...messages.map((m) => ({
      role: m.sender === 'user' ? 'user' : 'assistant',
      content: m.text,
    })),
  ];

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: formattedMessages,
      temperature: 0.4,
      max_tokens: 1024,
    }),
  });

  if (!res.ok) {
    throw new Error(`OpenAI API returned status ${res.status}`);
  }

  const data = await res.json();
  return data?.choices?.[0]?.message?.content || '';
}
