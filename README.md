# ComplianceHub — Employee Onboarding & Compliance Platform

**Hackathon 2026 Entry: AI + Sanity — Build a Feature Only Structured Content Makes Possible**

> *"When content has types, fields, and references, you can build features that actually understand relationships."*

ComplianceHub is an employee onboarding compliance platform where **structured content references** between departments, document requirements, employees, and verified documents power a **real-time compliance gap analysis** that would be impossible with flat files or markdown.

**Live demo:** *[deployment URL]*

---

## The Feature: Compliance Gap Analysis

When an employee joins a department, the system **automatically knows** what documents they need — because departments reference document requirements in Sanity. Upload an ID, and AI extracts the data. The system auto-matches it to the correct requirement via reference traversal. The dashboard shows exactly what's missing.

```
Employee → Department → Required Documents (references)
                ↕ cross-referenced with
Employee ← Verified Documents → Fulfills Requirement (reference)
```

**This single GROQ query traverses 3 levels of references:**

```groq
*[_type == "employee" && _id == $empId][0]{
  fullName, employeeId, status,
  "department": department->{
    name,
    "requirements": requiredDocuments[]->{
      name, documentType, mandatory
    }
  },
  "verifiedDocs": *[_type == "verifiedDocument" && employee._ref == ^._id]{
    documentNumber,
    "requirement": fulfills->{ _id, name, documentType }
  }
}
```

Flat files can't do this. Structured content can.

## Schema Design (4 Types, Rich Relationships)

```
┌──────────────────┐          ┌──────────────────────┐
│   Department     │ ──refs── │  DocumentRequirement  │
│                  │          │                       │
│  requiredDocs[]  │          │  name, type, mandatory│
└────────┬─────────┘          └───────────┬───────────┘
         │ referenced by                  │ referenced by
         ▼                                ▼
┌──────────────────┐          ┌──────────────────────┐
│    Employee      │ ◀──ref── │   VerifiedDocument    │
│                  │          │                       │
│  department ref  │          │  employee ref         │
│  fullName, email │          │  fulfills ref         │
└──────────────────┘          │  documentNumber, etc. │
                              └──────────────────────┘
```

## Structured-Content-Powered Features

| Feature | How It Uses Structured Content |
|---------|-------------------------------|
| **Compliance Gap Analysis** | Traverses employee → department → requirements, diffs against verified documents |
| **Smart Document Matching** | When AI extracts a document, traverses employee → department → unfulfilled requirements to auto-match |
| **Department Compliance Overview** | Aggregates compliance across all employees referencing a department |
| **Cross-Department Mandatory Gaps** | Queries all employees, traverses their department requirements, finds mandatory gaps |
| **Real-Time Compliance %** | Computed from reference relationships — updates instantly when a document is added |

## How It Works

1. **Upload ID** — Select an employee, drop an image of their Driver License / Passport / ID
2. **AI Extraction** — Azure OpenAI (GPT-4.1-mini vision) extracts structured fields from the image
3. **Auto-Match** — System traverses employee → department → requirements to find which requirement this document fulfills
4. **Verify & Store** — User reviews AI output, confirms, document is stored in Sanity with `employee` and `fulfills` references
5. **Compliance Updates** — Dashboard instantly reflects the new compliance status via GROQ reference traversal

## Tech Stack

- **Frontend:** Vanilla HTML/CSS/JS — dark theme compliance dashboard
- **Backend:** Python / FastAPI
- **Content:** Sanity Content Lake (GROQ queries with reference dereferencing)
- **AI:** Azure OpenAI GPT-4.1-mini (vision) for document extraction
- **MCP:** Sanity MCP Server for AI-assisted development in Cursor

## Running Locally

### 1. Install dependencies

```bash
python -m venv venv
source venv/bin/activate   # or venv\Scripts\activate on Windows
pip install -r requirements.txt
```

### 2. Configure environment

Copy `.env.example` to `.env` and fill in your keys:

```env
AZURE_OPENAI_API_KEY=your_key
AZURE_OPENAI_ENDPOINT=your_endpoint
AZURE_OPENAI_DEPLOYMENT=gpt-4.1-mini
AZURE_OPENAI_API_VERSION=2024-12-01-preview
SANITY_PROJECT_ID=your_project_id
SANITY_DATASET=your_dataset
SANITY_TOKEN=your_token
```

### 3. Seed data

```bash
python seed_data.py
```

This creates 3 departments, 6 document requirements, 5 employees, and 10 verified documents with various compliance states.

### 4. Run

```bash
uvicorn app:app --reload --port 8000
```

Open http://localhost:8000

## API Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /api/employees` | All employees with department references |
| `GET /api/employees/{id}/compliance` | **Compliance gap analysis** — the core feature |
| `GET /api/departments/{id}/compliance` | Department compliance overview |
| `GET /api/compliance/mandatory-gaps` | Cross-department mandatory gap analysis |
| `GET /api/requirements` | All document requirements |
| `POST /api/upload` | Upload document image for AI extraction |
| `POST /api/verify` | Verify extracted data |
| `POST /api/store` | Store with employee + requirement references |

## Deployment

### Docker

```bash
docker build -t compliancehub .
docker run -p 8000:8000 --env-file .env compliancehub
```

### Railway / Render

1. Connect your repo
2. Set environment variables
3. Start command: `uvicorn app:app --host 0.0.0.0 --port $PORT`

## Sanity MCP Server

This project was built using the **Sanity MCP Server** in Cursor for AI-assisted development. To set it up:

1. Open Cursor Settings → Tools & MCP
2. Install from [sanity.io/docs/mcp-server](https://www.sanity.io/docs/mcp-server)
3. Authenticate with your Sanity account

The MCP server enables the AI to query documents, create content, and understand your Sanity schema during development.

## License

MIT
