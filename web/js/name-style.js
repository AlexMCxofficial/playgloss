// Name formatting controls shared by both guest join forms. MIT License (see LICENSE).
var PGNameStyle = (function () {
  "use strict";
  var styles = [["b", "Bold"], ["i", "Italic"], ["u", "Underline"]];

  function clean(value) {
    return typeof value === "string" && /^[biu]{0,3}$/.test(value) ? value : "";
  }

  function controls(row, input) {
    var buttons = styles.map(function (style) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "fmt " + style[0];
      b.textContent = style[0].toUpperCase();
      b.setAttribute("aria-label", style[1]);
      b.setAttribute("aria-pressed", "false");
      b.onclick = function () {
        var on = b.getAttribute("aria-pressed") !== "true";
        b.setAttribute("aria-pressed", on);
        input.classList.toggle("f" + style[0], on);
      };
      row.appendChild(b);
      return b;
    });
    return function () {
      return styles.filter(function (_, i) { return buttons[i].getAttribute("aria-pressed") === "true"; })
        .map(function (style) { return style[0]; }).join("");
    };
  }

  function name(text, fmt) {
    var span = document.createElement("span");
    span.className = "nm" + clean(fmt).replace(/./g, " $&");
    span.textContent = text;
    return span;
  }

  return { clean: clean, controls: controls, name: name };
})();
if (typeof module !== "undefined" && module.exports) module.exports = PGNameStyle;
