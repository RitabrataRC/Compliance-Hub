export default {
  name: 'verifiedDocument',
  title: 'Verified Document',
  type: 'document',
  fields: [
    {
      name: 'employee',
      title: 'Employee',
      type: 'reference',
      to: [{type: 'employee'}],
      description: 'The employee this document belongs to',
      validation: (Rule) => Rule.required(),
    },
    {
      name: 'fulfills',
      title: 'Fulfills Requirement',
      type: 'reference',
      to: [{type: 'documentRequirement'}],
      description: 'Which document requirement this satisfies',
    },
    {
      name: 'documentNumber',
      title: 'Document Number',
      type: 'string',
      validation: (Rule) => Rule.required(),
    },
    {
      name: 'documentType',
      title: 'Document Type',
      type: 'string',
      options: {
        list: [
          {title: 'Driver License', value: 'driver_license'},
          {title: 'Passport', value: 'passport'},
          {title: 'National ID', value: 'national_id'},
          {title: 'Certification', value: 'certification'},
          {title: 'Other', value: 'other'},
        ],
      },
    },
    {
      name: 'dob',
      title: 'Date of Birth',
      type: 'string',
    },
    {
      name: 'address',
      title: 'Address',
      type: 'text',
    },
    {
      name: 'ocrRawText',
      title: 'OCR Raw Text',
      type: 'text',
      description: 'Raw text extracted from the document by AI',
    },
    {
      name: 'correctedFields',
      title: 'Corrected Fields',
      type: 'array',
      of: [{type: 'string'}],
    },
    {
      name: 'verified',
      title: 'Verified',
      type: 'boolean',
      initialValue: false,
    },
    {
      name: 'state',
      title: 'State / Region',
      type: 'string',
    },
    {
      name: 'createdAt',
      title: 'Created At',
      type: 'datetime',
      readOnly: true,
    },
  ],
  orderings: [
    {
      title: 'Created At, New',
      name: 'createdAtDesc',
      by: [{field: 'createdAt', direction: 'desc'}],
    },
  ],
  preview: {
    select: {docNum: 'documentNumber', empName: 'employee.fullName', reqName: 'fulfills.name'},
    prepare: ({docNum, empName, reqName}) => ({
      title: docNum || 'No number',
      subtitle: [empName, reqName].filter(Boolean).join(' — '),
    }),
  },
}
