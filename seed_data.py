"""
Seed realistic data into Sanity for the Employee Compliance Platform.

Creates departments, document requirements, employees, and partial
verified documents to demonstrate the compliance gap analysis feature.
"""

import os
import sys

import httpx
from dotenv import load_dotenv

load_dotenv()

PROJECT_ID = os.getenv("SANITY_PROJECT_ID")
DATASET = os.getenv("SANITY_DATASET", "production")
TOKEN = os.getenv("SANITY_TOKEN")

BASE_URL = f"https://{PROJECT_ID}.api.sanity.io/v2021-06-07"
HEADERS = {
    "Authorization": f"Bearer {TOKEN}",
    "Content-Type": "application/json",
}


def mutate(mutations):
    url = f"{BASE_URL}/data/mutate/{DATASET}"
    resp = httpx.post(url, json={"mutations": mutations}, headers=HEADERS, timeout=30)
    resp.raise_for_status()
    return resp.json()


def seed():
    print("Clearing existing data...")
    for doc_type in ["verifiedDocument", "employee", "department", "documentRequirement"]:
        try:
            mutate([{"delete": {"query": f'*[_type == "{doc_type}"]'}}])
        except Exception as e:
            print(f"  Warning clearing {doc_type}: {e}")

    print("Creating document requirements...")
    requirements = [
        {
            "_id": "req-driver-license", "_type": "documentRequirement",
            "name": "Driver License", "documentType": "driver_license",
            "description": "Valid government-issued driver license", "mandatory": True,
        },
        {
            "_id": "req-passport", "_type": "documentRequirement",
            "name": "Passport", "documentType": "passport",
            "description": "Valid passport for identity verification", "mandatory": True,
        },
        {
            "_id": "req-national-id", "_type": "documentRequirement",
            "name": "National ID Card", "documentType": "national_id",
            "description": "Government-issued national identification card", "mandatory": False,
        },
        {
            "_id": "req-background-check", "_type": "documentRequirement",
            "name": "Background Check Certificate", "documentType": "certification",
            "description": "Criminal background check clearance certificate", "mandatory": True,
        },
        {
            "_id": "req-professional-cert", "_type": "documentRequirement",
            "name": "Professional Certification", "documentType": "certification",
            "description": "Industry-relevant professional certification", "mandatory": False,
        },
        {
            "_id": "req-health-cert", "_type": "documentRequirement",
            "name": "Health Certificate", "documentType": "certification",
            "description": "Medical fitness certificate from approved provider", "mandatory": True,
        },
    ]
    mutate([{"create": r} for r in requirements])

    print("Creating departments with required document references...")
    departments = [
        {
            "_id": "dept-engineering", "_type": "department",
            "name": "Engineering",
            "description": "Software engineering and technical development",
            "requiredDocuments": [
                {"_type": "reference", "_ref": "req-driver-license", "_key": "k1"},
                {"_type": "reference", "_ref": "req-passport", "_key": "k2"},
                {"_type": "reference", "_ref": "req-background-check", "_key": "k3"},
                {"_type": "reference", "_ref": "req-professional-cert", "_key": "k4"},
            ],
        },
        {
            "_id": "dept-hr", "_type": "department",
            "name": "Human Resources",
            "description": "People operations, hiring, and employee relations",
            "requiredDocuments": [
                {"_type": "reference", "_ref": "req-driver-license", "_key": "k1"},
                {"_type": "reference", "_ref": "req-passport", "_key": "k2"},
                {"_type": "reference", "_ref": "req-background-check", "_key": "k3"},
                {"_type": "reference", "_ref": "req-health-cert", "_key": "k4"},
                {"_type": "reference", "_ref": "req-national-id", "_key": "k5"},
            ],
        },
        {
            "_id": "dept-operations", "_type": "department",
            "name": "Operations",
            "description": "Business operations, logistics, and supply chain",
            "requiredDocuments": [
                {"_type": "reference", "_ref": "req-driver-license", "_key": "k1"},
                {"_type": "reference", "_ref": "req-passport", "_key": "k2"},
                {"_type": "reference", "_ref": "req-health-cert", "_key": "k3"},
            ],
        },
    ]
    mutate([{"create": d} for d in departments])

    print("Creating employees with department references...")
    employees = [
        {
            "_id": "emp-alice", "_type": "employee",
            "fullName": "Alice Johnson", "email": "alice.johnson@company.com",
            "employeeId": "EMP-ALC001", "hireDate": "2024-01-15", "status": "active",
            "department": {"_type": "reference", "_ref": "dept-engineering"},
        },
        {
            "_id": "emp-bob", "_type": "employee",
            "fullName": "Bob Martinez", "email": "bob.martinez@company.com",
            "employeeId": "EMP-BOB002", "hireDate": "2024-03-22", "status": "onboarding",
            "department": {"_type": "reference", "_ref": "dept-engineering"},
        },
        {
            "_id": "emp-carol", "_type": "employee",
            "fullName": "Carol Williams", "email": "carol.williams@company.com",
            "employeeId": "EMP-CRL003", "hireDate": "2023-11-01", "status": "active",
            "department": {"_type": "reference", "_ref": "dept-hr"},
        },
        {
            "_id": "emp-david", "_type": "employee",
            "fullName": "David Chen", "email": "david.chen@company.com",
            "employeeId": "EMP-DVD004", "hireDate": "2024-06-10", "status": "onboarding",
            "department": {"_type": "reference", "_ref": "dept-operations"},
        },
        {
            "_id": "emp-elena", "_type": "employee",
            "fullName": "Elena Petrova", "email": "elena.petrova@company.com",
            "employeeId": "EMP-ELN005", "hireDate": "2024-02-28", "status": "active",
            "department": {"_type": "reference", "_ref": "dept-hr"},
        },
    ]
    mutate([{"create": e} for e in employees])

    print("Creating verified documents (partial compliance)...")
    verified_docs = [
        # Alice (Engineering) — 2/4 docs: has Passport + Background Check — MISSING Driver License
        {
            "_id": "vdoc-alice-1", "_type": "verifiedDocument",
            "employee": {"_type": "reference", "_ref": "emp-alice"},
            "fulfills": {"_type": "reference", "_ref": "req-passport"},
            "documentNumber": "PP-98765432", "documentType": "passport",
            "dob": "1992-05-14", "address": "123 Tech Lane, San Francisco, CA 94102",
            "verified": True, "state": "California",
            "ocrRawText": "PASSPORT\nALICE JOHNSON\nPP-98765432\nDOB: 05/14/1992",
            "correctedFields": [], "createdAt": "2024-01-20T10:30:00Z",
        },
        {
            "_id": "vdoc-alice-2", "_type": "verifiedDocument",
            "employee": {"_type": "reference", "_ref": "emp-alice"},
            "fulfills": {"_type": "reference", "_ref": "req-background-check"},
            "documentNumber": "BGC-2024-00451", "documentType": "certification",
            "dob": "1992-05-14", "address": "123 Tech Lane, San Francisco, CA 94102",
            "verified": True, "state": "California",
            "ocrRawText": "BACKGROUND CHECK CERTIFICATE\nALICE JOHNSON\nCLEARANCE: APPROVED",
            "correctedFields": [], "createdAt": "2024-01-22T14:15:00Z",
        },
        # Carol (HR) — 4/5 docs: has Passport, Background, Health, National ID — MISSING Driver License
        {
            "_id": "vdoc-carol-2", "_type": "verifiedDocument",
            "employee": {"_type": "reference", "_ref": "emp-carol"},
            "fulfills": {"_type": "reference", "_ref": "req-passport"},
            "documentNumber": "PP-556677889", "documentType": "passport",
            "dob": "1988-09-23", "address": "456 People St, Austin, TX 78701",
            "verified": True, "state": "Texas",
            "ocrRawText": "PASSPORT\nCAROL WILLIAMS\nPP-556677889",
            "correctedFields": [], "createdAt": "2023-11-06T11:30:00Z",
        },
        {
            "_id": "vdoc-carol-3", "_type": "verifiedDocument",
            "employee": {"_type": "reference", "_ref": "emp-carol"},
            "fulfills": {"_type": "reference", "_ref": "req-background-check"},
            "documentNumber": "BGC-2023-00892", "documentType": "certification",
            "dob": "1988-09-23", "address": "456 People St, Austin, TX 78701",
            "verified": True, "state": "Texas",
            "ocrRawText": "BACKGROUND CHECK\nCAROL WILLIAMS\nSTATUS: CLEARED",
            "correctedFields": [], "createdAt": "2023-11-10T16:00:00Z",
        },
        {
            "_id": "vdoc-carol-4", "_type": "verifiedDocument",
            "employee": {"_type": "reference", "_ref": "emp-carol"},
            "fulfills": {"_type": "reference", "_ref": "req-health-cert"},
            "documentNumber": "HC-2023-04521", "documentType": "certification",
            "dob": "1988-09-23", "address": "456 People St, Austin, TX 78701",
            "verified": True, "state": "Texas",
            "ocrRawText": "HEALTH CERTIFICATE\nCAROL WILLIAMS\nFIT FOR DUTY",
            "correctedFields": [], "createdAt": "2023-11-12T10:00:00Z",
        },
        {
            "_id": "vdoc-carol-5", "_type": "verifiedDocument",
            "employee": {"_type": "reference", "_ref": "emp-carol"},
            "fulfills": {"_type": "reference", "_ref": "req-national-id"},
            "documentNumber": "NID-2023-77123", "documentType": "national_id",
            "dob": "1988-09-23", "address": "456 People St, Austin, TX 78701",
            "verified": True, "state": "Texas",
            "ocrRawText": "NATIONAL ID CARD\nCAROL WILLIAMS\nNID-2023-77123",
            "correctedFields": [], "createdAt": "2023-11-15T09:00:00Z",
        },
        # David (Operations) — 1/3 docs: has Health Cert only — MISSING Driver License
        {
            "_id": "vdoc-david-1", "_type": "verifiedDocument",
            "employee": {"_type": "reference", "_ref": "emp-david"},
            "fulfills": {"_type": "reference", "_ref": "req-health-cert"},
            "documentNumber": "HC-2024-09321", "documentType": "certification",
            "dob": "1995-12-03", "address": "789 Ops Blvd, Seattle, WA 98101",
            "verified": True, "state": "Washington",
            "ocrRawText": "HEALTH CERTIFICATE\nDAVID CHEN\nFIT FOR DUTY",
            "correctedFields": [], "createdAt": "2024-06-15T08:45:00Z",
        },
        # Elena (HR) — 3/5 docs: has Passport, Background, Health — MISSING Driver License + National ID
        {
            "_id": "vdoc-elena-2", "_type": "verifiedDocument",
            "employee": {"_type": "reference", "_ref": "emp-elena"},
            "fulfills": {"_type": "reference", "_ref": "req-passport"},
            "documentNumber": "PP-112233445", "documentType": "passport",
            "dob": "1990-07-19", "address": "321 HR Ave, Austin, TX 78702",
            "verified": True, "state": "Texas",
            "ocrRawText": "PASSPORT\nELENA PETROVA\nPP-112233445",
            "correctedFields": [], "createdAt": "2024-03-05T09:10:00Z",
        },
        {
            "_id": "vdoc-elena-3", "_type": "verifiedDocument",
            "employee": {"_type": "reference", "_ref": "emp-elena"},
            "fulfills": {"_type": "reference", "_ref": "req-background-check"},
            "documentNumber": "BGC-2024-00234", "documentType": "certification",
            "dob": "1990-07-19", "address": "321 HR Ave, Austin, TX 78702",
            "verified": True, "state": "Texas",
            "ocrRawText": "BACKGROUND CHECK\nELENA PETROVA\nSTATUS: CLEARED",
            "correctedFields": [], "createdAt": "2024-03-10T15:30:00Z",
        },
        {
            "_id": "vdoc-elena-4", "_type": "verifiedDocument",
            "employee": {"_type": "reference", "_ref": "emp-elena"},
            "fulfills": {"_type": "reference", "_ref": "req-health-cert"},
            "documentNumber": "HC-2024-00567", "documentType": "certification",
            "dob": "1990-07-19", "address": "321 HR Ave, Austin, TX 78702",
            "verified": True, "state": "Texas",
            "ocrRawText": "HEALTH CERTIFICATE\nELENA PETROVA\nFIT FOR DUTY",
            "correctedFields": [], "createdAt": "2024-03-15T11:00:00Z",
        },
        # Bob (Engineering) — 0/4 docs (just started onboarding, missing everything including DL)
    ]
    mutate([{"create": d} for d in verified_docs])

    print("\nSeed data created successfully!")
    print("\nData summary:")
    print("  6 Document Requirements (4 mandatory, 2 optional)")
    print("  3 Departments with requirement references:")
    print("    - Engineering: 4 required docs")
    print("    - Human Resources: 5 required docs")
    print("    - Operations: 3 required docs")
    print("  5 Employees across departments")
    print("  10 Verified Documents")
    print("\nCompliance status (Driver License is the key missing doc):")
    print("  Alice  (Engineering) : 2/4  50%  - MISSING: Driver License*, Professional Cert")
    print("  Bob    (Engineering) : 0/4   0%  - MISSING: All (incl. Driver License*)")
    print("  Carol  (HR)          : 4/5  80%  - MISSING: Driver License*")
    print("  David  (Operations)  : 1/3  33%  - MISSING: Driver License*, Passport")
    print("  Elena  (HR)          : 3/5  60%  - MISSING: Driver License*, National ID")


if __name__ == "__main__":
    seed()
