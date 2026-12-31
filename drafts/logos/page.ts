/** Shows every draft. With `npm run dev` going, open /drafts/logos/. */
import { LOGOS } from './logos';

LOGOS.forEach((draw, i) => {
  const box = document.createElement('figure');
  const { canvas } = draw();
  const name = document.createElement('figcaption');
  name.textContent = `${i + 1}. ${canvas.title}`;
  box.append(canvas, name);
  document.body.append(box);
});
