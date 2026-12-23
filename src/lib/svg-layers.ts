const ATTR = /([\w-]+)="([^"]*)"/g;

/**
 * Puts a layer’s new drawing on screen by changing only the attributes that differ. Rebuilding
 * the elements 60 times a second was too slow for cheap phones.
 */
function update(layer: SVGGElement, was: string, now: string) {
  if (was === now) return;
  const a = was.split("<");
  const b = now.split("<");
  const same =
    a.length === b.length &&
    b.every(
      (tag, i) => tag.slice(0, tag.search(/[\s>]/)) === a[i]!.slice(0, a[i]!.search(/[\s>]/)),
    );
  if (!same || !was) return void (layer.innerHTML = now);
  const els = layer.getElementsByTagName("*");
  let el = -1;
  for (let i = 1; i < b.length; i++) {
    const tag = b[i]!;
    if (tag.startsWith("/")) continue;
    el++;
    if (tag === a[i]) continue;
    const old = [...a[i]!.matchAll(ATTR)];
    const next = [...tag.matchAll(ATTR)];
    if (old.length !== next.length) return void (layer.innerHTML = now);
    next.forEach(([, name, value], k) => {
      if (old[k]![2] !== value) els[el]!.setAttribute(name!, value!);
    });
    const text = tag.slice(tag.indexOf(">") + 1);
    if (text && text !== a[i]!.slice(a[i]!.indexOf(">") + 1)) els[el]!.textContent = text;
  }
}

/** Shows a drawing made of SVG text, one <g> per layer. `was` is what is on screen now. */
export function showLayers(group: SVGGElement, was: string[], layers: string[]) {
  while (group.children.length < layers.length)
    group.append(document.createElementNS("http://www.w3.org/2000/svg", "g"));
  while (group.children.length > layers.length) group.lastChild!.remove();
  layers.forEach((l, i) => update(group.children[i] as SVGGElement, was[i] ?? "", l));
}
