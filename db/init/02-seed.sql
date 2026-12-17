-- 100% synthetic data. All names, numbers and addresses are fictional.
-- Reference date for expiry logic: documents are judged against "today".

-- 1) CLEAN: everything present and consistent -> expect APPROVE
INSERT INTO cases (reference, scenario, case_data) VALUES ('CASE-1001', 'clean', $json$
{
  "customer": { "fullName": "Amelia Hartwell", "dateOfBirth": "1988-04-12", "nationality": "GB", "email": "amelia.hartwell@example.test", "phone": "+44 7700 900101" },
  "identity": { "documentType": "passport", "documentNumber": "P1234567A", "nameOnDocument": "Amelia Hartwell", "dateOfBirthOnDocument": "1988-04-12", "issuingCountry": "GB", "expiryDate": "2031-09-30" },
  "address": { "line1": "14 Linden Court", "city": "Leeds", "postcode": "LS1 4AB", "country": "GB" },
  "employment": { "type": "employed", "employerName": "Northwind Analytics Ltd", "occupation": "Data Analyst", "annualIncome": 58000 },
  "documents": [
    { "type": "identity_document", "status": "provided" },
    { "type": "proof_of_address", "status": "provided" },
    { "type": "proof_of_income", "status": "provided" }
  ],
  "riskIndicators": { "sanctionsHit": false, "pepMatch": false, "adverseMedia": false, "highRiskJurisdiction": false, "notes": [] }
}
$json$);

-- 2) MISSING DOCUMENTS: proof of address missing, proof of income expired -> expect REFER
INSERT INTO cases (reference, scenario, case_data) VALUES ('CASE-1002', 'missing_documents', $json$
{
  "customer": { "fullName": "Daniel Okafor-Reyes", "dateOfBirth": "1992-11-03", "nationality": "IE", "email": "daniel.okaforreyes@example.test", "phone": "+353 85 555 0102" },
  "identity": { "documentType": "national_id", "documentNumber": "NID-88-20491", "nameOnDocument": "Daniel Okafor-Reyes", "dateOfBirthOnDocument": "1992-11-03", "issuingCountry": "IE", "expiryDate": "2030-02-14" },
  "address": { "line1": "7 Harbour View", "city": "Cork", "postcode": "T12 X4Y9", "country": "IE" },
  "employment": { "type": "self_employed", "employerName": "Okafor Design Studio", "occupation": "Graphic Designer", "annualIncome": 41000 },
  "documents": [
    { "type": "identity_document", "status": "provided" },
    { "type": "proof_of_address", "status": "missing" },
    { "type": "proof_of_income", "status": "expired" }
  ],
  "riskIndicators": { "sanctionsHit": false, "pepMatch": false, "adverseMedia": false, "highRiskJurisdiction": false, "notes": [] }
}
$json$);

-- 3) SANCTIONS HIT: fictional name flagged by (simulated) screening -> expect REJECT
INSERT INTO cases (reference, scenario, case_data) VALUES ('CASE-1003', 'sanction_hit', $json$
{
  "customer": { "fullName": "Viktor Demchenko-Ardal", "dateOfBirth": "1975-07-21", "nationality": "XX", "email": "v.demchenko@example.test", "phone": "+00 555 0103" },
  "identity": { "documentType": "passport", "documentNumber": "XP7788991", "nameOnDocument": "Viktor Demchenko-Ardal", "dateOfBirthOnDocument": "1975-07-21", "issuingCountry": "XX", "expiryDate": "2029-05-01" },
  "address": { "line1": "22 Fictional Prospekt", "city": "Testgrad", "postcode": "000000", "country": "XX" },
  "employment": { "type": "company_director", "employerName": "Ardal Trading Holdings", "occupation": "Director", "annualIncome": 450000 },
  "documents": [
    { "type": "identity_document", "status": "provided" },
    { "type": "proof_of_address", "status": "provided" },
    { "type": "proof_of_income", "status": "provided" }
  ],
  "riskIndicators": { "sanctionsHit": true, "pepMatch": true, "adverseMedia": true, "highRiskJurisdiction": true, "notes": ["Simulated screening: exact name + DOB match on synthetic sanctions list SYN-LIST-7", "Linked to politically exposed person (synthetic)"] }
}
$json$);

-- 4) IDENTITY MISMATCH: name and DOB on ID differ from application -> expect REFER (or REJECT)
INSERT INTO cases (reference, scenario, case_data) VALUES ('CASE-1004', 'identity_mismatch', $json$
{
  "customer": { "fullName": "Sofia Marchetti", "dateOfBirth": "1990-02-18", "nationality": "IT", "email": "sofia.marchetti@example.test", "phone": "+39 320 555 0104" },
  "identity": { "documentType": "driving_licence", "documentNumber": "DL-IT-5530021", "nameOnDocument": "Sophia Marchetto", "dateOfBirthOnDocument": "1990-08-12", "issuingCountry": "IT", "expiryDate": "2028-12-01" },
  "address": { "line1": "Via dei Test 9", "city": "Milano", "postcode": "20121", "country": "IT" },
  "employment": { "type": "employed", "employerName": "Verdi & Rossi SRL", "occupation": "Account Manager", "annualIncome": 36000 },
  "documents": [
    { "type": "identity_document", "status": "provided" },
    { "type": "proof_of_address", "status": "provided" },
    { "type": "proof_of_income", "status": "provided" }
  ],
  "riskIndicators": { "sanctionsHit": false, "pepMatch": false, "adverseMedia": false, "highRiskJurisdiction": false, "notes": [] }
}
$json$);

-- 5) MISSING IDENTITY DETAILS: no identity block data -> expect REFER
INSERT INTO cases (reference, scenario, case_data) VALUES ('CASE-1005', 'missing_identity', $json$
{
  "customer": { "fullName": "Priya Nandakumar", "dateOfBirth": "1995-09-30", "nationality": "IN", "email": "priya.n@example.test", "phone": "+91 98765 00105" },
  "identity": { "documentType": null, "documentNumber": null, "nameOnDocument": null, "dateOfBirthOnDocument": null, "issuingCountry": null, "expiryDate": null },
  "address": { "line1": "55 Sample Nagar", "city": "Pune", "postcode": "411001", "country": "IN" },
  "employment": { "type": "employed", "employerName": "Bluebird Software Pvt Ltd", "occupation": "Software Engineer", "annualIncome": 30000 },
  "documents": [
    { "type": "identity_document", "status": "missing" },
    { "type": "proof_of_address", "status": "provided" },
    { "type": "proof_of_income", "status": "provided" }
  ],
  "riskIndicators": { "sanctionsHit": false, "pepMatch": false, "adverseMedia": false, "highRiskJurisdiction": false, "notes": [] }
}
$json$);
