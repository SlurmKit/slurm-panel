const dot = "•";

// A Slurm JWT is a bearer token. A password control can prompt the browser to
// save it as the password for the connection name, even with autocomplete off.
// Keep the editable token outside the DOM and only render its mask in the field.
export function bindTokenInput(input) {
  let token = "";

  function set(value, caret) {
    token = value;
    input.value = dot.repeat(token.length);
    if (caret != null) input.setSelectionRange(caret, caret);
  }

  function insert(text) {
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const value = text.replace(/[\r\n]/g, "");
    set(token.slice(0, start) + value + token.slice(end), start + value.length);
    input.dispatchEvent(new Event("input", {bubbles: true}));
  }

  input.addEventListener("paste", event => {
    if (!event.clipboardData) return;
    event.preventDefault();
    insert(event.clipboardData.getData("text/plain"));
  });
  input.addEventListener("beforeinput", event => {
    if (!event.cancelable || event.isComposing || event.data == null || !event.inputType.startsWith("insert")) return;
    event.preventDefault();
    insert(event.data);
  });
  input.addEventListener("input", () => {
    const value = input.value;
    if (value === dot.repeat(token.length)) return;
    // Native deletion leaves the caret at the start of the deleted range.
    // Also handle replacements in webviews without cancelable beforeinput.
    const caret = input.selectionStart ?? value.length;
    const prefix = value.slice(0, caret).match(/^•*/)[0].length;
    const suffix = value.length - caret;
    if (!value.includes(dot)) set(value, caret);
    else if (prefix + suffix <= token.length && value.slice(caret) === dot.repeat(suffix))
      set(token.slice(0, prefix) + value.slice(prefix, caret) + token.slice(token.length - suffix), caret);
    else set("");
  });
  // Do not put either the credential or a misleading mask on the clipboard.
  for (const type of ["copy", "cut", "dragstart", "drop"])
    input.addEventListener(type, event => event.preventDefault());
  set("");
  return {get: () => token, set};
}
