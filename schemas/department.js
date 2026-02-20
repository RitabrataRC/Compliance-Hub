export default {
  name: 'department',
  title: 'Department',
  type: 'document',
  fields: [
    {
      name: 'name',
      title: 'Name',
      type: 'string',
      validation: (Rule) => Rule.required(),
    },
    {
      name: 'description',
      title: 'Description',
      type: 'text',
    },
    {
      name: 'requiredDocuments',
      title: 'Required Documents',
      type: 'array',
      of: [{type: 'reference', to: [{type: 'documentRequirement'}]}],
      description: 'Document requirements for employees in this department',
    },
  ],
  preview: {
    select: {name: 'name'},
    prepare: ({name}) => ({title: name || 'Untitled Department'}),
  },
}
