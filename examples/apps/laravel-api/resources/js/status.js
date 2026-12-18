export function showStatus(name, text) {
  const node = document.querySelector(`[data-status="${name}"]`);
  if (node) node.textContent = text;
}
