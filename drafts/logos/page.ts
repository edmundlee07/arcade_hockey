/** Shows every draft. With `npm run dev` going, open /drafts/logos/. */
import { LOGOS } from './logos';
import { MIXES } from './mixes';

const show = (canvas: HTMLCanvasElement, name: string): void => {
  const box = document.createElement('figure');
  const label = document.createElement('figcaption');
  label.textContent = name;
  box.append(canvas, label);
  document.body.append(box);
};
for (const draw of MIXES) {
  const { canvas } = draw();
  show(canvas, canvas.title);
}
LOGOS.forEach((draw, i) => {
  const { canvas } = draw();
  show(canvas, `${i + 1}. ${canvas.title}`);
});
