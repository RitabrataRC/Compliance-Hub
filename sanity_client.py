"""
Sanity Content Lake HTTP API client.
Employee Onboarding & Compliance Platform — structured content with references.

Key feature: GROQ queries that traverse references between departments,
requirements, employees, and verified documents to compute compliance gaps.
"""

import json
import os
import random
import string
from datetime import datetime
from typing import Any, Optional

import httpx


def _base_url() -> str:
    project_id = os.getenv("SANITY_PROJECT_ID", "")
    return f"https://{project_id}.api.sanity.io/v2021-06-07"


def _headers() -> dict:
    token = os.getenv("SANITY_TOKEN", "")
    return {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }


def _dataset() -> str:
    return os.getenv("SANITY_DATASET", "production")


def _query_raw(groq: str, params: Optional[dict] = None) -> Any:
    """Execute a GROQ query and return the raw result (array, object, or None)."""
    url = f"{_base_url()}/data/query/{_dataset()}"
    http_params: dict[str, str] = {"query": groq}
    if params:
        for k, v in params.items():
            param_key = f"${k}" if not k.startswith("$") else k
            if isinstance(v, str):
                http_params[param_key] = f'"{v}"'
            elif isinstance(v, bool):
                http_params[param_key] = "true" if v else "false"
            elif isinstance(v, (int, float)):
                http_params[param_key] = str(v)
            else:
                http_params[param_key] = json.dumps(v)
    try:
        with httpx.Client(timeout=30) as client:
            resp = client.get(url, params=http_params, headers=_headers())
            resp.raise_for_status()
            return resp.json().get("result")
    except Exception as e:
        print(f"[Sanity] Query error: {e}")
        return None


def _query(groq: str, params: Optional[dict] = None) -> list[Any]:
    """Execute a GROQ query that returns an array."""
    result = _query_raw(groq, params)
    if isinstance(result, list):
        return result
    return [] if result is None else [result]


def _query_single(groq: str, params: Optional[dict] = None) -> Optional[dict]:
    """Execute a GROQ query that returns a single document (use [0] in query)."""
    result = _query_raw(groq, params)
    if isinstance(result, dict):
        return result
    if isinstance(result, list):
        return result[0] if result else None
    return None


def _mutate(mutations: list[dict]) -> Optional[dict]:
    """Execute mutations against Sanity Content Lake."""
    url = f"{_base_url()}/data/mutate/{_dataset()}"
    payload = {"mutations": mutations}
    try:
        with httpx.Client(timeout=30) as client:
            resp = client.post(url, json=payload, headers=_headers())
            resp.raise_for_status()
            return resp.json()
    except Exception as e:
        print(f"[Sanity] Mutation error: {e}")
        return None


# ---------------------------------------------------------------------------
# Department operations
# ---------------------------------------------------------------------------

def get_all_departments() -> list[dict]:
    return _query(
        '*[_type == "department"] | order(name asc) { _id, name, description }'
    )


def get_department(dept_id: str) -> Optional[dict]:
    return _query_single(
        '*[_type == "department" && _id == $deptId][0]'
        '{ _id, name, description,'
        '  "requirements": requiredDocuments[]->{ _id, name, documentType, mandatory, description } }',
        {"deptId": dept_id},
    )


# ---------------------------------------------------------------------------
# Employee operations
# ---------------------------------------------------------------------------

def get_all_employees() -> list[dict]:
    return _query(
        '*[_type == "employee"] | order(fullName asc)'
        '{ _id, fullName, email, employeeId, hireDate, status,'
        '  "department": department->{ _id, name } }'
    )


def get_employee(emp_id: str) -> Optional[dict]:
    return _query_single(
        '*[_type == "employee" && _id == $empId][0]'
        '{ _id, fullName, email, employeeId, hireDate, status,'
        '  "department": department->{ _id, name, description } }',
        {"empId": emp_id},
    )


def create_employee(data: dict) -> Optional[str]:
    emp_id = f"employee.{datetime.utcnow().strftime('%Y%m%d%H%M%S%f')}"
    employee_id = data.get("employeeId") or generate_unique_employee_id()

    doc: dict[str, Any] = {
        "_id": emp_id,
        "_type": "employee",
        "fullName": data["fullName"],
        "email": data.get("email", ""),
        "employeeId": employee_id,
        "hireDate": data.get("hireDate", datetime.utcnow().strftime("%Y-%m-%d")),
        "status": data.get("status", "onboarding"),
    }
    if data.get("departmentId"):
        doc["department"] = {"_type": "reference", "_ref": data["departmentId"]}

    result = _mutate([{"create": doc}])
    return emp_id if result else None


# ---------------------------------------------------------------------------
# Compliance gap analysis — THE STRUCTURED CONTENT FEATURE
#
# Traverses: employee -> department -> requiredDocuments[] (references)
# Cross-references with verifiedDocuments that reference the employee.
# Computes what's fulfilled, what's missing, and overall compliance %.
# ---------------------------------------------------------------------------

def get_employee_compliance(emp_id: str) -> Optional[dict]:
    employee = _query_single(
        '*[_type == "employee" && _id == $empId][0]{'
        '  _id, fullName, email, employeeId, hireDate, status,'
        '  "department": department->{'
        '    _id, name, description,'
        '    "requirements": requiredDocuments[]->{'
        '      _id, name, documentType, mandatory, description'
        '    }'
        '  },'
        '  "verifiedDocs": *[_type == "verifiedDocument" && employee._ref == ^._id && verified == true]{'
        '    _id, documentNumber, documentType, createdAt, dob, address, state,'
        '    "requirement": fulfills->{ _id, name, documentType, mandatory }'
        '  }'
        '}',
        {"empId": emp_id},
    )
    if not employee:
        return None

    requirements = (employee.get("department") or {}).get("requirements") or []
    verified_docs = employee.get("verifiedDocs") or []

    fulfilled_req_ids: set[str] = set()
    for doc in verified_docs:
        req = doc.get("requirement")
        if req and req.get("_id"):
            fulfilled_req_ids.add(req["_id"])

    fulfilled = []
    missing = []
    for req in requirements:
        if req["_id"] in fulfilled_req_ids:
            matching_doc = next(
                (d for d in verified_docs if (d.get("requirement") or {}).get("_id") == req["_id"]),
                None,
            )
            fulfilled.append({**req, "document": matching_doc})
        else:
            missing.append(req)

    total = len(requirements)
    fulfilled_count = len(fulfilled)
    mandatory_missing = [r for r in missing if r.get("mandatory")]

    return {
        "employee": {
            "_id": employee["_id"],
            "fullName": employee.get("fullName"),
            "email": employee.get("email"),
            "employeeId": employee.get("employeeId"),
            "hireDate": employee.get("hireDate"),
            "status": employee.get("status"),
        },
        "department": employee.get("department"),
        "compliance": {
            "total": total,
            "fulfilled": fulfilled_count,
            "missing": total - fulfilled_count,
            "percentage": round((fulfilled_count / total * 100) if total > 0 else 0),
            "mandatoryMissing": len(mandatory_missing),
            "isFullyCompliant": len(missing) == 0,
            "hasMandatoryGaps": len(mandatory_missing) > 0,
        },
        "fulfilledRequirements": fulfilled,
        "missingRequirements": missing,
        "verifiedDocuments": verified_docs,
    }


def get_department_compliance_overview(dept_id: str) -> Optional[dict]:
    """Department-level compliance: all employees and their compliance status."""
    dept = get_department(dept_id)
    if not dept:
        return None

    employees = _query(
        '*[_type == "employee" && department._ref == $deptId] | order(fullName asc)'
        '{ _id, fullName, employeeId, status }',
        {"deptId": dept_id},
    )

    employee_summaries = []
    fully_compliant = 0

    for emp in employees:
        compliance = get_employee_compliance(emp["_id"])
        if compliance:
            c = compliance["compliance"]
            employee_summaries.append({"employee": compliance["employee"], "compliance": c})
            if c["isFullyCompliant"]:
                fully_compliant += 1

    total_employees = len(employees)

    return {
        "department": dept,
        "summary": {
            "totalEmployees": total_employees,
            "fullyCompliant": fully_compliant,
            "withGaps": total_employees - fully_compliant,
            "complianceRate": round((fully_compliant / total_employees * 100) if total_employees > 0 else 0),
        },
        "employees": employee_summaries,
    }


def get_all_employees_missing_mandatory() -> list[dict]:
    """Cross-department insight: every employee missing at least one mandatory document."""
    employees = get_all_employees()
    results = []

    for emp in employees:
        compliance = get_employee_compliance(emp["_id"])
        if compliance and compliance["compliance"]["hasMandatoryGaps"]:
            mandatory_missing = [
                r for r in compliance["missingRequirements"] if r.get("mandatory")
            ]
            results.append({
                "employee": compliance["employee"],
                "department": (compliance.get("department") or {}).get("name"),
                "mandatoryMissing": mandatory_missing,
                "compliancePercentage": compliance["compliance"]["percentage"],
            })

    return results


# ---------------------------------------------------------------------------
# Verified document operations
# ---------------------------------------------------------------------------

def create_verified_document(data: dict) -> Optional[str]:
    doc_id = f"verifiedDocument.{datetime.utcnow().strftime('%Y%m%d%H%M%S%f')}"

    doc: dict[str, Any] = {
        "_id": doc_id,
        "_type": "verifiedDocument",
        "documentNumber": data.get("documentNumber", ""),
        "documentType": data.get("documentType", "other"),
        "dob": data.get("dob", ""),
        "address": data.get("address", ""),
        "ocrRawText": data.get("ocrRawText", ""),
        "correctedFields": data.get("correctedFields", []),
        "verified": data.get("verified", False),
        "state": data.get("state"),
        "createdAt": datetime.utcnow().isoformat() + "Z",
    }
    if data.get("employeeRef"):
        doc["employee"] = {"_type": "reference", "_ref": data["employeeRef"]}
    if data.get("fulfillsRef"):
        doc["fulfills"] = {"_type": "reference", "_ref": data["fulfillsRef"]}
    if data.get("govVerification"):
        gv = data["govVerification"]
        doc["govVerificationStatus"] = gv.get("status", "unknown")
        doc["govVerificationAuthority"] = gv.get("authority", "")
        doc["govVerificationConfidence"] = gv.get("confidence", 0)
        doc["govVerificationRefId"] = gv.get("referenceId", "")
        doc["govChecksPassed"] = gv.get("checksPassed", [])
        doc["govChecksFailed"] = gv.get("checksFailed", [])

    result = _mutate([{"create": doc}])
    return doc_id if result else None


def get_verified_docs_for_employee(emp_id: str) -> list[dict]:
    return _query(
        '*[_type == "verifiedDocument" && employee._ref == $empId] | order(createdAt desc)'
        '{ _id, documentNumber, documentType, verified, createdAt, dob, address, state,'
        '  govVerificationStatus, govVerificationAuthority, govVerificationConfidence,'
        '  govVerificationRefId, govChecksPassed, govChecksFailed,'
        '  "requirement": fulfills->{ _id, name, documentType, mandatory } }',
        {"empId": emp_id},
    )


def auto_match_requirement(emp_id: str, document_type: str) -> Optional[str]:
    """
    Smart document matching: find the unfulfilled requirement this document satisfies
    by traversing employee -> department -> requirements and checking document type.
    """
    result = _query_single(
        '*[_type == "employee" && _id == $empId][0]'
        '{ "requirements": department->requiredDocuments[]->{ _id, name, documentType } }',
        {"empId": emp_id},
    )
    if not result:
        return None

    requirements = result.get("requirements") or []
    for req in requirements:
        if req.get("documentType") == document_type:
            existing = _query(
                '*[_type == "verifiedDocument" && employee._ref == $empId'
                ' && fulfills._ref == $reqId && verified == true]',
                {"empId": emp_id, "reqId": req["_id"]},
            )
            if not existing:
                return req["_id"]

    return None


# ---------------------------------------------------------------------------
# Document requirements
# ---------------------------------------------------------------------------

def get_all_requirements() -> list[dict]:
    return _query(
        '*[_type == "documentRequirement"] | order(name asc)'
        '{ _id, name, documentType, mandatory, description }'
    )


# ---------------------------------------------------------------------------
# Utilities
# ---------------------------------------------------------------------------

def check_duplicate_document(document_number: str) -> bool:
    docs = _query(
        '*[_type == "verifiedDocument" && documentNumber == $docNum]',
        {"docNum": document_number},
    )
    return len(docs) > 0


def generate_unique_employee_id() -> str:
    for _ in range(50):
        random_part = "".join(random.choices(string.ascii_uppercase + string.digits, k=6))
        employee_id = f"EMP-{random_part}"
        existing = _query_raw(
            '*[_type == "employee" && employeeId == $empId][0]',
            {"empId": employee_id},
        )
        if not existing:
            return employee_id
    return f"EMP-{datetime.utcnow().strftime('%Y%m%d%H%M%S')}"
