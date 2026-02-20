"""
Document extraction using:
Azure OpenAI vision (gpt-4.1-mini) -> extract + parse image into structured JSON
"""

import base64
import json
import os
import re
from typing import Optional

from openai import AzureOpenAI


def _get_client() -> AzureOpenAI:
    return AzureOpenAI(
        api_key=os.getenv("AZURE_OPENAI_API_KEY"),
        api_version=os.getenv("AZURE_OPENAI_API_VERSION", "2024-12-01-preview"),
        azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
    )


DEPLOYMENT = os.getenv("AZURE_OPENAI_DEPLOYMENT", "gpt-4.1-mini")


def extract_from_image(image_bytes: bytes, mime_type: str, api_key: str = None) -> dict:
    """
    Extract structured data from an ID document image using Azure OpenAI vision.

    Args:
        image_bytes: Raw image bytes
        mime_type: MIME type (image/jpeg, image/png, image/webp)
        api_key: Not used, kept for API compatibility

    Returns:
        Dict with keys: fullName, dob, address, documentNumber, documentType, ocrRawText, state
    """
    client = _get_client()

    # Ensure mime_type is a supported image type
    if mime_type not in ("image/jpeg", "image/png", "image/webp", "image/gif"):
        mime_type = "image/jpeg"

    b64_image = base64.b64encode(image_bytes).decode("utf-8")

    response = client.chat.completions.create(
        model=DEPLOYMENT,
        messages=[
            {
                "role": "system",
                "content": (
                    "You are an expert at reading ID documents. "
                    "Return ONLY valid JSON — no markdown, no explanation, no extra text."
                ),
            },
            {
                "role": "user",
                "content": [
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": f"data:{mime_type};base64,{b64_image}",
                            "detail": "high",
                        },
                    },
                    {
                        "type": "text",
                        "text": """Look at this ID document image and extract all information.
Return ONLY a valid JSON object with these fields:

{
  "fullName": "full legal name or NOT_FOUND",
  "dob": "date of birth in YYYY-MM-DD format or NOT_FOUND",
  "documentNumber": "ID/passport number or NOT_FOUND",
  "address": "full address or NOT_FOUND",
  "documentType": "driver_license or passport or national_id or other",
  "state": "state or region or null",
  "ocrRawText": "all raw text visible on the document"
}

Rules:
- Return ONLY the JSON object, no markdown, no explanation
- If a field cannot be found, use "NOT_FOUND"
- Convert dates to YYYY-MM-DD format""",
                    },
                ],
            },
        ],
        max_tokens=1000,
        temperature=0,
    )

    raw_response = response.choices[0].message.content.strip()

    # Strip markdown fences if present
    json_str = raw_response
    if "```json" in json_str:
        match = re.search(r"```json\s*([\s\S]*?)\s*```", json_str)
        json_str = match.group(1).strip() if match else json_str
    elif "```" in json_str:
        match = re.search(r"```\s*([\s\S]*?)\s*```", json_str)
        json_str = match.group(1).strip() if match else json_str

    json_match = re.search(r"\{[\s\S]*\}", json_str)
    if json_match:
        json_str = json_match.group(0)

    try:
        data = json.loads(json_str)
    except json.JSONDecodeError:
        raise Exception(f"LLM returned invalid JSON: {raw_response[:300]}")

    # Normalize documentType
    doc_type = (data.get("documentType") or "other").lower()
    if "driver" in doc_type or "license" in doc_type:
        doc_type = "driver_license"
    elif "passport" in doc_type:
        doc_type = "passport"
    elif "national" in doc_type or "id" in doc_type:
        doc_type = "national_id"
    else:
        doc_type = "other"

    return {
        "fullName": (data.get("fullName") or "NOT_FOUND").strip(),
        "dob": (data.get("dob") or "NOT_FOUND").strip(),
        "address": (data.get("address") or "NOT_FOUND").strip(),
        "documentNumber": (data.get("documentNumber") or "NOT_FOUND").strip(),
        "documentType": doc_type,
        "ocrRawText": data.get("ocrRawText", "").strip(),
        "state": data.get("state") or None,
    }


def normalize_dob(dob_str: str) -> Optional[str]:
    """Normalize date string to YYYY-MM-DD if possible."""
    if not dob_str or dob_str == "NOT_FOUND":
        return None
    m = re.search(r"(\d{4})-(\d{2})-(\d{2})", dob_str)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
    m = re.search(r"(\d{2})[/.-](\d{2})[/.-](\d{4})", dob_str)
    if m:
        return f"{m.group(3)}-{m.group(2)}-{m.group(1)}"
    return dob_str