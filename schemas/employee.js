export default {
  name: 'employee',
  title: 'Employee',
  type: 'document',
  fields: [
    {
      name: 'fullName',
      title: 'Full Name',
      type: 'string',
      validation: (Rule) => Rule.required(),
    },
    {
      name: 'email',
      title: 'Email',
      type: 'string',
    },
    {
      name: 'employeeId',
      title: 'Employee ID',
      type: 'string',
      description: 'Unique identifier (e.g. EMP-XXXXXX)',
      readOnly: true,
    },
    {
      name: 'department',
      title: 'Department',
      type: 'reference',
      to: [{type: 'department'}],
      description: 'Department reference — determines which documents are required',
      validation: (Rule) => Rule.required(),
    },
    {
      name: 'hireDate',
      title: 'Hire Date',
      type: 'date',
    },
    {
      name: 'status',
      title: 'Status',
      type: 'string',
      options: {
        list: [
          {title: 'Active', value: 'active'},
          {title: 'Onboarding', value: 'onboarding'},
          {title: 'Inactive', value: 'inactive'},
        ],
      },
      initialValue: 'onboarding',
    },
  ],
  preview: {
    select: {fullName: 'fullName', employeeId: 'employeeId', dept: 'department.name'},
    prepare: ({fullName, employeeId, dept}) => ({
      title: fullName || 'Untitled',
      subtitle: [employeeId, dept].filter(Boolean).join(' · '),
    }),
  },
}
