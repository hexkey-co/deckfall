// Finds an element of popup.html by id, as the type the caller expects.
// Throws when the page has no such element, which only a mistake in
// popup.html can cause.
export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`popup.html has no #${id}`);
  return element as T;
}
