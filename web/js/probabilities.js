var PGProbabilities = (function () {
  "use strict";

  function units(value) {
    var rounded = Math.round(value * 100);
    return typeof value === "number" && value >= 0 && value <= 100 && Math.abs(value * 100 - rounded) < 1e-6 ? rounded : NaN;
  }

  function draw(parent, options) {
    var draft = options.draft, items = options.items, fields = [];
    var el = function (tag, cls, text) {
      var node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    var pct = function (n) { return (n / 100).toFixed(2); };
    var status = el("p", "advremain"), wrap = el("div", "tablewrap"), table = el("table", "advtable");
    var head = el("tr"), body = el("tbody");
    status.setAttribute("role", "status");
    [options.heading, "Chance (%)", "Most it can have"].forEach(function (label) {
      var cell = el("th", "", label);
      cell.scope = "col";
      head.append(cell);
    });
    var thead = el("thead");
    thead.append(head);
    table.append(thead, body);
    wrap.append(table);

    function refresh() {
      var remaining = 10000 - items.reduce(function (sum, item) { return sum + units(draft[item[0]]); }, 0);
      status.textContent = !Number.isFinite(remaining) ? "Enter a percentage from 0 to 100 with up to two decimals."
        : remaining === 0 ? "Total 100.00%. These odds are saved."
        : remaining > 0 ? pct(remaining) + "% left to give out."
        : pct(-remaining) + "% over the 100% total.";
      status.className = "advremain " + (remaining === 0 ? "ok" : remaining > 0 ? "low" : "high");
      fields.forEach(function (field) {
        var value = units(draft[field.id]);
        field.max.textContent = Number.isFinite(remaining) ? pct(Math.min(10000, Math.max(0, remaining + value))) + "%" : "—";
      });
      return remaining === 0;
    }

    items.forEach(function (item) {
      var id = item[0], row = el("tr"), name = el("th"), label = el("label", "", item[1]);
      var cell = el("td"), input = el("input", "advin"), max = el("td", "advmax");
      name.scope = "row";
      input.id = label.htmlFor = options.prefix + id;
      input.type = "number"; input.min = 0; input.max = 100; input.step = "0.01"; input.inputMode = "decimal";
      input.value = Number.isFinite(draft[id]) ? pct(units(draft[id])) : "";
      input.oninput = function () {
        draft[id] = input.value === "" ? NaN : Number(input.value);
        if (refresh()) options.save(Object.assign({}, draft));
      };
      input.onchange = function () {
        if (Number.isFinite(units(draft[id]))) input.value = pct(units(draft[id]));
      };
      name.append(label); cell.append(input); row.append(name, cell, max); body.append(row);
      fields.push({ id: id, input: input, max: max });
    });
    var resetRow = el("div", "row"), reset = el("button", "small", "Back to the standard odds");
    reset.type = "button";
    reset.onclick = function () {
      Object.assign(draft, options.defaults());
      fields.forEach(function (field) { field.input.value = pct(units(draft[field.id])); });
      if (refresh()) options.save(Object.assign({}, draft));
    };
    resetRow.append(reset);
    parent.append(status, wrap, resetRow);
    refresh();
  }

  return { draw: draw, units: units };
})();
if (typeof module !== "undefined" && module.exports) module.exports = PGProbabilities;
