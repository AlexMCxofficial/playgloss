// Shared Easter egg screen for traditional and Quiz games. MIT License.
var PGEgg = (function () {
  "use strict";
  function el(tag, text, className) {
    var node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function render(odds, titleId) {
    var formatted = odds.toLocaleString("en-US");
    var rare = odds >= 100000;
    var title = el("h2", rare ? "🥳 Congratulations! 🥳" : "1 in " + formatted);
    if (titleId) title.id = titleId;
    if (!rare) return title;

    var screen = el("div", null, "egg-celebration");
    var result = el("p", null, "egg-result");
    result.append(document.createTextNode("You have just "), el("span", "hit the Easter Egg!", "egg-highlight"),
      el("br"), document.createTextNode("Around "), el("span", "1 in " + formatted, "egg-highlight"));
    var signoff = el("div", null, "egg-signoff");
    signoff.append(el("p", "Have fun - PlayGloss Contributors"), el("p", "You may take a screenshot of this."));
    screen.append(title, result, el("p", "As always, PlayGloss never collects your data!", "egg-privacy"), signoff);
    return screen;
  }
  return { render: render };
})();
