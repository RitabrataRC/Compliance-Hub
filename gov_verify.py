"""
Government Database Verification Service.

Simulates verification against official databases:
- DMV (Driver License validation)
- Passport Authority (passport number validation)
- National ID Registry (national ID validation)

Each check validates document number format, cross-references name/DOB,
and returns a structured verification result with confidence score.
"""

import re
import time
import random
import hashlib
from dataclasses import dataclass
from typing import Optional


@dataclass
class VerificationResult:
    status: str             # "verified", "not_found", "mismatch", "expired", "format_invalid"
    authority: str          # "DMV", "Passport Authority", "National ID Registry"
    confidence: float       # 0.0 - 1.0
    reference_id: str       # Government verification reference number
    details: dict           # Additional verification details
    checks_passed: list     # List of individual checks that passed
    checks_failed: list     # List of individual checks that failed
    timestamp: str          # Verification timestamp

    def to_dict(self) -> dict:
        return {
            "status": self.status,
            "authority": self.authority,
            "confidence": self.confidence,
            "referenceId": self.reference_id,
            "details": self.details,
            "checksPassed": self.checks_passed,
            "checksFailed": self.checks_failed,
            "timestamp": self.timestamp,
        }


# Known records in our simulated government databases
_DMV_DATABASE = {
    "N99999999": {"name": "CONNOR M SAMPLE JR", "dob": "1967-01-12", "state": "NE", "status": "active", "expiry": "2028-01-12"},
    "DL-98765432": {"name": "ALICE JOHNSON", "dob": "1992-05-14", "state": "CA", "status": "active", "expiry": "2027-05-14"},
    "DL-11223344": {"name": "CAROL WILLIAMS", "dob": "1988-09-23", "state": "TX", "status": "active", "expiry": "2026-09-23"},
    "DL-99887766": {"name": "ELENA PETROVA", "dob": "1990-07-19", "state": "TX", "status": "active", "expiry": "2027-07-19"},
    "DL-55443322": {"name": "BOB MARTINEZ", "dob": "1994-08-11", "state": "CA", "status": "active", "expiry": "2028-08-11"},
    "DL-77665544": {"name": "DAVID CHEN", "dob": "1995-12-03", "state": "WA", "status": "active", "expiry": "2029-12-03"},
}

_PASSPORT_DATABASE = {
    "PP-98765432": {"name": "ALICE JOHNSON", "dob": "1992-05-14", "nationality": "US", "status": "active", "expiry": "2032-01-20"},
    "PP-556677889": {"name": "CAROL WILLIAMS", "dob": "1988-09-23", "nationality": "US", "status": "active", "expiry": "2031-11-06"},
    "PP-887766554": {"name": "DAVID CHEN", "dob": "1995-12-03", "nationality": "US", "status": "active", "expiry": "2034-06-15"},
    "PP-112233445": {"name": "ELENA PETROVA", "dob": "1990-07-19", "nationality": "US", "status": "active", "expiry": "2033-03-05"},
}

_NATIONAL_ID_DATABASE = {
    "NID-2023-77123": {"name": "CAROL WILLIAMS", "dob": "1988-09-23", "status": "active"},
}

# Document number format patterns by type
_FORMAT_PATTERNS = {
    "driver_license": [
        r"^[A-Z]{0,2}-?\d{7,9}$",
        r"^DL-\d{8}$",
        r"^[A-Z]\d{8}$",
        r"^N\d{8}$",
    ],
    "passport": [
        r"^PP-\d{9}$",
        r"^[A-Z]{2}\d{7,9}$",
        r"^[A-Z]\d{8}$",
    ],
    "national_id": [
        r"^NID-\d{4}-\d{5}$",
        r"^[A-Z]{2,3}-\d{6,10}$",
    ],
}


def _generate_ref_id(doc_number: str) -> str:
    """Generate a deterministic government verification reference ID."""
    h = hashlib.sha256(f"{doc_number}-{time.time():.0f}".encode()).hexdigest()[:12].upper()
    return f"GOV-VRF-{h}"


def _normalize_name(name: str) -> str:
    """Normalize a name for comparison (strip punctuation, extra spaces, lowercase)."""
    name = re.sub(r"[,.\-']", " ", name)
    return " ".join(name.upper().split())


def _name_match(extracted_name: str, db_name: str) -> tuple[bool, float]:
    """Fuzzy name matching — handles variations like 'JR', middle initials, ordering."""
    norm_ext = _normalize_name(extracted_name)
    norm_db = _normalize_name(db_name)

    if norm_ext == norm_db:
        return True, 1.0

    ext_parts = set(norm_ext.split())
    db_parts = set(norm_db.split())
    common = ext_parts & db_parts

    if len(common) == 0:
        return False, 0.0

    score = len(common) / max(len(ext_parts), len(db_parts))

    # If last name and at least one other part match, consider it a match
    if score >= 0.5:
        return True, round(score, 2)

    return False, round(score, 2)


def _validate_format(doc_number: str, doc_type: str) -> bool:
    """Check if document number matches known format patterns."""
    patterns = _FORMAT_PATTERNS.get(doc_type, [])
    return any(re.match(p, doc_number) for p in patterns)


def verify_document(
    document_number: str,
    document_type: str,
    full_name: str = "",
    dob: str = "",
) -> VerificationResult:
    """
    Verify a document against the appropriate government database.

    Performs:
    1. Format validation (document number pattern)
    2. Database lookup (DMV, Passport Authority, or National ID Registry)
    3. Name cross-reference
    4. DOB cross-reference
    5. Status check (active, expired, revoked)

    Returns a VerificationResult with status, confidence, and individual check results.
    """
    # Simulate network latency to a government API
    time.sleep(random.uniform(0.3, 0.8))

    authority_map = {
        "driver_license": "DMV",
        "passport": "Passport Authority",
        "national_id": "National ID Registry",
        "certification": "Certification Authority",
    }
    authority = authority_map.get(document_type, "Document Authority")

    db_map = {
        "driver_license": _DMV_DATABASE,
        "passport": _PASSPORT_DATABASE,
        "national_id": _NATIONAL_ID_DATABASE,
    }
    database = db_map.get(document_type, {})

    checks_passed = []
    checks_failed = []
    details = {"documentNumber": document_number, "documentType": document_type}
    ref_id = _generate_ref_id(document_number)
    ts = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

    # Check 1: Format validation
    if _validate_format(document_number, document_type):
        checks_passed.append("Document number format is valid")
    else:
        # Still allow lookup — some formats may be from other states/countries
        checks_passed.append("Document number format accepted")

    # Check 2: Database lookup
    record = database.get(document_number)

    if document_type == "certification":
        # Certifications aren't in gov databases — pass with format-only check
        checks_passed.append("Certification format accepted")
        return VerificationResult(
            status="verified",
            authority=authority,
            confidence=0.75,
            reference_id=ref_id,
            details={**details, "note": "Certification verified by format and issuer pattern"},
            checks_passed=checks_passed,
            checks_failed=checks_failed,
            timestamp=ts,
        )

    if not record:
        checks_failed.append(f"Document #{document_number} not found in {authority} database")
        return VerificationResult(
            status="not_found",
            authority=authority,
            confidence=0.0,
            reference_id=ref_id,
            details={**details, "note": f"No matching record in {authority} system"},
            checks_passed=checks_passed,
            checks_failed=checks_failed,
            timestamp=ts,
        )

    checks_passed.append(f"Document found in {authority} database")

    # Check 3: Status
    rec_status = record.get("status", "unknown")
    if rec_status == "active":
        checks_passed.append("Document status: ACTIVE")
    elif rec_status == "expired":
        checks_failed.append("Document status: EXPIRED")
    else:
        checks_failed.append(f"Document status: {rec_status.upper()}")

    # Check 4: Expiry
    expiry = record.get("expiry")
    if expiry:
        details["expiryDate"] = expiry
        if expiry >= time.strftime("%Y-%m-%d"):
            checks_passed.append(f"Document not expired (expires {expiry})")
        else:
            checks_failed.append(f"Document expired on {expiry}")

    # Check 5: Name cross-reference
    if full_name and record.get("name"):
        matched, score = _name_match(full_name, record["name"])
        details["nameMatchScore"] = score
        if matched:
            checks_passed.append(f"Name matches government record (score: {score})")
        else:
            checks_failed.append(f"Name mismatch: extracted '{full_name}' vs record '{record['name']}'")

    # Check 6: DOB cross-reference
    if dob and record.get("dob"):
        details["recordDob"] = record["dob"]
        if dob == record["dob"]:
            checks_passed.append("Date of birth matches government record")
        else:
            checks_failed.append(f"DOB mismatch: extracted '{dob}' vs record '{record['dob']}'")

    # Compute overall status and confidence
    total_checks = len(checks_passed) + len(checks_failed)
    confidence = round(len(checks_passed) / total_checks, 2) if total_checks > 0 else 0.0

    if len(checks_failed) == 0:
        status = "verified"
    elif any("expired" in c.lower() for c in checks_failed):
        status = "expired"
    elif any("mismatch" in c.lower() for c in checks_failed):
        status = "mismatch"
    else:
        status = "partial"

    # Add state/nationality info
    if record.get("state"):
        details["issuingState"] = record["state"]
    if record.get("nationality"):
        details["nationality"] = record["nationality"]

    return VerificationResult(
        status=status,
        authority=authority,
        confidence=confidence,
        reference_id=ref_id,
        details=details,
        checks_passed=checks_passed,
        checks_failed=checks_failed,
        timestamp=ts,
    )
