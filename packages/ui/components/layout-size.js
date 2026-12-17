import { t } from "../i18n/index.js";

const sizes = [
  {value: "small", label: "Small"},
  {value: "medium", label: "Medium"},
  {value: "large", label: "Large"},
];

// A drag previews the selected size. Reflowing before release would move the track.
export function bindLayoutSize(row, initial, apply) {
  const slider = row.querySelector("#layoutSize");
  const value = row.querySelector("#layoutSizeValue");
  const smaller = row.querySelector("#layoutSmaller");
  const larger = row.querySelector("#layoutLarger");
  const index = sizes.findIndex(size => size.value === initial);
  if (index >= 0) slider.valueAsNumber = index;

  function render() {
    const current = slider.valueAsNumber;
    value.textContent = t(sizes[current].label);
    slider.style.setProperty("--position", (current / slider.max) * 100 + "%");
    slider.setAttribute("aria-valuetext", value.textContent);
    smaller.disabled = current === 0;
    larger.disabled = current === sizes.length - 1;
  }
  slider.addEventListener("input", render);
  slider.addEventListener("change", () => {
    render();
    apply(sizes[slider.valueAsNumber].value);
  });
  function step(delta) {
    slider.valueAsNumber += delta;
    slider.dispatchEvent(new Event("change", {bubbles: true}));
  }
  smaller.onclick = () => step(-1);
  larger.onclick = () => step(1);
  render();
  return render;
}
