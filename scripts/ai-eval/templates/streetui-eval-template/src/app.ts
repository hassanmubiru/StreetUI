import { streetui, compile } from 'streetui';

const app = streetui.app({ name: 'eval-task' });

app.page('task', (page) => {
  page.text('Task in progress...');
});

export const compiled = compile(app);
