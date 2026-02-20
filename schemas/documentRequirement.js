export default {
  name: 'documentRequirement',
  title: 'Document Requirement',
  type: 'document',
  fields: [
    {
      name: 'name',
      title: 'Name',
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
      validation: (Rule) => Rule.required(),
    },
    {
      name: 'description',
      title: 'Description',
      type: 'text',
    },
    {
      name: 'mandatory',
      title: 'Mandatory',
      type: 'boolean',
      initialValue: true,
      description: 'Whether this document is mandatory for compliance',
    },
  ],
  preview: {
    select: {name: 'name', mandatory: 'mandatory'},
    prepare: ({name, mandatory}) => ({
      title: name || 'Untitled',
      subtitle: mandatory ? 'Mandatory' : 'Optional',
    }),
  },
}
