import { createForm, email, minLength, required, streetui } from 'streetui';

export interface ContactValues {
  readonly name: string;
  readonly email: string;
  readonly message: string;
}

export function createContactForm() {
  return createForm<ContactValues>({
    initialValues: { name: '', email: '', message: '' },
    validators: {
      name: required('Name is required'),
      email: [required('Email is required'), email('Enter a valid email')],
      message: [required('Message is required'), minLength(10, 'Message must be at least 10 characters')],
    },
    onSubmit: (values) => {
      void values;
    },
  });
}

export function createFormsApp() {
  const form = createContactForm();
  const app = streetui.app({ name: 'streetui-forms' });
  app.page('contact', (page: any) => {
    page.section('form', (section: any) => {
      section.heading('Contact us', { level: 1 });
      section.input({ bind: form.field('name').value, id: 'name' });
      section.input({ bind: form.field('email').value, id: 'email', type: 'email' });
      section.textarea({ bind: form.field('message').value, id: 'message' });
      section.button('Send', { onClick: () => void form.submit() });
      section.text(form.status as any, { id: 'status' });
    });
  });
  return { app, form };
}
