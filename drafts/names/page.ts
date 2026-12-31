/** Shows every draft name. With `npm run dev` going, open /drafts/names/. */
import { draft, NAMES } from './wordmark';

for (const id of Object.keys(NAMES)) {
  const mark = draft(id, 44);
  mark.title = id;
  document.body.append(mark);
}
